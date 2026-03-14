import { useState, useRef, useCallback, useEffect } from "react";
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  Image,
  Alert,
  ActivityIndicator,
  Modal,
  FlatList,
  Platform,
  KeyboardAvoidingView,
  Animated,
  Dimensions,
} from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { pickAndCompress, uploadToStorage } from "@/src/utils/imageUtils";
import { WebView } from "react-native-webview";
import { useRouter, useLocalSearchParams } from "expo-router";
import { supabase } from "@/src/services/supabase";
import { useAuth } from "@/src/features/auth/AuthContext";
import { useLanguage } from "@/src/features/auth/LanguageContext";

// ── Responsive helpers ────────────────────────────────────────────────────────
const { width: W, height: H } = Dimensions.get("window");
const wp = (p: number) => (W * p) / 100;
const hp = (p: number) => (H * p) / 100;
const rs = (n: number) => Math.round(n * Math.min(W / 375, 1.4));

// ── Theme ─────────────────────────────────────────────────────────────────────
const INDIGO     = "#4F46E5";
const GRAD_START = "#38BDF8";
const GRAD_END   = "#6366F1";
const BG         = "#F5F6FA";
const RED        = "#EF4444";

// ── Static data ───────────────────────────────────────────────────────────────
const PROPERTY_TYPES = [
  { value: "apartment", label: "Apartment", icon: "office-building"   },
  { value: "house",     label: "House",     icon: "home"              },
  { value: "studio",    label: "Studio",    icon: "home-city-outline" },
  { value: "villa",     label: "Villa",     icon: "castle"            },
  { value: "other",     label: "Other",     icon: "home-variant"      },
] as const;

const CURRENCIES = [
  { code: "USD", flag: "🇺🇸", name: "US Dollar"      },
  { code: "EUR", flag: "🇪🇺", name: "Euro"           },
  { code: "TND", flag: "🇹🇳", name: "Tunisian Dinar" },
] as const;

const AMENITIES = [
  { id: "wifi",    label: "WiFi",    icon: "wifi"                  },
  { id: "parking", label: "Parking", icon: "parking"               },
  { id: "ac",      label: "A/C",     icon: "air-conditioner"       },
  { id: "kitchen", label: "Kitchen", icon: "silverware-fork-knife" },
  { id: "tv",      label: "TV",      icon: "television"            },
  { id: "pool",    label: "Pool",    icon: "pool"                  },
] as const;

const MIN_WORDS = 20;
const wordCount = (s: string) => s.trim().split(/\s+/).filter(Boolean).length;

type NominatimResult = {
  place_id: string; display_name: string; lat: string; lon: string;
};
type NewImage = { uri: string };

// ── Leaflet map ───────────────────────────────────────────────────────────────
const mapHtml = (lat: number, lng: number) => `<!DOCTYPE html><html>
<head><meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no">
<link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css"/>
<script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
<style>*{margin:0;padding:0;box-sizing:border-box}html,body,#map{width:100%;height:100%}</style></head>
<body><div id="map"></div><script>
var map=L.map('map',{zoomControl:false,attributionControl:false}).setView([${lat},${lng}],15);
L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png').addTo(map);
var icon=L.divIcon({html:'<div style="width:26px;height:26px;border-radius:50% 50% 50% 0;background:linear-gradient(135deg,#38BDF8,#6366F1);border:3px solid #fff;box-shadow:0 3px 10px rgba(0,0,0,.3);transform:rotate(-45deg)"></div>',iconSize:[26,26],iconAnchor:[13,26],className:''});
L.marker([${lat},${lng}],{icon}).addTo(map);
</script></body></html>`;

// ─────────────────────────────────────────────────────────────────────────────
export default function EditPropertyScreen() {
  const router  = useRouter();
  const { user } = useAuth();
  const { id }  = useLocalSearchParams<{ id: string }>();
  const { t }   = useLanguage();

  // ── form state ────────────────────────────────────────────────────────────
  const [title,       setTitle]       = useState("");
  const [description, setDescription] = useState("");
  const [propType,    setPropType]    = useState("apartment");
  const [price,       setPrice]       = useState("");
  const [currency,    setCurrency]    = useState("USD");
  const [priceType,   setPriceType]   = useState<"day" | "month">("day");
  const [isActive,    setIsActive]    = useState(true);
  const [address,     setAddress]     = useState("");
  const [lat,         setLat]         = useState<number | null>(null);
  const [lng,         setLng]         = useState<number | null>(null);
  const [amenities,   setAmenities]   = useState<string[]>([]);
  const [guests,      setGuests]      = useState(1);
  const [bedrooms,    setBedrooms]    = useState(1);
  const [bathrooms,   setBathrooms]   = useState(1);

  // ── image state ───────────────────────────────────────────────────────────
  const [existingImages, setExistingImages] = useState<string[]>([]);   // saved URLs
  const [removedImages,  setRemovedImages]  = useState<string[]>([]);   // URLs to purge
  const [newImages,      setNewImages]      = useState<NewImage[]>([]);  // local URIs

  // ── ui state ──────────────────────────────────────────────────────────────
  const [fetching,   setFetching]   = useState(true);
  const [saving,     setSaving]     = useState(false);
  const [deleting,   setDeleting]   = useState(false);
  const [errors,     setErrors]     = useState<Record<string, string>>({});
  const [typeModal,  setTypeModal]  = useState(false);
  const [currModal,  setCurrModal]  = useState(false);
  const [suggestions,setSuggestions]= useState<NominatimResult[]>([]);
  const [searchLoad, setSearchLoad] = useState(false);
  const [showMap,    setShowMap]    = useState(false);
  const [toast,      setToast]      = useState("");
  const [uploadIdx,  setUploadIdx]  = useState<number | null>(null);
  const slideAnim = useRef(new Animated.Value(30)).current;
  const toastAnim = useRef(new Animated.Value(0)).current;
  const btnScale  = useRef(new Animated.Value(1)).current;
  const debounce  = useRef<ReturnType<typeof setTimeout> | null>(null);

  // ── Fetch existing property ───────────────────────────────────────────────
  useEffect(() => {
    if (!id) return;
    (async () => {
      const { data, error } = await supabase
        .from("properties")
        .select("*")
        .eq("id", id)
        .single();
      if (error || !data) {
        Alert.alert(t("error_title") || "Error", t("property_not_found"));
        router.back();
        return;
      }
      setTitle(data.title ?? "");
      setDescription(data.description ?? "");
      setPropType(data.property_type ?? "apartment");
      setPrice(String(data.price ?? ""));
      setCurrency(data.currency ?? "USD");
      setPriceType(data.price_type ?? "day");
      setIsActive(data.is_active !== false);
      setAddress(data.address ?? "");
      setLat(data.latitude ?? null);
      setLng(data.longitude ?? null);
      setAmenities(data.amenities ?? []);
      setGuests(data.guests ?? 1);
      setBedrooms(data.bedrooms ?? 1);
      setBathrooms(data.bathrooms ?? 1);
      setExistingImages(data.images ?? []);
      if (data.latitude && data.longitude) setShowMap(true);
      setFetching(false);
      Animated.timing(slideAnim, { toValue: 0, duration: 420, useNativeDriver: true }).start();
    })();
  }, [id, slideAnim]);

  // ── toast ─────────────────────────────────────────────────────────────────
  const showToast = (msg: string) => {
    setToast(msg);
    Animated.sequence([
      Animated.timing(toastAnim, { toValue: 1, duration: 260, useNativeDriver: true }),
      Animated.delay(2200),
      Animated.timing(toastAnim, { toValue: 0, duration: 260, useNativeDriver: true }),
    ]).start();
  };

  const btnIn  = () => Animated.spring(btnScale, { toValue: 0.97, useNativeDriver: true, speed: 300, bounciness: 0 }).start();
  const btnOut = () => Animated.spring(btnScale, { toValue: 1,    useNativeDriver: true, speed: 300, bounciness: 3 }).start();

  const totalImages = existingImages.length + newImages.length;

  // ── pick new images ───────────────────────────────────────────────────────
  const pickImages = async () => {
    if (totalImages >= 4) { Alert.alert(t("max_4_photos_alert")); return; }
    const picked = await pickAndCompress({ preset: "property", limit: 4 - totalImages });
    if (!picked) return;
    setNewImages(p => [...p, ...picked].slice(0, 4 - existingImages.length));
    setErrors(e => ({ ...e, images: "" }));
  };

  const removeExisting = (url: string) => {
    setExistingImages(p => p.filter(u => u !== url));
    setRemovedImages(p => [...p, url]);
    setErrors(e => ({ ...e, images: "" }));
  };

  const removeNew = (idx: number) => setNewImages(p => p.filter((_, i) => i !== idx));

  // ── address search ────────────────────────────────────────────────────────
  const onAddrChange = useCallback((text: string) => {
    setAddress(text); setLat(null); setLng(null); setShowMap(false);
    if (debounce.current) clearTimeout(debounce.current);
    if (text.length < 3) { setSuggestions([]); return; }
    debounce.current = setTimeout(async () => {
      setSearchLoad(true);
      try {
        const r = await fetch(
          `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(text)}&format=json&limit=5`,
          { headers: { "Accept-Language": "en" } }
        );
        setSuggestions(await r.json());
      } catch { setSuggestions([]); }
      finally { setSearchLoad(false); }
    }, 500);
  }, []);

  const pickSuggestion = (item: NominatimResult) => {
    setAddress(item.display_name);
    setLat(parseFloat(item.lat));
    setLng(parseFloat(item.lon));
    setSuggestions([]); setShowMap(true);
    setErrors(e => ({ ...e, location: "" }));
  };

  const toggleAmenity = (aid: string) =>
    setAmenities(p => p.includes(aid) ? p.filter(x => x !== aid) : [...p, aid]);

  const bump = (set: (f: (v: number) => number) => void, d: number, min = 0) =>
    set(v => Math.max(min, v + d));

  // ── delete removed images from storage ───────────────────────────────────
  const purgeRemoved = async () => {
    if (!removedImages.length) return;
    const paths = removedImages
      .map(url => { const p = url.split("/property-images/"); return p[1] ?? ""; })
      .filter(Boolean);
    if (paths.length) await supabase.storage.from("property-images").remove(paths);
  };

  // ── validate ──────────────────────────────────────────────────────────────
  const validate = () => {
    const e: Record<string, string> = {};
    if (!title.trim())                      e.title       = t("title_required_err");
    if (wordCount(description) < MIN_WORDS) e.description = `${t("words_counter")} (${wordCount(description)}/${MIN_WORDS})`;
    if (!price || +price <= 0)              e.price       = t("price_required_err");
    if (totalImages === 0)                  e.images      = t("photo_required_err");
    if (!address.trim())                    e.location    = t("location_required_err");
    setErrors(e);
    return !Object.keys(e).length;
  };

  // ── save changes ──────────────────────────────────────────────────────────
  const handleSave = async () => {
    if (!validate() || !user || !id) return;
    setSaving(true);
    try {
      // Upload new images
      const newUrls: string[] = [];
      for (let i = 0; i < newImages.length; i++) {
        newUrls.push(await uploadToStorage(newImages[i].uri, {
          bucket: "property-images",
          path: `${user!.id}/${Date.now()}_${i}.webp`,
        }));
      }

      // Purge removed images from storage
      await purgeRemoved();

      // Update DB
      const { error } = await supabase.from("properties").update({
        title: title.trim(),
        description: description.trim(),
        price: +price,
        price_type: priceType,
        currency,
        property_type: propType,
        address: address.trim(),
        latitude: lat,
        longitude: lng,
        amenities,
        guests,
        bedrooms,
        bathrooms,
        images: [...existingImages, ...newUrls],
        is_active: isActive,
      }).eq("id", id);

      if (error) throw error;
      showToast(t("changes_saved_toast"));
      setTimeout(() => router.replace("/(host)/dashboard" as any), 2000);
    } catch (err: any) {
      setUploadIdx(null);
      Alert.alert(t("error_title") || "Error", err.message || t("failed_to_save"));
    } finally { setSaving(false); }
  };

  // ── delete property ───────────────────────────────────────────────────────
  const handleDelete = () => {
    Alert.alert(
      t("delete_property_btn"),
      t("delete_property_confirm"),
      [
        { text: t("cancel") || "Cancel", style: "cancel" },
        {
          text: t("delete_forever_btn"), style: "destructive",
          onPress: async () => {
            setDeleting(true);
            try {
              // Delete ALL images (existing + any already removed)
              const allUrls = [...existingImages, ...removedImages];
              const paths = allUrls
                .map(url => { const p = url.split("/property-images/"); return p[1] ?? ""; })
                .filter(Boolean);
              if (paths.length) await supabase.storage.from("property-images").remove(paths);
              const { error } = await supabase.from("properties").delete().eq("id", id!);
              if (error) throw error;
              router.replace("/(host)/dashboard" as any);
            } catch (err: any) {
              Alert.alert(t("error_title") || "Error", err.message || "Delete failed.");
              setDeleting(false);
            }
          },
        },
      ]
    );
  };

  const selType = PROPERTY_TYPES.find(t => t.value === propType) ?? PROPERTY_TYPES[0];
  const preview = (() => {
    if (!price || +price <= 0) return "";
    const sym = currency === "USD" ? "$" : currency === "EUR" ? "€" : "DT ";
    return `${t("guests_will_pay")} ${sym}${price} ${t(priceType === "day" ? "per_night_unit" : "per_month_unit")}`;
  })();

  // ── loading ───────────────────────────────────────────────────────────────
  if (fetching) {
    return (
      <View style={{ flex: 1, backgroundColor: BG, alignItems: "center", justifyContent: "center" }}>
        <ActivityIndicator size="large" color={INDIGO} />
        <Text style={{ marginTop: rs(12), color: "#9CA3AF", fontSize: rs(14) }}>{t("loading_property")}</Text>
      </View>
    );
  }

  // ── render ────────────────────────────────────────────────────────────────
  return (
    <View style={S.screen}>
      {/* ── Toast ── */}
      <Animated.View
        pointerEvents="none"
        style={[S.toast, {
          opacity: toastAnim,
          transform: [{ translateY: toastAnim.interpolate({ inputRange: [0, 1], outputRange: [-20, 0] }) }],
        }]}
      >
        <MaterialCommunityIcons name="check-circle" size={rs(18)} color="#fff" />
        <Text style={S.toastTxt}>{toast}</Text>
      </Animated.View>

      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : "height"} style={{ flex: 1 }}>
        <ScrollView
          contentContainerStyle={S.scroll}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <Animated.View style={[S.container, { transform: [{ translateY: slideAnim }] }]}>

            {/* ── Back + Availability ── */}
            <View style={[S.backRow, { justifyContent: "space-between" }]}>
              <TouchableOpacity style={[S.backRow, { marginBottom: 0 }]} onPress={() => router.back()} activeOpacity={0.7}>
                <View style={S.backIcon}>
                  <MaterialCommunityIcons name="arrow-left" size={rs(16)} color={INDIGO} />
                </View>
                <Text style={S.backTxt}>{t("back_my_listings")}</Text>
              </TouchableOpacity>

              {id ? (
                <TouchableOpacity
                  style={S.availBtn}
                  onPress={() => router.push({ pathname: "/(host)/availability", params: { propertyId: id, propertyTitle: title } } as any)}
                  activeOpacity={0.8}
                >
                  <MaterialCommunityIcons name="calendar-check-outline" size={rs(18)} color={INDIGO} />
                  <Text style={S.availBtnTxt}>{t("avail_manage") || "Availability"}</Text>
                </TouchableOpacity>
              ) : null}
            </View>

            {/* ── Page header ── */}
            <View style={S.header}>
              <LinearGradient colors={[GRAD_START, GRAD_END]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={S.headerIcon}>
                <MaterialCommunityIcons name="home-edit-outline" size={rs(28)} color="#fff" />
              </LinearGradient>
              <Text style={S.tagLine}>{t("edit_listing_tag")}</Text>
              <Text style={S.pageTitle}>{t("edit_property_title")}</Text>
              <Text style={S.pageSub}>{t("edit_property_sub")}</Text>
            </View>

            {/* ════════════ CARD ════════════ */}
            <View style={S.card}>

              {/* ── Active / Inactive toggle ── */}
              <Row num={0} label={t("listing_status_section")} />
              <View style={S.statusRow}>
                <TouchableOpacity
                  style={[S.statusBtn, isActive && S.statusBtnOn]}
                  onPress={() => setIsActive(true)}
                  activeOpacity={0.8}
                >
                  {isActive && (
                    <LinearGradient colors={["#D1FAE5", "#A7F3D0"]} style={StyleSheet.absoluteFill} />
                  )}
                  <MaterialCommunityIcons name="check-circle-outline" size={rs(18)} color={isActive ? "#059669" : "#D1D5DB"} />
                  <Text style={[S.statusTxt, isActive && S.statusTxtOn]}>{t("active_status_label")}</Text>
                  <Text style={[S.statusSub, isActive && { color: "#059669" }]}>{t("visible_to_guests")}</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[S.statusBtn, !isActive && S.statusBtnOff]}
                  onPress={() => setIsActive(false)}
                  activeOpacity={0.8}
                >
                  {!isActive && (
                    <LinearGradient colors={["#FEE2E2", "#FECACA"]} style={StyleSheet.absoluteFill} />
                  )}
                  <MaterialCommunityIcons name="eye-off-outline" size={rs(18)} color={!isActive ? "#DC2626" : "#D1D5DB"} />
                  <Text style={[S.statusTxt, !isActive && S.statusTxtOff]}>{t("inactive_status_label")}</Text>
                  <Text style={[S.statusSub, !isActive && { color: "#DC2626" }]}>{t("hidden_from_guests")}</Text>
                </TouchableOpacity>
              </View>

              <View style={S.div} />

              {/* 1 · Title */}
              <Row num={1} label={t("property_title_section")} />
              <View style={[S.inputWrap, errors.title ? S.inputErr : null]}>
                <MaterialCommunityIcons name="home-edit-outline" size={rs(19)} color="#818CF8" style={S.icon} />
                <TextInput
                  placeholder={t("title_placeholder_prop")}
                  placeholderTextColor="#94A3B8"
                  value={title}
                  onChangeText={v => { setTitle(v); setErrors(e => ({ ...e, title: "" })); }}
                  style={S.input}
                  maxLength={100}
                />
              </View>
              {errors.title ? <Text style={S.err}>{errors.title}</Text> : null}

              <View style={S.div} />

              {/* 2 · Description */}
              <View style={S.rowBetween}>
                <Row num={2} label={t("description_section")} />
                <Text style={[S.counter, wordCount(description) >= MIN_WORDS ? S.counterOk : S.counterWarn]}>
                  {wordCount(description)} / {MIN_WORDS} words
                </Text>
              </View>
              <View style={[S.textareaWrap, errors.description ? S.inputErr : null]}>
                <TextInput
                  placeholder={t("desc_placeholder")}
                  placeholderTextColor="#94A3B8"
                  value={description}
                  onChangeText={v => { setDescription(v); setErrors(e => ({ ...e, description: "" })); }}
                  multiline textAlignVertical="top"
                  style={S.textarea}
                />
              </View>
              {errors.description ? <Text style={S.err}>{errors.description}</Text> : null}

              <View style={S.div} />

              {/* 3 · Property type */}
              <Row num={3} label={t("property_type_section")} />
              <TouchableOpacity style={[S.inputWrap, S.rowBetween]} onPress={() => setTypeModal(true)} activeOpacity={0.8}>
                <View style={S.row}>
                  <MaterialCommunityIcons name={selType.icon as any} size={rs(19)} color="#818CF8" style={S.icon} />
                  <Text style={[S.input, { color: "#1F2937" }]}>{selType.label}</Text>
                </View>
                <MaterialCommunityIcons name="chevron-down" size={rs(20)} color="#9CA3AF" />
              </TouchableOpacity>

              <View style={S.div} />

              {/* 4 · Pricing */}
              <Row num={4} label={t("pricing_section")} />
              <View style={[S.row, { gap: wp(2), marginBottom: hp(1.5) }]}>
                <View style={[S.inputWrap, { flex: 1 }, errors.price ? S.inputErr : null]}>
                  <MaterialCommunityIcons name="cash-multiple" size={rs(19)} color="#818CF8" style={S.icon} />
                  <TextInput
                    placeholder="0.00" placeholderTextColor="#94A3B8"
                    value={price}
                    onChangeText={v => { setPrice(v.replace(/[^0-9.]/g, "")); setErrors(e => ({ ...e, price: "" })); }}
                    keyboardType="decimal-pad" style={[S.input, { marginLeft: wp(1) }]}
                  />
                </View>
                <TouchableOpacity style={[S.inputWrap, { paddingHorizontal: wp(3), gap: wp(1) }]} onPress={() => setCurrModal(true)} activeOpacity={0.8}>
                  <Text style={S.currTxt}>{currency}</Text>
                  <MaterialCommunityIcons name="chevron-down" size={rs(16)} color="#9CA3AF" />
                </TouchableOpacity>
              </View>
              <View style={S.toggleTrack}>
                {(["day", "month"] as const).map(pt => (
                  <TouchableOpacity key={pt} style={[S.toggleBtn, priceType === pt && S.toggleBtnOn]} onPress={() => setPriceType(pt)} activeOpacity={0.85}>
                    {priceType === pt && <LinearGradient colors={[GRAD_START, GRAD_END]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={StyleSheet.absoluteFill} />}
                    <MaterialCommunityIcons name={pt === "day" ? "weather-sunny" : "calendar-month"} size={rs(13)} color={priceType === pt ? "#fff" : "#9CA3AF"} />
                    <Text style={[S.toggleTxt, priceType === pt && S.toggleTxtOn]}>{t(pt === "day" ? "per_day_toggle" : "per_month_toggle")}</Text>
                  </TouchableOpacity>
                ))}
              </View>
              {errors.price ? <Text style={S.err}>{errors.price}</Text> : null}
              {preview ? (
                <View style={S.previewBox}>
                  <MaterialCommunityIcons name="eye-outline" size={rs(15)} color={INDIGO} />
                  <Text style={S.previewTxt}>{preview}</Text>
                </View>
              ) : null}

              <View style={S.div} />

              {/* 5 · Photos */}
              <View style={S.rowBetween}>
                <Row num={5} label={t("photos_section")} />
                <View style={S.badge}><Text style={S.badgeTxt}>{totalImages} / 4</Text></View>
              </View>
              {errors.images ? <Text style={S.err}>{errors.images}</Text> : null}

              {/* Image grid — existing + new */}
              {totalImages > 0 && (
                <View style={S.imgGrid}>
                  {/* Existing images */}
                  {existingImages.map((url, i) => (
                    <View key={`ex-${i}`} style={S.imgItem}>
                      <Image source={{ uri: url }} style={S.imgThumb} />
                      <TouchableOpacity
                        style={S.imgRemove}
                        onPress={() => removeExisting(url)}
                        disabled={saving}
                        activeOpacity={0.8}
                      >
                        <MaterialCommunityIcons name="close" size={rs(13)} color="#fff" />
                      </TouchableOpacity>
                      {i === 0 && existingImages.length > 0 && (
                        <LinearGradient colors={[GRAD_START, GRAD_END]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={S.mainBadge}>
                          <Text style={S.mainBadgeTxt}>MAIN</Text>
                        </LinearGradient>
                      )}
                      {/* Saved badge */}
                      <View style={S.savedBadge}>
                        <MaterialCommunityIcons name="cloud-check-outline" size={rs(10)} color="#10B981" />
                      </View>
                    </View>
                  ))}

                  {/* New (pending) images */}
                  {newImages.map((img, i) => (
                    <View key={`new-${i}`} style={S.imgItem}>
                      <Image source={{ uri: img.uri }} style={S.imgThumb} />
                      {saving && (
                        <View style={S.imgOverlay}>
                          <ActivityIndicator size="small" color="#fff" />
                          <Text style={S.imgOverlayTxt}>Uploading…</Text>
                        </View>
                      )}
                      {!saving && (
                        <TouchableOpacity style={S.imgRemove} onPress={() => removeNew(i)} activeOpacity={0.8}>
                          <MaterialCommunityIcons name="close" size={rs(13)} color="#fff" />
                        </TouchableOpacity>
                      )}
                      {/* New badge */}
                      <View style={[S.savedBadge, { backgroundColor: "#FEF3C7" }]}>
                        <MaterialCommunityIcons name="cloud-upload-outline" size={rs(10)} color="#F59E0B" />
                      </View>
                    </View>
                  ))}
                </View>
              )}

              {/* Add more photos button */}
              {totalImages < 4 && (
                <TouchableOpacity style={[S.dropZone, { marginTop: totalImages > 0 ? hp(1.5) : 0 }, errors.images ? S.dropErr : null]} onPress={pickImages} activeOpacity={0.8}>
                  <LinearGradient colors={["#EEF2FF", "#F0F9FF"]} style={S.dropInner}>
                    <View style={S.dropIconWrap}>
                      <MaterialCommunityIcons name="image-plus" size={rs(28)} color="#818CF8" />
                    </View>
                    <Text style={S.dropTitle}>{t("add_more_photos_btn")}</Text>
                    <Text style={S.dropSub}>{4 - totalImages !== 1 ? t("slots_remaining") : t("slot_remaining")} · {t("auto_compressed_hint")}</Text>
                  </LinearGradient>
                </TouchableOpacity>
              )}

              <View style={S.div} />

              {/* 6 · Location */}
              <Row num={6} label={t("location_section")} />
              <View style={[S.inputWrap, errors.location ? S.inputErr : null]}>
                <MaterialCommunityIcons name="map-marker-outline" size={rs(19)} color="#818CF8" style={S.icon} />
                <TextInput
                  placeholder={t("search_address_ph")}
                  placeholderTextColor="#94A3B8"
                  value={address}
                  onChangeText={onAddrChange}
                  style={S.input}
                  returnKeyType="search"
                />
                {searchLoad && <ActivityIndicator size="small" color="#818CF8" />}
              </View>
              {errors.location ? <Text style={S.err}>{errors.location}</Text> : null}

              {suggestions.length > 0 && (
                <View style={S.suggestBox}>
                  {suggestions.map((item, i) => (
                    <TouchableOpacity
                      key={item.place_id}
                      style={[S.suggestItem, i < suggestions.length - 1 && S.suggestBorder]}
                      onPress={() => pickSuggestion(item)} activeOpacity={0.7}
                    >
                      <MaterialCommunityIcons name="map-marker" size={rs(15)} color="#818CF8" />
                      <Text style={S.suggestTxt} numberOfLines={2}>{item.display_name}</Text>
                    </TouchableOpacity>
                  ))}
                </View>
              )}

              {lat !== null && lng !== null && (
                <View style={S.locSaved}>
                  <MaterialCommunityIcons name="check-circle" size={rs(15)} color="#10B981" />
                  <Text style={S.locSavedTxt}>{lat.toFixed(4)}, {lng.toFixed(4)} · {t("location_saved_text")}</Text>
                </View>
              )}

              {showMap && lat !== null && lng !== null && (
                <View style={S.mapWrap}>
                  <WebView source={{ html: mapHtml(lat, lng) }} style={{ flex: 1 }} scrollEnabled={false} javaScriptEnabled />
                </View>
              )}

              <View style={S.div} />

              {/* 7 · Amenities */}
              <Row num={7} label={t("amenities_section")} />
              <View style={S.amenGrid}>
                {AMENITIES.map(a => {
                  const on = amenities.includes(a.id);
                  return (
                    <TouchableOpacity key={a.id} style={[S.amenItem, on && S.amenOn]} onPress={() => toggleAmenity(a.id)} activeOpacity={0.8}>
                      {on && <LinearGradient colors={[GRAD_START + "18", GRAD_END + "18"]} style={StyleSheet.absoluteFill} />}
                      <MaterialCommunityIcons name={a.icon as any} size={rs(22)} color={on ? INDIGO : "#C4C4D4"} />
                      <Text style={[S.amenTxt, on && S.amenTxtOn]}>{a.label}</Text>
                      {on && (
                        <View style={S.amenCheck}>
                          <MaterialCommunityIcons name="check" size={rs(9)} color="#fff" />
                        </View>
                      )}
                    </TouchableOpacity>
                  );
                })}
              </View>

              <View style={S.div} />

              {/* 8 · Capacity */}
              <Row num={8} label={t("capacity_section")} />
              <View style={S.capGrid}>
                {([
                  { label: t("guests_field"),    icon: "account-group-outline", val: guests,    set: setGuests,    min: 1 },
                  { label: t("bedrooms_field"),  icon: "bed-outline",           val: bedrooms,  set: setBedrooms,  min: 0 },
                  { label: t("bathrooms_field"), icon: "shower",                val: bathrooms, set: setBathrooms, min: 0 },
                ] as const).map(({ label, icon, val, set, min }) => (
                  <View key={label} style={S.capCard}>
                    <MaterialCommunityIcons name={icon as any} size={rs(22)} color="#818CF8" />
                    <Text style={S.capLabel}>{label}</Text>
                    <View style={S.capRow}>
                      <TouchableOpacity style={S.capBtn} onPress={() => bump(set as any, -1, min)} activeOpacity={0.8}>
                        <MaterialCommunityIcons name="minus" size={rs(13)} color="#6B7280" />
                      </TouchableOpacity>
                      <Text style={S.capVal}>{val}</Text>
                      <TouchableOpacity style={S.capBtn} onPress={() => bump(set as any, 1, min)} activeOpacity={0.8}>
                        <MaterialCommunityIcons name="plus" size={rs(13)} color="#6B7280" />
                      </TouchableOpacity>
                    </View>
                  </View>
                ))}
              </View>

              {/* ── Save button ── */}
              <Animated.View style={[S.btnWrap, { transform: [{ scale: btnScale }] }]}>
                <LinearGradient colors={[GRAD_START, GRAD_END]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={S.btnGrad}>
                  <TouchableOpacity
                    onPress={handleSave}
                    onPressIn={btnIn}
                    onPressOut={btnOut}
                    disabled={saving || deleting}
                    style={S.btnInner}
                    activeOpacity={1}
                  >
                    {saving
                      ? <ActivityIndicator color="#fff" size="small" />
                      : (
                        <>
                          <MaterialCommunityIcons name="content-save-check-outline" size={rs(19)} color="#fff" />
                          <Text style={S.btnTxt}>{t("save_changes_btn")}</Text>
                        </>
                      )
                    }
                  </TouchableOpacity>
                </LinearGradient>
              </Animated.View>

              {/* ── Delete button ── */}
              <TouchableOpacity
                style={[S.deleteBtn, (saving || deleting) && { opacity: 0.5 }]}
                onPress={handleDelete}
                disabled={saving || deleting}
                activeOpacity={0.8}
              >
                {deleting
                  ? <ActivityIndicator color={RED} size="small" />
                  : (
                    <>
                      <MaterialCommunityIcons name="trash-can-outline" size={rs(18)} color={RED} />
                      <Text style={S.deleteTxt}>{t("delete_property_btn")}</Text>
                    </>
                  )
                }
              </TouchableOpacity>

            </View>{/* end card */}

            <View style={S.footer}>
              <MaterialCommunityIcons name="shield-check-outline" size={rs(12)} color="#C4C4C4" />
              <Text style={S.footerTxt}>{t("stored_securely")}</Text>
            </View>

          </Animated.View>
        </ScrollView>
      </KeyboardAvoidingView>

      {/* ── Property Type Modal ── */}
      <Modal visible={typeModal} animationType="slide" transparent>
        <TouchableOpacity style={S.overlay} activeOpacity={1} onPress={() => setTypeModal(false)} />
        <View style={S.sheet}>
          <View style={S.handle} />
          <View style={S.sheetHead}>
            <Text style={S.sheetTitle}>{t("property_type_section")}</Text>
            <TouchableOpacity onPress={() => setTypeModal(false)} style={S.sheetClose}>
              <MaterialCommunityIcons name="close" size={rs(19)} color="#9CA3AF" />
            </TouchableOpacity>
          </View>
          <FlatList
            data={PROPERTY_TYPES}
            keyExtractor={i => i.value}
            renderItem={({ item }) => {
              const on = propType === item.value;
              return (
                <TouchableOpacity style={[S.modalItem, on && S.modalItemOn]} onPress={() => { setPropType(item.value); setTypeModal(false); }} activeOpacity={0.75}>
                  <View style={S.row}>
                    <View style={[S.modalIconBox, on && S.modalIconBoxOn]}>
                      <MaterialCommunityIcons name={item.icon as any} size={rs(19)} color={on ? "#fff" : "#9CA3AF"} />
                    </View>
                    <Text style={[S.modalItemTxt, on && S.modalItemTxtOn]}>{item.label}</Text>
                  </View>
                  {on && <MaterialCommunityIcons name="check-circle" size={rs(19)} color={INDIGO} />}
                </TouchableOpacity>
              );
            }}
            ItemSeparatorComponent={() => <View style={S.sep} />}
          />
        </View>
      </Modal>

      {/* ── Currency Modal ── */}
      <Modal visible={currModal} animationType="slide" transparent>
        <TouchableOpacity style={S.overlay} activeOpacity={1} onPress={() => setCurrModal(false)} />
        <View style={[S.sheet, { maxHeight: hp(44) }]}>
          <View style={S.handle} />
          <View style={S.sheetHead}>
            <Text style={S.sheetTitle}>{t("currency_label")}</Text>
            <TouchableOpacity onPress={() => setCurrModal(false)} style={S.sheetClose}>
              <MaterialCommunityIcons name="close" size={rs(19)} color="#9CA3AF" />
            </TouchableOpacity>
          </View>
          {CURRENCIES.map((c, i) => {
            const on = currency === c.code;
            return (
              <TouchableOpacity key={c.code} style={[S.modalItem, on && S.modalItemOn, i < CURRENCIES.length - 1 ? S.sep : null]} onPress={() => { setCurrency(c.code); setCurrModal(false); }} activeOpacity={0.75}>
                <View style={S.row}>
                  <Text style={{ fontSize: rs(22), marginRight: wp(3) }}>{c.flag}</Text>
                  <View>
                    <Text style={[S.modalItemTxt, on && S.modalItemTxtOn]}>{c.code}</Text>
                    <Text style={{ fontSize: rs(11), color: "#9CA3AF" }}>{c.name}</Text>
                  </View>
                </View>
                {on && <MaterialCommunityIcons name="check-circle" size={rs(19)} color={INDIGO} />}
              </TouchableOpacity>
            );
          })}
        </View>
      </Modal>

    </View>
  );
}

// ── Section row label ─────────────────────────────────────────────────────────
function Row({ num, label }: { num: number; label: string }) {
  if (num === 0) {
    return (
      <View style={{ flexDirection: "row", alignItems: "center", marginBottom: hp(1.4), gap: wp(2.5) }}>
        <View style={{ width: rs(24), height: rs(24), borderRadius: rs(8), backgroundColor: "#F1F5F9", alignItems: "center", justifyContent: "center" }}>
          <MaterialCommunityIcons name="toggle-switch-outline" size={rs(14)} color={INDIGO} />
        </View>
        <Text style={{ fontSize: rs(13.5), fontWeight: "700", color: "#374151" }}>{label}</Text>
      </View>
    );
  }
  return (
    <View style={{ flexDirection: "row", alignItems: "center", marginBottom: hp(1.4), gap: wp(2.5) }}>
      <LinearGradient colors={[GRAD_START, GRAD_END]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}
        style={{ width: rs(24), height: rs(24), borderRadius: rs(8), alignItems: "center", justifyContent: "center" }}>
        <Text style={{ color: "#fff", fontSize: rs(11), fontWeight: "800" }}>{num}</Text>
      </LinearGradient>
      <Text style={{ fontSize: rs(13.5), fontWeight: "700", color: "#374151" }}>{label}</Text>
    </View>
  );
}

// ── Styles ────────────────────────────────────────────────────────────────────
const S = StyleSheet.create({

  screen:    { flex: 1, backgroundColor: BG },
  scroll:    { flexGrow: 1, paddingVertical: hp(5), paddingHorizontal: wp(4.5), alignItems: "center" },
  container: { width: "100%", maxWidth: 600, alignSelf: "center" },

  // toast
  toast: {
    position: "absolute", top: hp(6.5), alignSelf: "center", zIndex: 999,
    flexDirection: "row", alignItems: "center",
    backgroundColor: "#10B981",
    paddingHorizontal: wp(5), paddingVertical: hp(1.3),
    borderRadius: 50, gap: wp(2),
    shadowColor: "#10B981", shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.35, shadowRadius: 12, elevation: 8,
  },
  toastTxt: { color: "#fff", fontSize: rs(13.5), fontWeight: "700" },

  // back
  backRow:  { flexDirection: "row", alignItems: "center", gap: wp(2), marginBottom: hp(2.5) },
  backIcon: { width: rs(30), height: rs(30), borderRadius: rs(10), backgroundColor: "#EEF2FF", alignItems: "center", justifyContent: "center" },
  backTxt:  { fontSize: rs(13), color: INDIGO, fontWeight: "600" },

  // page header
  header:    { alignItems: "center", marginBottom: hp(3.5) },
  headerIcon:{ width: rs(64), height: rs(64), borderRadius: rs(22), alignItems: "center", justifyContent: "center", marginBottom: hp(1.5),
               shadowColor: GRAD_END, shadowOffset: { width: 0, height: 8 }, shadowOpacity: 0.3, shadowRadius: 18, elevation: 10 } as any,
  tagLine:   { fontSize: rs(10.5), fontWeight: "800", color: INDIGO, letterSpacing: 1.8, textTransform: "uppercase", marginBottom: hp(0.4) },
  pageTitle: { fontSize: rs(28), fontWeight: "800", color: "#1F2937", letterSpacing: -0.4, textAlign: "center", marginBottom: hp(0.4) },
  pageSub:   { fontSize: rs(13), color: "#9CA3AF", textAlign: "center" },

  // card
  card: {
    backgroundColor: "#fff", borderRadius: 28, padding: wp(6), marginBottom: hp(3),
    shadowColor: INDIGO, shadowOffset: { width: 0, height: 10 }, shadowOpacity: 0.10, shadowRadius: 28, elevation: 10,
  },

  div: { height: 1, backgroundColor: "#F1F5F9", marginVertical: hp(2.8) },

  // helpers
  row:        { flexDirection: "row", alignItems: "center" },
  rowBetween: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  icon:       { marginRight: wp(1) },

  // active/inactive status toggle
  statusRow:    { flexDirection: "row", gap: wp(3) },
  statusBtn:    { flex: 1, alignItems: "center", paddingVertical: hp(2), borderRadius: 16, borderWidth: 1.5, borderColor: "#E5E7EB", backgroundColor: "#FAFAFA", gap: hp(0.4), overflow: "hidden" },
  statusBtnOn:  { borderColor: "#6EE7B7" },
  statusBtnOff: { borderColor: "#FCA5A5" },
  statusTxt:    { fontSize: rs(13.5), fontWeight: "700", color: "#9CA3AF" },
  statusTxtOn:  { color: "#059669" },
  statusTxtOff: { color: "#DC2626" },
  statusSub:    { fontSize: rs(10), color: "#9CA3AF", fontWeight: "500" },

  // inputs
  inputWrap: {
    flexDirection: "row", alignItems: "center",
    backgroundColor: "#fff", borderWidth: 1.5, borderColor: "#E5E7EB", borderRadius: 14,
    paddingHorizontal: wp(4), paddingVertical: hp(1.65), gap: wp(2),
  },
  inputErr:  { borderColor: "#FECACA", backgroundColor: "#FFF8F8" },
  input:     { flex: 1, fontSize: rs(14), color: "#1F2937", padding: 0 },
  textareaWrap: {
    borderWidth: 1.5, borderColor: "#E5E7EB", borderRadius: 14,
    paddingHorizontal: wp(4), paddingTop: hp(1.4), paddingBottom: hp(1),
  },
  textarea:  { fontSize: rs(14), color: "#1F2937", minHeight: hp(13), lineHeight: rs(14) * 1.7, padding: 0 },
  err:       { fontSize: rs(11.5), color: "#DC2626", marginTop: hp(0.5), marginLeft: wp(1) },
  counter:   { fontSize: rs(11), fontWeight: "700", marginBottom: hp(1.4) },
  counterOk: { color: "#10B981" },
  counterWarn:{ color: "#F59E0B" },

  // currency
  currTxt: { fontSize: rs(14), fontWeight: "700", color: "#374151" },

  // toggle per day/month
  toggleTrack: { flexDirection: "row", backgroundColor: "#F1F5F9", borderRadius: 50, padding: 4, marginBottom: hp(1.2) },
  toggleBtn:   { flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", paddingVertical: hp(1.1), borderRadius: 50, overflow: "hidden", gap: wp(1.5) },
  toggleBtnOn: {},
  toggleTxt:   { fontSize: rs(13), fontWeight: "600", color: "#9CA3AF" },
  toggleTxtOn: { color: "#fff" },

  // price preview
  previewBox: { flexDirection: "row", alignItems: "center", backgroundColor: "#EEF2FF", borderRadius: 10, paddingHorizontal: wp(3.5), paddingVertical: hp(1), gap: wp(2), marginTop: hp(0.5) },
  previewTxt: { fontSize: rs(13), color: INDIGO, fontWeight: "600" },

  // badge
  badge:    { backgroundColor: "#F1F5F9", paddingHorizontal: wp(2.5), paddingVertical: hp(0.3), borderRadius: 50, marginBottom: hp(1.4) },
  badgeTxt: { fontSize: rs(12), fontWeight: "700", color: "#9CA3AF" },

  // drop zone
  dropZone:     { borderRadius: 18, borderWidth: 2, borderColor: "#C7D2FE", borderStyle: "dashed", overflow: "hidden" },
  dropErr:      { borderColor: "#FECACA" },
  dropInner:    { alignItems: "center", justifyContent: "center", paddingVertical: hp(3.5), gap: hp(0.8) },
  dropIconWrap: { width: rs(52), height: rs(52), borderRadius: rs(16), backgroundColor: "#E0E7FF", alignItems: "center", justifyContent: "center", marginBottom: hp(0.2) },
  dropTitle:    { fontSize: rs(14), fontWeight: "700", color: INDIGO },
  dropSub:      { fontSize: rs(11), color: "#9CA3AF" },

  // image grid
  imgGrid:       { flexDirection: "row", flexWrap: "wrap", gap: wp(2.5) },
  imgItem:       { width: "47%", aspectRatio: 1.2, borderRadius: 14, overflow: "hidden", position: "relative", shadowColor: "#000", shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.13, shadowRadius: 8, elevation: 4 },
  imgThumb:      { width: "100%", height: "100%", resizeMode: "cover" },
  imgOverlay:    { ...StyleSheet.absoluteFillObject, backgroundColor: "rgba(79,70,229,0.65)", alignItems: "center", justifyContent: "center", gap: hp(0.5) },
  imgOverlayTxt: { fontSize: rs(10), color: "#fff", fontWeight: "700" },
  imgRemove:     { position: "absolute", top: 6, right: 6, width: rs(24), height: rs(24), borderRadius: rs(12), backgroundColor: "rgba(0,0,0,0.55)", alignItems: "center", justifyContent: "center" },
  mainBadge:     { position: "absolute", bottom: 6, left: 6, borderRadius: 6, paddingHorizontal: wp(2), paddingVertical: 2 },
  mainBadgeTxt:  { fontSize: rs(9), fontWeight: "800", color: "#fff", letterSpacing: 0.8 },
  savedBadge:    { position: "absolute", bottom: 6, right: 6, width: rs(20), height: rs(20), borderRadius: rs(10), backgroundColor: "#D1FAE5", alignItems: "center", justifyContent: "center" },

  // suggestions
  suggestBox:    { marginTop: hp(0.6), backgroundColor: "#fff", borderRadius: 14, borderWidth: 1, borderColor: "#E5E7EB", overflow: "hidden", shadowColor: "#000", shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.08, shadowRadius: 10, elevation: 4 },
  suggestItem:   { flexDirection: "row", alignItems: "center", paddingHorizontal: wp(4), paddingVertical: hp(1.4), gap: wp(2.5) },
  suggestBorder: { borderBottomWidth: 1, borderBottomColor: "#F1F5F9" },
  suggestTxt:    { flex: 1, fontSize: rs(12.5), color: "#374151", lineHeight: rs(12.5) * 1.5 },

  // loc saved
  locSaved:    { flexDirection: "row", alignItems: "center", gap: wp(1.5), marginTop: hp(1), backgroundColor: "#F0FDF4", paddingHorizontal: wp(3), paddingVertical: hp(0.8), borderRadius: 10 },
  locSavedTxt: { fontSize: rs(11.5), color: "#10B981", fontWeight: "600" },
  mapWrap:     { marginTop: hp(1.5), height: hp(22), borderRadius: 18, overflow: "hidden", borderWidth: 1, borderColor: "#E5E7EB" },

  // amenities
  amenGrid: { flexDirection: "row", flexWrap: "wrap", gap: wp(2.2) },
  amenItem: { width: "30%", alignItems: "center", justifyContent: "center", paddingVertical: hp(1.9), borderRadius: 16, borderWidth: 1.5, borderColor: "#E5E7EB", backgroundColor: "#fff", gap: hp(0.5), position: "relative", overflow: "hidden" },
  amenOn:   { borderColor: "#C7D2FE" },
  amenTxt:  { fontSize: rs(10.5), fontWeight: "600", color: "#C4C4D4", textAlign: "center" },
  amenTxtOn:{ color: INDIGO },
  amenCheck:{ position: "absolute", top: 5, right: 5, width: rs(16), height: rs(16), borderRadius: rs(8), backgroundColor: INDIGO, alignItems: "center", justifyContent: "center" },

  // capacity
  capGrid:  { flexDirection: "row", gap: wp(2.2) },
  capCard:  { flex: 1, alignItems: "center", backgroundColor: "#F8FAFC", borderRadius: 18, paddingVertical: hp(2.2), borderWidth: 1, borderColor: "#E5E7EB", gap: hp(0.4) },
  capLabel: { fontSize: rs(10.5), fontWeight: "600", color: "#9CA3AF" },
  capRow:   { flexDirection: "row", alignItems: "center", gap: wp(2.5), marginTop: hp(0.6) },
  capBtn:   { width: rs(28), height: rs(28), borderRadius: rs(14), backgroundColor: "#fff", alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: "#E5E7EB" },
  capVal:   { fontSize: rs(18), fontWeight: "800", color: "#1F2937", minWidth: rs(20), textAlign: "center" },

  // save button
  btnWrap: { marginTop: hp(3.5), shadowColor: GRAD_END, shadowOffset: { width: 0, height: 8 }, shadowOpacity: 0.4, shadowRadius: 18, elevation: 10 },
  btnGrad: { borderRadius: 50, overflow: "hidden" },
  btnInner:{ flexDirection: "row", alignItems: "center", justifyContent: "center", paddingVertical: hp(2.1), gap: wp(2.5) },
  btnTxt:  { color: "#fff", fontSize: rs(16), fontWeight: "700", letterSpacing: 0.4 },

  // delete button
  deleteBtn: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: wp(2), marginTop: hp(1.8), paddingVertical: hp(1.8), borderRadius: 50, borderWidth: 1.5, borderColor: "#FECACA", backgroundColor: "#FFF8F8" },
  deleteTxt: { fontSize: rs(14.5), fontWeight: "700", color: RED },

  // footer
  footer:    { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: wp(1.5), marginBottom: hp(2) },
  footerTxt: { fontSize: rs(10), color: "#C4C4C4", letterSpacing: 0.4 },

  // modals
  overlay:       { flex: 1, backgroundColor: "rgba(15,15,35,0.45)" },
  sheet:         { backgroundColor: "#fff", borderTopLeftRadius: 26, borderTopRightRadius: 26, paddingBottom: hp(5), maxHeight: hp(62) },
  handle:        { width: 40, height: 4, borderRadius: 2, backgroundColor: "#E5E7EB", alignSelf: "center", marginTop: hp(1.5), marginBottom: hp(0.5) },
  sheetHead:     { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: wp(5), paddingVertical: hp(1.6), borderBottomWidth: 1, borderBottomColor: "#F1F5F9" },
  sheetTitle:    { fontSize: rs(17), fontWeight: "700", color: "#1F2937" },
  sheetClose:    { width: rs(32), height: rs(32), borderRadius: rs(10), backgroundColor: "#F3F4F6", alignItems: "center", justifyContent: "center" },
  modalItem:     { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: wp(5), paddingVertical: hp(1.8) },
  modalItemOn:   { backgroundColor: "#EEF2FF" },
  modalItemTxt:  { fontSize: rs(15), color: "#374151", fontWeight: "500" },
  modalItemTxtOn:{ color: INDIGO, fontWeight: "700" },
  modalIconBox:  { width: rs(36), height: rs(36), borderRadius: rs(12), backgroundColor: "#F3F4F6", alignItems: "center", justifyContent: "center", marginRight: wp(3) },
  modalIconBoxOn:{ backgroundColor: INDIGO },
  sep: { height: 1, backgroundColor: "#F1F5F9" },

  availBtn:    { flexDirection: "row", alignItems: "center", gap: rs(5), backgroundColor: "#EEF2FF", borderRadius: rs(10), paddingHorizontal: rs(10), paddingVertical: rs(7) },
  availBtnTxt: { fontSize: rs(12), color: INDIGO, fontWeight: "700" },
});

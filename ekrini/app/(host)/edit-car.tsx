import { useState, useRef, useEffect, useCallback } from "react";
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
import * as ImagePicker from "expo-image-picker";
import * as ImageManipulator from "expo-image-manipulator";
import * as FileSystem from "expo-file-system/legacy";
import { useRouter, useLocalSearchParams } from "expo-router";
import LocationPicker from "@/src/components/LocationPicker";
import { supabase } from "@/src/services/supabase";
import { useAuth } from "@/src/features/auth/AuthContext";

// ── Responsive ─────────────────────────────────────────────────────────────────
const { width: W, height: H } = Dimensions.get("window");
const wp = (p: number) => (W * p) / 100;
const hp = (p: number) => (H * p) / 100;
const rs = (n: number) => Math.round(n * Math.min(W / 375, 1.4));

// ── Theme ──────────────────────────────────────────────────────────────────────
const INDIGO     = "#4F46E5";
const INDIGO_DRK = "#7C3AED";
const BG         = "#F5F6FA";
const RED        = "#EF4444";

// ── Static data ────────────────────────────────────────────────────────────────
const TRANSMISSIONS = [
  { value: "automatic", label: "Automatic", icon: "car-shift-pattern" },
  { value: "manual",    label: "Manual",    icon: "steering" },
] as const;

const FUEL_TYPES = [
  { value: "petrol",   label: "Petrol",   icon: "fuel" },
  { value: "diesel",   label: "Diesel",   icon: "barrel" },
  { value: "electric", label: "Electric", icon: "lightning-bolt" },
  { value: "hybrid",   label: "Hybrid",   icon: "leaf" },
] as const;

const CURRENCIES = [
  { code: "USD", flag: "🇺🇸", name: "US Dollar" },
  { code: "EUR", flag: "🇪🇺", name: "Euro" },
  { code: "TND", flag: "🇹🇳", name: "Tunisian Dinar" },
] as const;

const CAR_FEATURES = [
  { id: "ac",        label: "A/C",       icon: "air-conditioner" },
  { id: "gps",       label: "GPS",       icon: "navigation" },
  { id: "bluetooth", label: "Bluetooth", icon: "bluetooth" },
  { id: "camera",    label: "Camera",    icon: "camera-outline" },
  { id: "sunroof",   label: "Sunroof",   icon: "weather-sunny" },
  { id: "allwheel",  label: "All-Wheel", icon: "road-variant" },
] as const;

const MIN_WORDS  = 2;
const wordCount  = (s: string) => s.trim().split(/\s+/).filter(Boolean).length;
type ImageSlot   = { uri: string; isRemote?: boolean };

// ─────────────────────────────────────────────────────────────────────────────
export default function EditCarScreen() {
  const router = useRouter();
  const { user } = useAuth();
  const { id }   = useLocalSearchParams<{ id: string }>();

  // ── Form state ─────────────────────────────────────────────────────────────
  const [make,         setMake]         = useState("");
  const [model,        setModel]        = useState("");
  const [year,         setYear]         = useState("");
  const [transmission, setTransmission] = useState("automatic");
  const [fuelType,     setFuelType]     = useState("petrol");
  const [seats,        setSeats]        = useState(5);
  const [mileage,      setMileage]      = useState("");
  const [description,  setDescription]  = useState("");
  const [features,     setFeatures]     = useState<string[]>([]);
  const [price,        setPrice]        = useState("");
  const [currency,     setCurrency]     = useState("TND");
  const [priceType,    setPriceType]    = useState<"day" | "week" | "month">("day");
  const [images,       setImages]       = useState<ImageSlot[]>([]);
  const [address,      setAddress]      = useState("");
  const [lat,          setLat]          = useState<number | null>(null);
  const [lng,          setLng]          = useState<number | null>(null);
  const [isActive,     setIsActive]     = useState(true);

  // ── UI state ───────────────────────────────────────────────────────────────
  const [pageLoading, setPageLoading] = useState(true);
  const [saving,      setSaving]      = useState(false);
  const [deleting,    setDeleting]    = useState(false);
  const [errors,      setErrors]      = useState<Record<string, string>>({});
  const [currModal,   setCurrModal]   = useState(false);
  const [showPicker,  setShowPicker]  = useState(false);
  const [toast,       setToast]       = useState("");
  const [uploadIdx,   setUploadIdx]   = useState<number | null>(null);

  const toastAnim = useRef(new Animated.Value(0)).current;
  const btnScale  = useRef(new Animated.Value(1)).current;

  // ── Load car data ──────────────────────────────────────────────────────────
  useEffect(() => {
    if (!id) return;
    (async () => {
      const { data, error } = await supabase
        .from("properties")
        .select("*")
        .eq("id", id)
        .single();
      if (error || !data) {
        Alert.alert("Error", "Car listing not found");
        router.back();
        return;
      }
      setMake(data.make ?? "");
      setModel(data.model ?? "");
      setYear(data.year ? String(data.year) : "");
      setTransmission(data.transmission ?? "automatic");
      setFuelType(data.fuel_type ?? "petrol");
      setSeats(data.seats ?? 5);
      setMileage(data.mileage ? String(data.mileage) : "");
      setDescription(data.description ?? "");
      setFeatures(data.amenities ?? []);
      setPrice(data.price ? String(data.price) : "");
      setCurrency(data.currency ?? "TND");
      setPriceType(data.price_type ?? "day");
      setAddress(data.address ?? "");
      setLat(data.latitude ?? null);
      setLng(data.longitude ?? null);
      setIsActive(data.is_active !== false);
      setImages((data.images ?? []).map((uri: string) => ({ uri, isRemote: true })));
      setPageLoading(false);
    })();
  }, [id]);

  // ── Toast ──────────────────────────────────────────────────────────────────
  const showToast = (msg: string) => {
    setToast(msg);
    Animated.sequence([
      Animated.timing(toastAnim, { toValue: 1, duration: 260, useNativeDriver: true }),
      Animated.delay(2200),
      Animated.timing(toastAnim, { toValue: 0, duration: 260, useNativeDriver: true }),
    ]).start();
  };

  const btnIn  = () => Animated.spring(btnScale, { toValue: 0.97, useNativeDriver: true, speed: 300, bounciness: 0 }).start();
  const btnOut = () => Animated.spring(btnScale, { toValue: 1, useNativeDriver: true, speed: 300, bounciness: 3 }).start();

  // ── Image picker ───────────────────────────────────────────────────────────
  const pickImages = async () => {
    if (images.length >= 4) { Alert.alert("Max 4 photos allowed"); return; }
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== "granted") { Alert.alert("Permission needed", "Please allow photo access"); return; }
    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"] as any,
      allowsMultipleSelection: true,
      selectionLimit: 4 - images.length,
      quality: 1,
    });
    if (res.canceled || !res.assets.length) return;
    const slots = await Promise.all(
      res.assets.map(async (a) => {
        const actions: ImageManipulator.Action[] = (a.width ?? 0) > 1280 ? [{ resize: { width: 1280 } }] : [];
        const c = await ImageManipulator.manipulateAsync(a.uri, actions, {
          compress: 0.82,
          format: ImageManipulator.SaveFormat.JPEG,
        });
        return { uri: c?.uri ?? a.uri, isRemote: false };
      }),
    );
    setImages((p) => [...p, ...slots].slice(0, 4));
  };

  const removeImage = (idx: number) =>
    setImages((p) => p.filter((_, i) => i !== idx));

  const toggleFeature = (fid: string) =>
    setFeatures((p) => p.includes(fid) ? p.filter((x) => x !== fid) : [...p, fid]);

  // ── Upload new image ───────────────────────────────────────────────────────
  const uploadImg = async (uri: string, idx: number) => {
    setUploadIdx(idx);
    let bytes: Uint8Array;
    if (Platform.OS === "web") {
      const res = await fetch(uri);
      bytes = new Uint8Array(await res.arrayBuffer());
    } else {
      const base64 = await FileSystem.readAsStringAsync(uri, { encoding: "base64" });
      const binary = atob(base64);
      bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    }
    const path = `cars/${user!.id}/${Date.now()}_${idx}.jpg`;
    const { error } = await supabase.storage
      .from("property-images")
      .upload(path, bytes, { contentType: "image/jpeg", upsert: false });
    if (error) throw error;
    return supabase.storage.from("property-images").getPublicUrl(path).data.publicUrl;
  };

  // ── Validate ───────────────────────────────────────────────────────────────
  const validate = () => {
    const e: Record<string, string> = {};
    if (!make.trim())  e.make  = "Car brand is required";
    if (!model.trim()) e.model = "Car model is required";
    if (!year.trim() || isNaN(+year) || +year < 1980 || +year > new Date().getFullYear() + 1)
      e.year = "Enter a valid year";
    if (wordCount(description) < MIN_WORDS) e.description = `Minimum ${MIN_WORDS} words required`;
    if (!price || +price <= 0) e.price = "Enter a valid price";
    if (images.length === 0)   e.images = "At least 1 photo required";
    if (!address.trim())        e.location = "Pickup location is required";
    setErrors(e);
    return !Object.keys(e).length;
  };

  // ── Save ───────────────────────────────────────────────────────────────────
  const handleSave = async () => {
    if (!validate()) return;
    if (!user || !id) return;
    setSaving(true);
    try {
      // Upload only NEW local images; keep remote URLs as-is
      const urls: string[] = [];
      for (let i = 0; i < images.length; i++) {
        const img = images[i];
        if (img.isRemote) {
          urls.push(img.uri);
        } else {
          urls.push(await uploadImg(img.uri, i));
        }
      }
      setUploadIdx(null);

      const carTitle = `${year} ${make.trim()} ${model.trim()}`;
      const { error } = await supabase.from("properties").update({
        title:        carTitle,
        description:  description.trim(),
        price:        +price,
        price_type:   priceType,
        currency,
        address:      address.trim(),
        latitude:     lat,
        longitude:    lng,
        amenities:    features,
        images:       urls,
        make:         make.trim(),
        model:        model.trim(),
        year:         +year,
        transmission,
        fuel_type:    fuelType,
        seats,
        mileage:      mileage ? +mileage : null,
        is_active:    isActive,
      }).eq("id", id);

      if (error) throw error;
      showToast("Changes saved!");
      setTimeout(() => router.replace("/(host)/listings" as any), 2000);
    } catch (err: any) {
      setUploadIdx(null);
      Alert.alert("Error", err.message || "Failed to save changes");
    } finally {
      setSaving(false);
    }
  };

  // ── Delete ─────────────────────────────────────────────────────────────────
  const handleDelete = () => {
    Alert.alert(
      "Delete Car Listing",
      `Delete "${year} ${make} ${model}"? This cannot be undone.`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete", style: "destructive",
          onPress: async () => {
            setDeleting(true);
            try {
              // Remove images from storage
              const remotePaths = images
                .filter((img) => img.isRemote)
                .map((img) => {
                  const parts = img.uri.split("/property-images/");
                  return parts[1] ?? "";
                })
                .filter(Boolean);
              if (remotePaths.length) {
                await supabase.storage.from("property-images").remove(remotePaths);
              }
              const { error } = await supabase.from("properties").delete().eq("id", id!);
              if (error) throw error;
              router.replace("/(host)/listings" as any);
            } catch (err: any) {
              Alert.alert("Error", err.message || "Failed to delete");
            } finally {
              setDeleting(false);
            }
          },
        },
      ],
    );
  };

  const sym = (c: string) => c === "USD" ? "$" : c === "EUR" ? "€" : "DT ";

  // ── Loading ────────────────────────────────────────────────────────────────
  if (pageLoading) {
    return (
      <View style={{ flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: BG }}>
        <ActivityIndicator size="large" color={INDIGO} />
        <Text style={{ marginTop: 12, color: "#6B7280", fontWeight: "600" }}>Loading car details…</Text>
      </View>
    );
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // RENDER
  // ═══════════════════════════════════════════════════════════════════════════
  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: BG }}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      {/* ── Header ── */}
      <LinearGradient
        colors={[INDIGO, INDIGO_DRK]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={S.header}
      >
        <TouchableOpacity style={S.backBtn} onPress={() => router.back()} activeOpacity={0.8}>
          <MaterialCommunityIcons name="arrow-left" size={rs(22)} color="#fff" />
        </TouchableOpacity>
        <View style={S.headerCenter}>
          <Text style={S.headerTitle}>Edit Car Listing</Text>
          <Text style={S.headerSub} numberOfLines={1}>
            {year} {make} {model}
          </Text>
        </View>
        {/* Status toggle */}
        <TouchableOpacity
          style={[S.statusBadge, { backgroundColor: isActive ? "#22C55E30" : "#EF444430" }]}
          onPress={() => setIsActive((v) => !v)}
          activeOpacity={0.8}
        >
          <View style={[S.statusDot, { backgroundColor: isActive ? "#22C55E" : "#EF4444" }]} />
          <Text style={[S.statusTxt, { color: isActive ? "#22C55E" : "#EF4444" }]}>
            {isActive ? "Active" : "Inactive"}
          </Text>
        </TouchableOpacity>
      </LinearGradient>

      {/* ── Content ── */}
      <ScrollView
        contentContainerStyle={S.scroll}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >

        {/* ── Section: Car Info ── */}
        <Text style={S.sectionTitle}>Car Information</Text>

        <View style={S.fieldWrap}>
          <Text style={S.label}>Brand / Make <Text style={S.req}>*</Text></Text>
          <TextInput
            style={[S.input, errors.make && S.inputErr]}
            value={make}
            onChangeText={(v) => { setMake(v); setErrors((e) => ({ ...e, make: "" })); }}
            placeholder="e.g. Toyota, BMW, Renault"
            placeholderTextColor="#9CA3AF"
          />
          {errors.make ? <Text style={S.errTxt}>{errors.make}</Text> : null}
        </View>

        <View style={S.fieldWrap}>
          <Text style={S.label}>Model <Text style={S.req}>*</Text></Text>
          <TextInput
            style={[S.input, errors.model && S.inputErr]}
            value={model}
            onChangeText={(v) => { setModel(v); setErrors((e) => ({ ...e, model: "" })); }}
            placeholder="e.g. Camry, 3 Series, Clio"
            placeholderTextColor="#9CA3AF"
          />
          {errors.model ? <Text style={S.errTxt}>{errors.model}</Text> : null}
        </View>

        <View style={S.rowFields}>
          <View style={[S.fieldWrap, { flex: 1 }]}>
            <Text style={S.label}>Year <Text style={S.req}>*</Text></Text>
            <TextInput
              style={[S.input, errors.year && S.inputErr]}
              value={year}
              onChangeText={(v) => { setYear(v.replace(/[^0-9]/g, "")); setErrors((e) => ({ ...e, year: "" })); }}
              placeholder={String(new Date().getFullYear())}
              placeholderTextColor="#9CA3AF"
              keyboardType="numeric"
              maxLength={4}
            />
            {errors.year ? <Text style={S.errTxt}>{errors.year}</Text> : null}
          </View>
          <View style={[S.fieldWrap, { flex: 1 }]}>
            <Text style={S.label}>Mileage (km) <Text style={S.optional}>optional</Text></Text>
            <TextInput
              style={S.input}
              value={mileage}
              onChangeText={(v) => setMileage(v.replace(/[^0-9]/g, ""))}
              placeholder="e.g. 45000"
              placeholderTextColor="#9CA3AF"
              keyboardType="numeric"
            />
          </View>
        </View>

        {/* ── Section: Details ── */}
        <Text style={S.sectionTitle}>Vehicle Details</Text>

        <View style={S.fieldWrap}>
          <Text style={S.label}>Transmission</Text>
          <View style={S.optionRow}>
            {TRANSMISSIONS.map((tr) => (
              <TouchableOpacity
                key={tr.value}
                style={[S.optionBtn, transmission === tr.value && S.optionBtnActive]}
                onPress={() => setTransmission(tr.value)}
                activeOpacity={0.8}
              >
                <MaterialCommunityIcons
                  name={tr.icon as any}
                  size={rs(18)}
                  color={transmission === tr.value ? "#fff" : "#6B7280"}
                />
                <Text style={[S.optionBtnTxt, transmission === tr.value && S.optionBtnTxtActive]}>
                  {tr.label}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>

        <View style={S.fieldWrap}>
          <Text style={S.label}>Fuel Type</Text>
          <View style={S.gridRow}>
            {FUEL_TYPES.map((ft) => (
              <TouchableOpacity
                key={ft.value}
                style={[S.gridBtn, fuelType === ft.value && S.gridBtnActive]}
                onPress={() => setFuelType(ft.value)}
                activeOpacity={0.8}
              >
                <MaterialCommunityIcons
                  name={ft.icon as any}
                  size={rs(16)}
                  color={fuelType === ft.value ? "#fff" : "#6B7280"}
                />
                <Text style={[S.gridBtnTxt, fuelType === ft.value && S.gridBtnTxtActive]}>
                  {ft.label}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>

        <View style={S.fieldWrap}>
          <Text style={S.label}>Seats</Text>
          <View style={S.counterRow}>
            <TouchableOpacity style={S.counterBtn} onPress={() => setSeats((v) => Math.max(1, v - 1))}>
              <MaterialCommunityIcons name="minus" size={rs(18)} color={INDIGO} />
            </TouchableOpacity>
            <Text style={S.counterVal}>{seats}</Text>
            <TouchableOpacity style={S.counterBtn} onPress={() => setSeats((v) => Math.min(15, v + 1))}>
              <MaterialCommunityIcons name="plus" size={rs(18)} color={INDIGO} />
            </TouchableOpacity>
          </View>
        </View>

        <View style={S.fieldWrap}>
          <Text style={S.label}>Features & Extras</Text>
          <View style={S.featureGrid}>
            {CAR_FEATURES.map((f) => {
              const active = features.includes(f.id);
              return (
                <TouchableOpacity
                  key={f.id}
                  style={[S.featureChip, active && S.featureChipActive]}
                  onPress={() => toggleFeature(f.id)}
                  activeOpacity={0.8}
                >
                  <MaterialCommunityIcons name={f.icon as any} size={rs(15)} color={active ? "#fff" : "#6B7280"} />
                  <Text style={[S.featureTxt, active && S.featureTxtActive]}>{f.label}</Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>

        {/* ── Section: Description ── */}
        <Text style={S.sectionTitle}>Description</Text>
        <View style={S.fieldWrap}>
          <TextInput
            style={[S.textarea, errors.description && S.inputErr]}
            value={description}
            onChangeText={(v) => { setDescription(v); setErrors((e) => ({ ...e, description: "" })); }}
            placeholder="Describe the car — condition, features, rules…"
            placeholderTextColor="#9CA3AF"
            multiline
            numberOfLines={5}
            textAlignVertical="top"
          />
          <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
            {errors.description ? <Text style={S.errTxt}>{errors.description}</Text> : <View />}
            <Text style={S.wordCount}>{wordCount(description)} words</Text>
          </View>
        </View>

        {/* ── Section: Pricing ── */}
        <Text style={S.sectionTitle}>Pricing</Text>

        <View style={S.fieldWrap}>
          <Text style={S.label}>Price <Text style={S.req}>*</Text></Text>
          <View style={[S.priceRow, errors.price && S.inputErr]}>
            <Text style={S.currSymbol}>{sym(currency)}</Text>
            <TextInput
              style={S.priceInput}
              value={price}
              onChangeText={(v) => { setPrice(v.replace(/[^0-9.]/g, "")); setErrors((e) => ({ ...e, price: "" })); }}
              placeholder="0"
              placeholderTextColor="#9CA3AF"
              keyboardType="numeric"
            />
          </View>
          {errors.price ? <Text style={S.errTxt}>{errors.price}</Text> : null}
        </View>

        <View style={S.rowFields}>
          <View style={[S.fieldWrap, { flex: 1 }]}>
            <Text style={S.label}>Currency</Text>
            <TouchableOpacity style={S.selectBtn} onPress={() => setCurrModal(true)} activeOpacity={0.8}>
              <Text style={S.selectBtnTxt}>
                {CURRENCIES.find((c) => c.code === currency)?.flag} {currency}
              </Text>
              <MaterialCommunityIcons name="chevron-down" size={rs(16)} color="#6B7280" />
            </TouchableOpacity>
          </View>
          <View style={[S.fieldWrap, { flex: 1 }]}>
            <Text style={S.label}>Per</Text>
            <View style={S.optionRow}>
              {(["day", "week", "month"] as const).map((pt) => (
                <TouchableOpacity
                  key={pt}
                  style={[S.priceTypeBtn, priceType === pt && S.priceTypeBtnActive]}
                  onPress={() => setPriceType(pt)}
                  activeOpacity={0.8}
                >
                  <Text style={[S.priceTypeTxt, priceType === pt && S.priceTypeTxtActive]}>
                    {pt.charAt(0).toUpperCase() + pt.slice(1)}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>
        </View>

        {/* ── Section: Photos ── */}
        <Text style={S.sectionTitle}>Photos</Text>
        {errors.images ? <Text style={[S.errTxt, { marginBottom: hp(1) }]}>{errors.images}</Text> : null}

        <View style={S.photoGrid}>
          {images.map((img, idx) => (
            <View key={idx} style={S.photoSlot}>
              <Image source={{ uri: img.uri }} style={S.photoImg} resizeMode="cover" />
              {uploadIdx === idx && (
                <View style={S.photoOverlay}>
                  <ActivityIndicator color="#fff" />
                </View>
              )}
              <TouchableOpacity style={S.photoRemove} onPress={() => removeImage(idx)}>
                <MaterialCommunityIcons name="close" size={rs(13)} color="#fff" />
              </TouchableOpacity>
              {idx === 0 && (
                <View style={S.photoCoverBadge}><Text style={S.photoCoverTxt}>Cover</Text></View>
              )}
            </View>
          ))}
          {images.length < 4 && (
            <TouchableOpacity style={S.photoAdd} onPress={pickImages} activeOpacity={0.8}>
              <MaterialCommunityIcons name="camera-plus-outline" size={rs(26)} color={INDIGO} />
              <Text style={S.photoAddTxt}>Add Photo</Text>
            </TouchableOpacity>
          )}
        </View>
        <Text style={S.photoHint}>{images.length}/4 photos</Text>

        {/* ── Section: Location ── */}
        <Text style={S.sectionTitle}>Pickup Location</Text>

        <TouchableOpacity
          style={[S.locationBtn, errors.location && S.inputErr]}
          onPress={() => setShowPicker(true)}
          activeOpacity={0.8}
        >
          <MaterialCommunityIcons name="map-marker-outline" size={rs(20)} color={address ? INDIGO : "#9CA3AF"} />
          <Text style={[S.locationBtnTxt, address && { color: "#111827" }]} numberOfLines={2}>
            {address || "Tap to set pickup location on map"}
          </Text>
          <MaterialCommunityIcons name="pencil-outline" size={rs(15)} color="#9CA3AF" />
        </TouchableOpacity>
        {errors.location ? <Text style={S.errTxt}>{errors.location}</Text> : null}

        {/* ── Delete button ── */}
        <TouchableOpacity
          style={S.deleteBtn}
          onPress={handleDelete}
          activeOpacity={0.85}
          disabled={deleting}
        >
          {deleting
            ? <ActivityIndicator color={RED} />
            : <>
                <MaterialCommunityIcons name="trash-can-outline" size={rs(18)} color={RED} />
                <Text style={S.deleteBtnTxt}>Delete Car Listing</Text>
              </>
          }
        </TouchableOpacity>

        <View style={{ height: hp(12) }} />
      </ScrollView>

      {/* ── Save footer ── */}
      <View style={S.footer}>
        <Animated.View style={{ transform: [{ scale: btnScale }] }}>
          <TouchableOpacity
            style={S.saveBtn}
            onPressIn={btnIn}
            onPressOut={btnOut}
            onPress={handleSave}
            activeOpacity={1}
            disabled={saving}
          >
            {saving ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <LinearGradient
                colors={[INDIGO, INDIGO_DRK]}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 0 }}
                style={S.saveGrad}
              >
                <MaterialCommunityIcons name="content-save-outline" size={rs(20)} color="#fff" />
                <Text style={S.saveTxt}>Save Changes</Text>
              </LinearGradient>
            )}
          </TouchableOpacity>
        </Animated.View>
      </View>

      {/* ── Currency modal ── */}
      <Modal visible={currModal} transparent animationType="slide" onRequestClose={() => setCurrModal(false)}>
        <TouchableOpacity style={S.modalOverlay} activeOpacity={1} onPress={() => setCurrModal(false)} />
        <View style={S.modal}>
          <View style={S.modalHandle} />
          <Text style={S.modalTitle}>Select Currency</Text>
          <FlatList
            data={CURRENCIES}
            keyExtractor={(c) => c.code}
            renderItem={({ item }) => (
              <TouchableOpacity
                style={[S.modalItem, currency === item.code && S.modalItemActive]}
                onPress={() => { setCurrency(item.code); setCurrModal(false); }}
                activeOpacity={0.8}
              >
                <Text style={S.modalFlag}>{item.flag}</Text>
                <View style={{ flex: 1 }}>
                  <Text style={S.modalItemCode}>{item.code}</Text>
                  <Text style={S.modalItemName}>{item.name}</Text>
                </View>
                {currency === item.code && (
                  <MaterialCommunityIcons name="check-circle" size={rs(20)} color={INDIGO} />
                )}
              </TouchableOpacity>
            )}
          />
        </View>
      </Modal>

      {/* ── Location picker ── */}
      <LocationPicker
        visible={showPicker}
        initialLat={lat}
        initialLng={lng}
        onClose={() => setShowPicker(false)}
        onConfirm={(la, lo, addr) => {
          setAddress(addr);
          setLat(la);
          setLng(lo);
          setShowPicker(false);
          setErrors((e) => ({ ...e, location: "" }));
        }}
      />

      {/* ── Toast ── */}
      <Animated.View
        style={[
          S.toast,
          {
            opacity: toastAnim,
            transform: [{ translateY: toastAnim.interpolate({ inputRange: [0, 1], outputRange: [20, 0] }) }],
          },
        ]}
        pointerEvents="none"
      >
        <MaterialCommunityIcons name="check-circle" size={rs(18)} color="#fff" />
        <Text style={S.toastTxt}>{toast}</Text>
      </Animated.View>
    </KeyboardAvoidingView>
  );
}

// ── Styles ────────────────────────────────────────────────────────────────────
const S = StyleSheet.create({
  header: {
    paddingTop: hp(6),
    paddingBottom: hp(2),
    paddingHorizontal: wp(5),
    flexDirection: "row",
    alignItems: "center",
    gap: wp(3),
    borderBottomLeftRadius: 24,
    borderBottomRightRadius: 24,
  },
  backBtn: {
    width: rs(40), height: rs(40),
    borderRadius: rs(12),
    backgroundColor: "rgba(255,255,255,0.2)",
    alignItems: "center", justifyContent: "center",
  },
  headerCenter: { flex: 1 },
  headerTitle: { fontSize: rs(17), fontWeight: "800", color: "#fff" },
  headerSub:   { fontSize: rs(11.5), color: "rgba(255,255,255,0.75)", marginTop: 2 },
  statusBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: wp(2.5),
    paddingVertical: hp(0.5),
    borderRadius: 50,
  },
  statusDot: { width: 7, height: 7, borderRadius: 4 },
  statusTxt: { fontSize: rs(11), fontWeight: "700" },

  scroll: { paddingHorizontal: wp(5), paddingTop: hp(2.5), paddingBottom: hp(4) },

  sectionTitle: {
    fontSize: rs(11),
    fontWeight: "800",
    color: "#9CA3AF",
    letterSpacing: 1.4,
    textTransform: "uppercase",
    marginTop: hp(2.5),
    marginBottom: hp(1.2),
  },

  fieldWrap: { gap: hp(0.7), marginBottom: hp(1.5) },
  label:    { fontSize: rs(13), fontWeight: "700", color: "#374151" },
  req:      { color: RED },
  optional: { fontSize: rs(11), fontWeight: "500", color: "#9CA3AF" },

  rowFields: { flexDirection: "row", gap: wp(3) },

  input: {
    borderWidth: 1.5, borderColor: "#E5E7EB", borderRadius: 14,
    paddingHorizontal: wp(4), paddingVertical: hp(1.4),
    fontSize: rs(14), color: "#111827", backgroundColor: "#fff",
  },
  inputErr: { borderColor: RED },
  errTxt:   { fontSize: rs(11.5), color: RED, fontWeight: "500" },

  textarea: {
    borderWidth: 1.5, borderColor: "#E5E7EB", borderRadius: 14,
    paddingHorizontal: wp(4), paddingVertical: hp(1.4),
    fontSize: rs(14), color: "#111827", backgroundColor: "#fff",
    minHeight: hp(14),
  },
  wordCount: { fontSize: rs(11), color: "#9CA3AF", textAlign: "right" },

  optionRow: { flexDirection: "row", gap: wp(3) },
  optionBtn: {
    flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "center",
    gap: wp(2), paddingVertical: hp(1.4),
    borderRadius: 14, borderWidth: 1.5, borderColor: "#E5E7EB", backgroundColor: "#fff",
  },
  optionBtnActive:    { backgroundColor: INDIGO, borderColor: INDIGO },
  optionBtnTxt:       { fontSize: rs(13), fontWeight: "700", color: "#6B7280" },
  optionBtnTxtActive: { color: "#fff" },

  gridRow: { flexDirection: "row", flexWrap: "wrap", gap: wp(2.5) },
  gridBtn: {
    flexDirection: "row", alignItems: "center", gap: wp(2),
    paddingHorizontal: wp(3.5), paddingVertical: hp(1.1),
    borderRadius: 12, borderWidth: 1.5, borderColor: "#E5E7EB", backgroundColor: "#fff",
  },
  gridBtnActive:    { backgroundColor: INDIGO, borderColor: INDIGO },
  gridBtnTxt:       { fontSize: rs(12.5), fontWeight: "600", color: "#6B7280" },
  gridBtnTxtActive: { color: "#fff" },

  counterRow: { flexDirection: "row", alignItems: "center", gap: wp(5) },
  counterBtn: {
    width: rs(40), height: rs(40), borderRadius: rs(12),
    backgroundColor: "#EEF2FF", alignItems: "center", justifyContent: "center",
  },
  counterVal: { fontSize: rs(20), fontWeight: "800", color: "#111827", minWidth: 30, textAlign: "center" },

  featureGrid: { flexDirection: "row", flexWrap: "wrap", gap: wp(2) },
  featureChip: {
    flexDirection: "row", alignItems: "center", gap: wp(1.5),
    paddingHorizontal: wp(3), paddingVertical: hp(0.8),
    borderRadius: 50, borderWidth: 1.5, borderColor: "#E5E7EB", backgroundColor: "#fff",
  },
  featureChipActive:  { backgroundColor: INDIGO, borderColor: INDIGO },
  featureTxt:         { fontSize: rs(12), fontWeight: "600", color: "#6B7280" },
  featureTxtActive:   { color: "#fff" },

  priceRow: {
    flexDirection: "row", alignItems: "center",
    borderWidth: 1.5, borderColor: "#E5E7EB", borderRadius: 14,
    backgroundColor: "#fff", overflow: "hidden",
  },
  currSymbol: { paddingHorizontal: wp(4), fontSize: rs(16), fontWeight: "800", color: INDIGO },
  priceInput: { flex: 1, paddingVertical: hp(1.4), fontSize: rs(20), fontWeight: "800", color: "#111827" },

  selectBtn: {
    flexDirection: "row", alignItems: "center", justifyContent: "space-between",
    borderWidth: 1.5, borderColor: "#E5E7EB", borderRadius: 14,
    paddingHorizontal: wp(3.5), paddingVertical: hp(1.4), backgroundColor: "#fff",
  },
  selectBtnTxt: { fontSize: rs(13.5), color: "#111827", fontWeight: "600" },

  priceTypeBtn: {
    flex: 1, alignItems: "center", paddingVertical: hp(1.2),
    borderRadius: 12, borderWidth: 1.5, borderColor: "#E5E7EB", backgroundColor: "#fff",
  },
  priceTypeBtnActive: { backgroundColor: INDIGO, borderColor: INDIGO },
  priceTypeTxt:       { fontSize: rs(11.5), fontWeight: "700", color: "#6B7280" },
  priceTypeTxtActive: { color: "#fff" },

  photoGrid:  { flexDirection: "row", flexWrap: "wrap", gap: wp(3) },
  photoSlot:  {
    width: (W - wp(10) - wp(3)) / 2,
    height: (W - wp(10) - wp(3)) / 2 * 0.65,
    borderRadius: 14, overflow: "hidden",
  },
  photoImg:    { width: "100%", height: "100%" },
  photoOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(0,0,0,0.5)",
    alignItems: "center", justifyContent: "center",
  },
  photoRemove: {
    position: "absolute", top: 5, right: 5,
    width: rs(20), height: rs(20), borderRadius: rs(10),
    backgroundColor: "rgba(0,0,0,0.55)",
    alignItems: "center", justifyContent: "center",
  },
  photoCoverBadge: {
    position: "absolute", bottom: 5, left: 5,
    backgroundColor: "rgba(0,0,0,0.5)",
    paddingHorizontal: 6, paddingVertical: 2, borderRadius: 50,
  },
  photoCoverTxt: { fontSize: rs(8.5), fontWeight: "700", color: "#fff" },
  photoAdd: {
    width: (W - wp(10) - wp(3)) / 2,
    height: (W - wp(10) - wp(3)) / 2 * 0.65,
    borderRadius: 14, borderWidth: 2, borderColor: INDIGO, borderStyle: "dashed",
    alignItems: "center", justifyContent: "center", gap: 5, backgroundColor: "#EEF2FF",
  },
  photoAddTxt: { fontSize: rs(11.5), fontWeight: "700", color: INDIGO },
  photoHint:   { fontSize: rs(11.5), color: "#9CA3AF", textAlign: "center", marginTop: hp(0.5) },

  locationBtn: {
    flexDirection: "row", alignItems: "center", gap: wp(3),
    borderWidth: 1.5, borderColor: "#E5E7EB", borderRadius: 14,
    paddingHorizontal: wp(4), paddingVertical: hp(1.7), backgroundColor: "#fff",
  },
  locationBtnTxt: { flex: 1, fontSize: rs(13.5), color: "#9CA3AF", fontWeight: "500" },

  deleteBtn: {
    flexDirection: "row", alignItems: "center", justifyContent: "center",
    gap: wp(2), marginTop: hp(3.5), paddingVertical: hp(1.8),
    borderRadius: 16, borderWidth: 1.5, borderColor: RED,
    backgroundColor: "#FEF2F2",
  },
  deleteBtnTxt: { fontSize: rs(14.5), fontWeight: "700", color: RED },

  footer: {
    position: "absolute", bottom: 0, left: 0, right: 0,
    backgroundColor: "#fff", paddingHorizontal: wp(5),
    paddingTop: hp(1.5), paddingBottom: hp(3.5),
    borderTopWidth: 1, borderTopColor: "#F1F5F9",
  },
  saveBtn:  { borderRadius: 16, overflow: "hidden" },
  saveGrad: {
    flexDirection: "row", alignItems: "center", justifyContent: "center",
    gap: wp(2), paddingVertical: hp(1.8),
  },
  saveTxt: { fontSize: rs(15), fontWeight: "800", color: "#fff" },

  modalOverlay: { flex: 1, backgroundColor: "rgba(0,0,0,0.4)" },
  modal: {
    position: "absolute", bottom: 0, left: 0, right: 0,
    backgroundColor: "#fff", borderTopLeftRadius: 28, borderTopRightRadius: 28,
    paddingTop: hp(1), paddingBottom: hp(4), maxHeight: hp(55),
  },
  modalHandle: {
    width: 40, height: 4, borderRadius: 2, backgroundColor: "#E5E7EB",
    alignSelf: "center", marginBottom: hp(1.5),
  },
  modalTitle:    { fontSize: rs(16), fontWeight: "800", color: "#111827", marginBottom: hp(1), paddingHorizontal: wp(5) },
  modalItem:     { flexDirection: "row", alignItems: "center", gap: wp(3), paddingVertical: hp(1.6), paddingHorizontal: wp(5), borderBottomWidth: 1, borderBottomColor: "#F9FAFB" },
  modalItemActive: { backgroundColor: "#EEF2FF" },
  modalFlag:     { fontSize: rs(22) },
  modalItemCode: { fontSize: rs(13.5), fontWeight: "700", color: "#111827" },
  modalItemName: { fontSize: rs(11.5), color: "#6B7280" },

  toast: {
    position: "absolute", bottom: hp(12), alignSelf: "center",
    flexDirection: "row", alignItems: "center", gap: wp(2),
    backgroundColor: "#10B981", paddingHorizontal: wp(5), paddingVertical: hp(1.2), borderRadius: 50,
  },
  toastTxt: { fontSize: rs(13.5), fontWeight: "700", color: "#fff" },
});

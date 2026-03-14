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
import { pickAndCompress, uploadToStorage } from "@/src/utils/imageUtils";
import { useRouter, useFocusEffect } from "expo-router";
import LocationPicker from "@/src/components/LocationPicker";
import { supabase } from "@/src/services/supabase";
import { useAuth } from "@/src/features/auth/AuthContext";

// ── Responsive ─────────────────────────────────────────────────────────────────
const { width: W, height: H } = Dimensions.get("window");
const wp = (p: number) => (W * p) / 100;
const hp = (p: number) => (H * p) / 100;
const rs = (n: number) => Math.round(n * Math.min(W / 375, 1.4));

// ── Theme — same as app ────────────────────────────────────────────────────────
const BLUE      = "#4F46E5";
const BLUE_DARK = "#7C3AED";
const BG        = "#F5F6FA";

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
  { id: "ac",         label: "A/C",          icon: "air-conditioner" },
  { id: "gps",        label: "GPS",           icon: "navigation" },
  { id: "bluetooth",  label: "Bluetooth",     icon: "bluetooth" },
  { id: "camera",     label: "Camera",        icon: "camera-outline" },
  { id: "sunroof",    label: "Sunroof",       icon: "weather-sunny" },
  { id: "allwheel",   label: "All-Wheel",     icon: "road-variant" },
] as const;

const STEPS = [
  { key: "basics",      label: "Car Info",    icon: "car-info" },
  { key: "details",     label: "Details",     icon: "format-list-checks" },
  { key: "description", label: "Description", icon: "text" },
  { key: "pricing",     label: "Pricing",     icon: "cash" },
  { key: "photos",      label: "Photos",      icon: "image-multiple" },
  { key: "location",    label: "Location",    icon: "map-marker" },
] as const;

const MIN_WORDS = 2;
const wordCount = (s: string) => s.trim().split(/\s+/).filter(Boolean).length;
type ImageSlot = { uri: string };

// ── Static map preview ─────────────────────────────────────────────────────────
const staticMapHtml = (lat: number, lng: number) => `<!DOCTYPE html><html>
<head><meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no">
<link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css"/>
<script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
<style>*{margin:0;padding:0;box-sizing:border-box}html,body,#map{width:100%;height:100%}</style></head>
<body><div id="map"></div><script>
var map=L.map('map',{zoomControl:false,attributionControl:false,dragging:false,touchZoom:false,doubleClickZoom:false,scrollWheelZoom:false,boxZoom:false,keyboard:false}).setView([${lat},${lng}],15);
L.tileLayer('https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png',{maxZoom:20}).addTo(map);
var el=document.createElement('div');el.style.cssText='width:28px;height:28px;border-radius:50% 50% 50% 0;background:linear-gradient(135deg,#0EA5E9,#0284C7);border:3px solid white;box-shadow:0 4px 16px rgba(14,165,233,.55);transform:rotate(-45deg)';
L.marker([${lat},${lng}],{icon:L.divIcon({html:el,iconSize:[28,28],iconAnchor:[14,28],className:''})}).addTo(map);
</script></body></html>`;

// ─────────────────────────────────────────────────────────────────────────────
export default function AddCarScreen() {
  const router = useRouter();
  const { user } = useAuth();

  // ── Step ───────────────────────────────────────────────────────────────────
  const [step, setStep] = useState(0);

  // ── Form fields ────────────────────────────────────────────────────────────
  const [make,         setMake]         = useState("");
  const [model,        setModel]        = useState("");
  const [year,         setYear]         = useState("");
  const [transmission, setTransmission] = useState("automatic");
  const [fuelType,     setFuelType]     = useState("petrol");
  const [seats,        setSeats]        = useState(5);
  const [mileage,      setMileage]      = useState("");

  const [description, setDescription] = useState("");
  const [features,    setFeatures]    = useState<string[]>([]);

  const [price,     setPrice]     = useState("");
  const [currency,  setCurrency]  = useState("TND");
  const [priceType, setPriceType] = useState<"day" | "week" | "month">("day");

  const [images,  setImages]  = useState<ImageSlot[]>([]);
  const [address, setAddress] = useState("");
  const [lat,     setLat]     = useState<number | null>(null);
  const [lng,     setLng]     = useState<number | null>(null);

  // ── UI state ───────────────────────────────────────────────────────────────
  const [loading,    setLoading]    = useState(false);
  const [errors,     setErrors]     = useState<Record<string, string>>({});
  const [currModal,  setCurrModal]  = useState(false);
  const [showPicker, setShowPicker] = useState(false);
  const [toast,      setToast]      = useState("");
  const [uploadIdx,  setUploadIdx]  = useState<number | null>(null);

  // ── Animations ─────────────────────────────────────────────────────────────
  const slideAnim = useRef(new Animated.Value(0)).current;
  const toastAnim = useRef(new Animated.Value(0)).current;
  const btnScale  = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    Animated.timing(slideAnim, { toValue: 0, duration: 400, useNativeDriver: true }).start();
  }, [step]);

  // ── Reset to step 0 every time the screen is focused (tab cache fix) ───────
  useFocusEffect(
    useCallback(() => {
      setStep(0);
      setErrors({});
      slideAnim.setValue(0);
    }, [slideAnim]),
  );

  // ── Toast ──────────────────────────────────────────────────────────────────
  const showToast = (msg: string) => {
    setToast(msg);
    Animated.sequence([
      Animated.timing(toastAnim, { toValue: 1, duration: 260, useNativeDriver: true }),
      Animated.delay(2500),
      Animated.timing(toastAnim, { toValue: 0, duration: 260, useNativeDriver: true }),
    ]).start();
  };

  // ── Button animation ───────────────────────────────────────────────────────
  const btnIn  = () => Animated.spring(btnScale, { toValue: 0.97, useNativeDriver: true, speed: 300, bounciness: 0 }).start();
  const btnOut = () => Animated.spring(btnScale, { toValue: 1, useNativeDriver: true, speed: 300, bounciness: 3 }).start();

  // ── Image picker ───────────────────────────────────────────────────────────
  const pickImages = async () => {
    if (images.length >= 4) { Alert.alert("Max 4 photos allowed"); return; }
    const picked = await pickAndCompress({ preset: "property", limit: 4 - images.length });
    if (!picked) return;
    setImages((p) => [...p, ...picked].slice(0, 4));
    setErrors((e) => ({ ...e, images: "" }));
  };

  const removeImage = (idx: number) =>
    setImages((p) => p.filter((_, i) => i !== idx));

  // ── Features toggle ────────────────────────────────────────────────────────
  const toggleFeature = (id: string) =>
    setFeatures((p) => p.includes(id) ? p.filter((x) => x !== id) : [...p, id]);

  // ── Step validation ────────────────────────────────────────────────────────
  const validateStep = (s: number) => {
    const e: Record<string, string> = {};
    if (s === 0) {
      if (!make.trim())  e.make  = "Car brand is required";
      if (!model.trim()) e.model = "Car model is required";
      if (!year.trim() || isNaN(+year) || +year < 1980 || +year > new Date().getFullYear() + 1)
        e.year = "Enter a valid year (1980–" + (new Date().getFullYear() + 1) + ")";
    }
    if (s === 2) {
      if (wordCount(description) < MIN_WORDS)
        e.description = `Minimum ${MIN_WORDS} words required (${wordCount(description)}/${MIN_WORDS})`;
    }
    if (s === 3) {
      if (!price || +price <= 0) e.price = "Enter a valid price";
    }
    if (s === 4) {
      if (images.length === 0) e.images = "At least 1 photo required";
    }
    if (s === 5) {
      if (!address.trim()) e.location = "Pickup location is required";
    }
    setErrors(e);
    return !Object.keys(e).length;
  };

  // ── Navigate steps ─────────────────────────────────────────────────────────
  const goNext = () => {
    if (!validateStep(step)) return;
    slideAnim.setValue(18);
    setStep((s) => s + 1);
  };
  const goPrev = () => {
    slideAnim.setValue(-18);
    setStep((s) => s - 1);
  };

  // ── Submit ─────────────────────────────────────────────────────────────────
  const handleSubmit = async () => {
    if (!validateStep(5)) return;
    if (!user) { Alert.alert("Session expired", "Please log in again"); return; }
    setLoading(true);
    try {
      const urls: string[] = [];
      for (let i = 0; i < images.length; i++)
        urls.push(await uploadToStorage(images[i].uri, {
          bucket: "property-images",
          path: `cars/${user.id}/${Date.now()}_${i}.webp`,
        }));

      const carTitle = `${year} ${make.trim()} ${model.trim()}`;

      const { error } = await supabase.from("properties").insert({
        user_id: user.id,
        listing_category: "car",
        title: carTitle,
        description: description.trim(),
        price: +price,
        price_type: priceType,
        currency,
        property_type: null,
        address: address.trim(),
        latitude: lat,
        longitude: lng,
        amenities: features,
        images: urls,
        make: make.trim(),
        model: model.trim(),
        year: +year,
        transmission,
        fuel_type: fuelType,
        seats,
        mileage: mileage ? +mileage : null,
        created_at: new Date().toISOString(),
      });
      if (error) throw error;
      showToast("Car listing published!");
      setTimeout(() => router.replace("/(host)/dashboard" as any), 2200);
    } catch (err: any) {
      setUploadIdx(null);
      Alert.alert("Error", err.message || "Failed to publish listing");
    } finally {
      setLoading(false);
    }
  };

  // ── Helpers ────────────────────────────────────────────────────────────────
  const sym = (c: string) => c === "USD" ? "$" : c === "EUR" ? "€" : "DT ";

  // ═══════════════════════════════════════════════════════════════════════════
  // STEP RENDERERS
  // ═══════════════════════════════════════════════════════════════════════════

  const renderStep0 = () => (
    <View style={S.stepContent}>
      <Text style={S.stepTitle}>Car Information</Text>
      <Text style={S.stepSub}>Enter the basic details of your vehicle</Text>

      {/* Make */}
      <View style={S.fieldWrap}>
        <Text style={S.label}>Brand / Make <Text style={S.req}>*</Text></Text>
        <TextInput
          style={[S.input, errors.make && S.inputErr]}
          value={make}
          onChangeText={(v) => { setMake(v); setErrors((e) => ({ ...e, make: "" })); }}
          placeholder="e.g. Toyota, BMW, Renault"
          placeholderTextColor="#9CA3AF"
          maxLength={40}
        />
        {errors.make ? <Text style={S.errTxt}>{errors.make}</Text> : null}
      </View>

      {/* Model */}
      <View style={S.fieldWrap}>
        <Text style={S.label}>Model <Text style={S.req}>*</Text></Text>
        <TextInput
          style={[S.input, errors.model && S.inputErr]}
          value={model}
          onChangeText={(v) => { setModel(v); setErrors((e) => ({ ...e, model: "" })); }}
          placeholder="e.g. Camry, 3 Series, Clio"
          placeholderTextColor="#9CA3AF"
          maxLength={40}
        />
        {errors.model ? <Text style={S.errTxt}>{errors.model}</Text> : null}
      </View>

      {/* Year */}
      <View style={S.fieldWrap}>
        <Text style={S.label}>Year <Text style={S.req}>*</Text></Text>
        <TextInput
          style={[S.input, errors.year && S.inputErr]}
          value={year}
          onChangeText={(v) => { setYear(v.replace(/[^0-9]/g, "")); setErrors((e) => ({ ...e, year: "" })); }}
          placeholder={`e.g. ${new Date().getFullYear()}`}
          placeholderTextColor="#9CA3AF"
          keyboardType="numeric"
          maxLength={4}
        />
        {errors.year ? <Text style={S.errTxt}>{errors.year}</Text> : null}
      </View>

      {/* Mileage (optional) */}
      <View style={S.fieldWrap}>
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
  );

  const renderStep1 = () => (
    <View style={S.stepContent}>
      <Text style={S.stepTitle}>Vehicle Details</Text>
      <Text style={S.stepSub}>Transmission, fuel type & capacity</Text>

      {/* Transmission */}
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
                size={rs(20)}
                color={transmission === tr.value ? "#fff" : "#6B7280"}
              />
              <Text style={[S.optionBtnTxt, transmission === tr.value && S.optionBtnTxtActive]}>
                {tr.label}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>

      {/* Fuel type */}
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
                size={rs(18)}
                color={fuelType === ft.value ? "#fff" : "#6B7280"}
              />
              <Text style={[S.gridBtnTxt, fuelType === ft.value && S.gridBtnTxtActive]}>
                {ft.label}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>

      {/* Seats */}
      <View style={S.fieldWrap}>
        <Text style={S.label}>Number of Seats</Text>
        <View style={S.counterRow}>
          <TouchableOpacity
            style={S.counterBtn}
            onPress={() => setSeats((v) => Math.max(1, v - 1))}
          >
            <MaterialCommunityIcons name="minus" size={rs(18)} color={BLUE} />
          </TouchableOpacity>
          <Text style={S.counterVal}>{seats}</Text>
          <TouchableOpacity
            style={S.counterBtn}
            onPress={() => setSeats((v) => Math.min(15, v + 1))}
          >
            <MaterialCommunityIcons name="plus" size={rs(18)} color={BLUE} />
          </TouchableOpacity>
        </View>
      </View>

      {/* Car features */}
      <View style={S.fieldWrap}>
        <Text style={S.label}>Features & Extras</Text>
        <View style={S.amenityGrid}>
          {CAR_FEATURES.map((f) => {
            const active = features.includes(f.id);
            return (
              <TouchableOpacity
                key={f.id}
                style={[S.amenityChip, active && S.amenityChipActive]}
                onPress={() => toggleFeature(f.id)}
                activeOpacity={0.8}
              >
                <MaterialCommunityIcons
                  name={f.icon as any}
                  size={rs(16)}
                  color={active ? "#fff" : "#6B7280"}
                />
                <Text style={[S.amenityTxt, active && S.amenityTxtActive]}>
                  {f.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </View>
    </View>
  );

  const renderStep2 = () => (
    <View style={S.stepContent}>
      <Text style={S.stepTitle}>Description</Text>
      <Text style={S.stepSub}>Tell renters about your car</Text>

      <View style={S.fieldWrap}>
        <Text style={S.label}>Description <Text style={S.req}>*</Text></Text>
        <TextInput
          style={[S.textarea, errors.description && S.inputErr]}
          value={description}
          onChangeText={(v) => { setDescription(v); setErrors((e) => ({ ...e, description: "" })); }}
          placeholder="Well maintained, clean interior, great for city and highway driving..."
          placeholderTextColor="#9CA3AF"
          multiline
          numberOfLines={6}
          textAlignVertical="top"
        />
        <View style={S.wordCountRow}>
          {errors.description
            ? <Text style={S.errTxt}>{errors.description}</Text>
            : <View />}
          <Text style={S.wordCount}>{wordCount(description)} words</Text>
        </View>
      </View>
    </View>
  );

  const renderStep3 = () => (
    <View style={S.stepContent}>
      <Text style={S.stepTitle}>Pricing</Text>
      <Text style={S.stepSub}>Set your rental price</Text>

      {/* Price input */}
      <View style={S.fieldWrap}>
        <Text style={S.label}>Price <Text style={S.req}>*</Text></Text>
        <View style={S.priceRow}>
          <Text style={S.currSymbol}>{sym(currency)}</Text>
          <TextInput
            style={[S.priceInput, errors.price && S.inputErr]}
            value={price}
            onChangeText={(v) => { setPrice(v.replace(/[^0-9.]/g, "")); setErrors((e) => ({ ...e, price: "" })); }}
            placeholder="0"
            placeholderTextColor="#9CA3AF"
            keyboardType="numeric"
          />
        </View>
        {errors.price ? <Text style={S.errTxt}>{errors.price}</Text> : null}
      </View>

      {/* Currency */}
      <View style={S.fieldWrap}>
        <Text style={S.label}>Currency</Text>
        <TouchableOpacity style={S.selectBtn} onPress={() => setCurrModal(true)} activeOpacity={0.8}>
          <Text style={S.selectBtnTxt}>
            {CURRENCIES.find((c) => c.code === currency)?.flag}{" "}
            {CURRENCIES.find((c) => c.code === currency)?.name}
          </Text>
          <MaterialCommunityIcons name="chevron-down" size={rs(18)} color="#6B7280" />
        </TouchableOpacity>
      </View>

      {/* Price type */}
      <View style={S.fieldWrap}>
        <Text style={S.label}>Price Per</Text>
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

      {/* Preview */}
      {price && +price > 0 && (
        <View style={S.pricePreview}>
          <MaterialCommunityIcons name="tag-outline" size={rs(16)} color={BLUE} />
          <Text style={S.pricePreviewTxt}>
            Renters will pay {sym(currency)}{price} / {priceType}
          </Text>
        </View>
      )}
    </View>
  );

  const renderStep4 = () => (
    <View style={S.stepContent}>
      <Text style={S.stepTitle}>Photos</Text>
      <Text style={S.stepSub}>Add up to 4 photos of your car</Text>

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
              <MaterialCommunityIcons name="close" size={rs(14)} color="#fff" />
            </TouchableOpacity>
            {idx === 0 && (
              <View style={S.photoCoverBadge}>
                <Text style={S.photoCoverTxt}>Cover</Text>
              </View>
            )}
          </View>
        ))}

        {images.length < 4 && (
          <TouchableOpacity style={S.photoAdd} onPress={pickImages} activeOpacity={0.8}>
            <MaterialCommunityIcons name="camera-plus-outline" size={rs(28)} color={BLUE} />
            <Text style={S.photoAddTxt}>Add Photo</Text>
          </TouchableOpacity>
        )}
      </View>

      <Text style={S.photoHint}>
        {images.length}/4 photos • First photo will be the cover image
      </Text>
    </View>
  );

  const renderStep5 = () => (
    <View style={S.stepContent}>
      <Text style={S.stepTitle}>Pickup Location</Text>
      <Text style={S.stepSub}>Where can renters pick up the car?</Text>

      <TouchableOpacity
        style={[S.locationBtn, errors.location && S.inputErr]}
        onPress={() => setShowPicker(true)}
        activeOpacity={0.8}
      >
        <MaterialCommunityIcons
          name="map-marker-outline"
          size={rs(20)}
          color={address ? BLUE : "#9CA3AF"}
        />
        <Text style={[S.locationBtnTxt, address && { color: "#111827" }]} numberOfLines={2}>
          {address || "Tap to set pickup location on map"}
        </Text>
        <MaterialCommunityIcons name="pencil-outline" size={rs(16)} color="#9CA3AF" />
      </TouchableOpacity>
      {errors.location ? <Text style={S.errTxt}>{errors.location}</Text> : null}

      {lat && lng ? (
        <View style={S.mapPreview}>
          {/* Static map preview using WebView */}
          {Platform.OS !== "web" ? (
            (() => {
              const { WebView } = require("react-native-webview");
              return (
                <WebView
                  source={{ html: staticMapHtml(lat, lng) }}
                  style={{ flex: 1, borderRadius: 16 }}
                  scrollEnabled={false}
                  pointerEvents="none"
                />
              );
            })()
          ) : (
            <View style={{ flex: 1, alignItems: "center", justifyContent: "center" }}>
              <MaterialCommunityIcons name="map-check" size={rs(40)} color={BLUE} />
              <Text style={{ color: BLUE, fontWeight: "600", marginTop: 8 }}>Location set</Text>
            </View>
          )}
        </View>
      ) : null}
    </View>
  );

  const STEP_RENDERERS = [renderStep0, renderStep1, renderStep2, renderStep3, renderStep4, renderStep5];

  // ═══════════════════════════════════════════════════════════════════════════
  // MAIN RENDER
  // ═══════════════════════════════════════════════════════════════════════════
  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: BG }}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      {/* ── Header ── */}
      <LinearGradient
        colors={[BLUE, BLUE_DARK]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={S.header}
      >
        <TouchableOpacity
          style={S.backBtn}
          onPress={() => (step === 0 ? router.back() : goPrev())}
          activeOpacity={0.8}
        >
          <MaterialCommunityIcons name="arrow-left" size={rs(22)} color="#fff" />
        </TouchableOpacity>

        <View style={S.headerCenter}>
          <Text style={S.headerTitle}>Add Car Listing</Text>
          <Text style={S.headerSub}>
            Step {step + 1} of {STEPS.length} · {STEPS[step].label}
          </Text>
        </View>

        {/* Car icon top right */}
        <View style={S.headerIcon}>
          <MaterialCommunityIcons name="car" size={rs(22)} color="rgba(255,255,255,0.7)" />
        </View>
      </LinearGradient>

      {/* ── Progress bar ── */}
      <View style={S.progressTrack}>
        <View style={[S.progressFill, { width: `${((step + 1) / STEPS.length) * 100}%` as any }]} />
      </View>

      {/* ── Step dots ── */}
      <View style={S.dotsRow}>
        {STEPS.map((s, i) => (
          <View
            key={s.key}
            style={[
              S.dot,
              i < step  && S.dotDone,
              i === step && S.dotActive,
            ]}
          >
            {i < step ? (
              <MaterialCommunityIcons name="check" size={rs(10)} color="#fff" />
            ) : (
              <MaterialCommunityIcons
                name={s.icon as any}
                size={rs(10)}
                color={i === step ? "#fff" : "#D1D5DB"}
              />
            )}
          </View>
        ))}
      </View>

      {/* ── Content ── */}
      <ScrollView
        contentContainerStyle={S.scroll}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        <Animated.View
          style={{
            transform: [{ translateY: slideAnim }],
          }}
        >
          {STEP_RENDERERS[step]()}
        </Animated.View>
      </ScrollView>

      {/* ── Footer button ── */}
      <View style={S.footer}>
        <Animated.View style={{ transform: [{ scale: btnScale }] }}>
          <TouchableOpacity
            style={S.submitBtn}
            onPressIn={btnIn}
            onPressOut={btnOut}
            onPress={step === STEPS.length - 1 ? handleSubmit : goNext}
            activeOpacity={1}
            disabled={loading}
          >
            {loading ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <LinearGradient
                colors={[BLUE, BLUE_DARK]}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 0 }}
                style={S.submitGrad}
              >
                <Text style={S.submitTxt}>
                  {step === STEPS.length - 1 ? "Publish Car Listing" : "Continue"}
                </Text>
                <MaterialCommunityIcons
                  name={step === STEPS.length - 1 ? "check-circle-outline" : "arrow-right"}
                  size={rs(20)}
                  color="#fff"
                />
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
                  <MaterialCommunityIcons name="check-circle" size={rs(20)} color={BLUE} />
                )}
              </TouchableOpacity>
            )}
          />
        </View>
      </Modal>

      {/* ── Location picker ── */}
      <LocationPicker
        visible={showPicker}
        onClose={() => setShowPicker(false)}
        onConfirm={(la: number, lo: number, addr: string) => {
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
  // ── Layout
  header: {
    paddingTop: hp(6),
    paddingBottom: hp(2.5),
    paddingHorizontal: wp(5),
    flexDirection: "row",
    alignItems: "center",
    gap: wp(3),
  },
  backBtn: {
    width: rs(40), height: rs(40),
    borderRadius: rs(12),
    backgroundColor: "rgba(255,255,255,0.2)",
    alignItems: "center", justifyContent: "center",
  },
  headerCenter: { flex: 1 },
  headerTitle: { fontSize: rs(18), fontWeight: "800", color: "#fff" },
  headerSub:   { fontSize: rs(12), color: "rgba(255,255,255,0.75)", marginTop: 2 },
  headerIcon: {
    width: rs(40), height: rs(40),
    borderRadius: rs(12),
    backgroundColor: "rgba(255,255,255,0.15)",
    alignItems: "center", justifyContent: "center",
  },

  progressTrack: {
    height: 3,
    backgroundColor: "#E5E7EB",
  },
  progressFill: {
    height: "100%",
    backgroundColor: BLUE,
  },

  dotsRow: {
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: wp(2.5),
    paddingVertical: hp(1.5),
    backgroundColor: "#fff",
    borderBottomWidth: 1,
    borderBottomColor: "#F1F5F9",
  },
  dot: {
    width: rs(24), height: rs(24),
    borderRadius: rs(12),
    backgroundColor: "#F3F4F6",
    alignItems: "center", justifyContent: "center",
  },
  dotActive: { backgroundColor: BLUE },
  dotDone:   { backgroundColor: "#10B981" },

  scroll: {
    paddingHorizontal: wp(5),
    paddingTop: hp(2.5),
    paddingBottom: hp(14),
  },

  footer: {
    position: "absolute",
    bottom: 0, left: 0, right: 0,
    backgroundColor: "#fff",
    paddingHorizontal: wp(5),
    paddingTop: hp(1.5),
    paddingBottom: hp(3.5),
    borderTopWidth: 1,
    borderTopColor: "#F1F5F9",
  },
  submitBtn: {
    borderRadius: 16,
    overflow: "hidden",
  },
  submitGrad: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: wp(2),
    paddingVertical: hp(1.8),
  },
  submitTxt: { fontSize: rs(15), fontWeight: "800", color: "#fff" },

  // ── Step content
  stepContent: { gap: hp(2.5) },
  stepTitle: { fontSize: rs(22), fontWeight: "800", color: "#111827" },
  stepSub:   { fontSize: rs(13.5), color: "#6B7280", fontWeight: "500", marginTop: -hp(1.5) },

  // ── Fields
  fieldWrap: { gap: hp(0.8) },
  label: { fontSize: rs(13), fontWeight: "700", color: "#374151" },
  req:      { color: "#EF4444" },
  optional: { fontSize: rs(11), fontWeight: "500", color: "#9CA3AF" },

  input: {
    borderWidth: 1.5,
    borderColor: "#E5E7EB",
    borderRadius: 14,
    paddingHorizontal: wp(4),
    paddingVertical: hp(1.5),
    fontSize: rs(14),
    color: "#111827",
    backgroundColor: "#fff",
  },
  inputErr: { borderColor: "#EF4444" },
  errTxt:   { fontSize: rs(11.5), color: "#EF4444", fontWeight: "500" },

  textarea: {
    borderWidth: 1.5,
    borderColor: "#E5E7EB",
    borderRadius: 14,
    paddingHorizontal: wp(4),
    paddingVertical: hp(1.5),
    fontSize: rs(14),
    color: "#111827",
    backgroundColor: "#fff",
    minHeight: hp(16),
  },
  wordCountRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  wordCount:    { fontSize: rs(11), color: "#9CA3AF", textAlign: "right" },

  // ── Option buttons (2-wide row)
  optionRow: { flexDirection: "row", gap: wp(3) },
  optionBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: wp(2),
    paddingVertical: hp(1.5),
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: "#E5E7EB",
    backgroundColor: "#fff",
  },
  optionBtnActive: { backgroundColor: BLUE, borderColor: BLUE },
  optionBtnTxt:    { fontSize: rs(13.5), fontWeight: "700", color: "#6B7280" },
  optionBtnTxtActive: { color: "#fff" },

  // ── Grid (2×2)
  gridRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: wp(3),
  },
  gridBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: wp(2),
    paddingHorizontal: wp(4),
    paddingVertical: hp(1.2),
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: "#E5E7EB",
    backgroundColor: "#fff",
  },
  gridBtnActive:    { backgroundColor: BLUE, borderColor: BLUE },
  gridBtnTxt:       { fontSize: rs(13), fontWeight: "600", color: "#6B7280" },
  gridBtnTxtActive: { color: "#fff" },

  // ── Counter
  counterRow: { flexDirection: "row", alignItems: "center", gap: wp(5) },
  counterBtn: {
    width: rs(40), height: rs(40),
    borderRadius: rs(12),
    backgroundColor: "#EFF6FF",
    alignItems: "center", justifyContent: "center",
  },
  counterVal: { fontSize: rs(20), fontWeight: "800", color: "#111827", minWidth: 30, textAlign: "center" },

  // ── Amenity chips
  amenityGrid: { flexDirection: "row", flexWrap: "wrap", gap: wp(2.5) },
  amenityChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: wp(1.5),
    paddingHorizontal: wp(3.5),
    paddingVertical: hp(0.9),
    borderRadius: 50,
    borderWidth: 1.5,
    borderColor: "#E5E7EB",
    backgroundColor: "#fff",
  },
  amenityChipActive:    { backgroundColor: BLUE, borderColor: BLUE },
  amenityTxt:           { fontSize: rs(12.5), fontWeight: "600", color: "#6B7280" },
  amenityTxtActive:     { color: "#fff" },

  // ── Pricing
  priceRow: {
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1.5,
    borderColor: "#E5E7EB",
    borderRadius: 14,
    backgroundColor: "#fff",
    overflow: "hidden",
  },
  currSymbol: {
    paddingHorizontal: wp(4),
    fontSize: rs(16),
    fontWeight: "800",
    color: BLUE,
  },
  priceInput: {
    flex: 1,
    paddingVertical: hp(1.5),
    fontSize: rs(20),
    fontWeight: "800",
    color: "#111827",
  },

  selectBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderWidth: 1.5,
    borderColor: "#E5E7EB",
    borderRadius: 14,
    paddingHorizontal: wp(4),
    paddingVertical: hp(1.5),
    backgroundColor: "#fff",
  },
  selectBtnTxt: { fontSize: rs(14), color: "#111827", fontWeight: "500" },

  priceTypeBtn: {
    flex: 1,
    alignItems: "center",
    paddingVertical: hp(1.2),
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: "#E5E7EB",
    backgroundColor: "#fff",
  },
  priceTypeBtnActive: { backgroundColor: BLUE, borderColor: BLUE },
  priceTypeTxt:       { fontSize: rs(13), fontWeight: "700", color: "#6B7280" },
  priceTypeTxtActive: { color: "#fff" },

  pricePreview: {
    flexDirection: "row",
    alignItems: "center",
    gap: wp(2),
    backgroundColor: "#EFF6FF",
    borderRadius: 12,
    paddingHorizontal: wp(4),
    paddingVertical: hp(1.2),
  },
  pricePreviewTxt: { fontSize: rs(13), color: BLUE, fontWeight: "600" },

  // ── Photos
  photoGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: wp(3),
  },
  photoSlot: {
    width: (W - wp(10) - wp(3)) / 2,
    height: (W - wp(10) - wp(3)) / 2 * 0.7,
    borderRadius: 16,
    overflow: "hidden",
  },
  photoImg: { width: "100%", height: "100%" },
  photoOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(0,0,0,0.5)",
    alignItems: "center", justifyContent: "center",
  },
  photoRemove: {
    position: "absolute", top: 6, right: 6,
    width: rs(22), height: rs(22),
    borderRadius: rs(11),
    backgroundColor: "rgba(0,0,0,0.55)",
    alignItems: "center", justifyContent: "center",
  },
  photoCoverBadge: {
    position: "absolute", bottom: 6, left: 6,
    backgroundColor: "rgba(0,0,0,0.5)",
    paddingHorizontal: 6, paddingVertical: 2,
    borderRadius: 50,
  },
  photoCoverTxt: { fontSize: rs(9), fontWeight: "700", color: "#fff" },
  photoAdd: {
    width: (W - wp(10) - wp(3)) / 2,
    height: (W - wp(10) - wp(3)) / 2 * 0.7,
    borderRadius: 16,
    borderWidth: 2,
    borderColor: BLUE,
    borderStyle: "dashed",
    alignItems: "center", justifyContent: "center",
    gap: 6,
    backgroundColor: "#EFF6FF",
  },
  photoAddTxt:  { fontSize: rs(12), fontWeight: "700", color: BLUE },
  photoHint:    { fontSize: rs(12), color: "#9CA3AF", textAlign: "center", marginTop: hp(0.5) },

  // ── Location
  locationBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: wp(3),
    borderWidth: 1.5,
    borderColor: "#E5E7EB",
    borderRadius: 14,
    paddingHorizontal: wp(4),
    paddingVertical: hp(1.8),
    backgroundColor: "#fff",
  },
  locationBtnTxt: { flex: 1, fontSize: rs(14), color: "#9CA3AF", fontWeight: "500" },

  mapPreview: {
    height: hp(22),
    borderRadius: 16,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: "#E5E7EB",
    marginTop: hp(0.5),
  },

  // ── Currency modal
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.4)",
  },
  modal: {
    position: "absolute",
    bottom: 0, left: 0, right: 0,
    backgroundColor: "#fff",
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingTop: hp(1),
    paddingBottom: hp(4),
    maxHeight: hp(60),
  },
  modalHandle: {
    width: 40, height: 4,
    borderRadius: 2,
    backgroundColor: "#E5E7EB",
    alignSelf: "center",
    marginBottom: hp(2),
  },
  modalTitle: {
    fontSize: rs(17),
    fontWeight: "800",
    color: "#111827",
    marginBottom: hp(1.5),
    paddingHorizontal: wp(5),
  },
  modalItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: wp(3),
    paddingVertical: hp(1.8),
    paddingHorizontal: wp(5),
    borderBottomWidth: 1,
    borderBottomColor: "#F9FAFB",
  },
  modalItemActive: { backgroundColor: "#EFF6FF" },
  modalFlag:       { fontSize: rs(24) },
  modalItemCode:   { fontSize: rs(14), fontWeight: "700", color: "#111827" },
  modalItemName:   { fontSize: rs(12), color: "#6B7280" },

  // ── Toast
  toast: {
    position: "absolute",
    bottom: hp(14),
    alignSelf: "center",
    flexDirection: "row",
    alignItems: "center",
    gap: wp(2),
    backgroundColor: "#10B981",
    paddingHorizontal: wp(5),
    paddingVertical: hp(1.2),
    borderRadius: 50,
  },
  toastTxt: { fontSize: rs(13.5), fontWeight: "700", color: "#fff" },
});
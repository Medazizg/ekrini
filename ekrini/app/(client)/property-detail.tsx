import { useEffect, useState, useRef, useMemo } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Image,
  TouchableOpacity,
  ActivityIndicator,
  Dimensions,
  FlatList,
  Alert,
  Animated,
  Linking,
} from "react-native";
import WebView from "react-native-webview";
import { LinearGradient } from "expo-linear-gradient";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useRouter, useLocalSearchParams } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { supabase } from "@/src/services/supabase";
import { useAuth } from "@/src/features/auth/AuthContext";
import { useLanguage } from "@/src/features/auth/LanguageContext";
import { useAvailability, expandRangesToDates } from "@/src/hooks/useAvailability";
import AvailabilityCalendar from "@/src/components/AvailabilityCalendar";

// ── Responsive ────────────────────────────────────────────────────────────────
const { width: W } = Dimensions.get("window");
const rs = (n: number) => Math.round(n * Math.min(W / 375, 1.4));
const hp = (p: number) => (Dimensions.get("window").height * p) / 100;

const HERO_H      = hp(52);
const CARD_R      = rs(32);
const AMEN_CARD_W = Math.floor((W - rs(40) - rs(12)) / 2);

// ── Brand ─────────────────────────────────────────────────────────────────────
const G1   = "#2563EB";   // gradient start
const G2   = "#7C3AED";   // gradient end
const BG   = "#F5F7FB";
const T1   = "#0F172A";   // primary text
const T2   = "#64748B";   // secondary text

// ── Amenity data ──────────────────────────────────────────────────────────────
const ICONS: Record<string, string> = {
  wifi: "wifi", parking: "parking", ac: "air-conditioner",
  kitchen: "silverware-fork-knife", tv: "television", pool: "pool",
};
const LABELS: Record<string, string> = {
  wifi: "WiFi", parking: "Parking", ac: "A/C",
  kitchen: "Kitchen", tv: "TV", pool: "Pool",
};
const COLORS: Record<string, [string, string]> = {
  wifi:    ["#2563EB", "#7C3AED"],
  parking: ["#10B981", "#059669"],
  ac:      ["#38BDF8", "#0EA5E9"],
  kitchen: ["#F59E0B", "#EF4444"],
  tv:      ["#8B5CF6", "#EC4899"],
  pool:    ["#06B6D4", "#3B82F6"],
};

// ── Types ─────────────────────────────────────────────────────────────────────
type Property = {
  id: string;
  title: string;
  description: string | null;
  price: number;
  currency: string;
  price_type: string;
  property_type: string | null;
  images: string[] | null;
  address: string | null;
  amenities: string[] | null;
  guests: number | null;
  bedrooms: number | null;
  bathrooms: number | null;
  latitude: number | null;
  longitude: number | null;
  user_id: string;
  host_name: string;
  host_email: string;
  host_phone: string;
};

// ── Static map HTML (non-interactive Leaflet preview) ─────────────────────────
function staticMapHtml(lat: number, lng: number): string {
  return `<!DOCTYPE html><html><head>
  <meta charset="utf-8"/>
  <meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1"/>
  <link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css"/>
  <script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
  <style>
    *{margin:0;padding:0;box-sizing:border-box}
    html,body,#map{width:100%;height:100%}
    .pin{width:22px;height:22px;border-radius:50% 50% 50% 0;
      background:linear-gradient(135deg,#2563EB,#7C3AED);
      transform:rotate(-45deg);
      box-shadow:0 3px 10px rgba(124,58,237,.55)}
  </style>
</head><body><div id="map"></div>
<script>
  var map=L.map('map',{zoomControl:false,attributionControl:false,
    dragging:false,touchZoom:false,scrollWheelZoom:false,
    doubleClickZoom:false,boxZoom:false,keyboard:false})
    .setView([${lat},${lng}],15);
  L.tileLayer('https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png',{maxZoom:19}).addTo(map);
  var icon=L.divIcon({html:'<div class="pin"></div>',iconSize:[22,22],iconAnchor:[11,22],className:''});
  L.marker([${lat},${lng}],{icon:icon}).addTo(map);
</script></body></html>`;
}

// ── Avatar gradient ───────────────────────────────────────────────────────────
const AV_GRADS: [string, string][] = [
  [G1, G2], ["#F59E0B", "#EF4444"],
  ["#10B981", "#059669"], ["#8B5CF6", "#EC4899"],
  ["#F97316", "#FBBF24"],
];
const avatarGrad = (name: string): [string, string] =>
  AV_GRADS[name.split("").reduce((a, c) => a + c.charCodeAt(0), 0) % AV_GRADS.length];

const sym = (c: string) => c === "USD" ? "$" : c === "EUR" ? "€" : "TND ";

// ── Section label ─────────────────────────────────────────────────────────────
function SLabel({ text, rtl }: { text: string; rtl: boolean }) {
  return (
    <View style={[SL.row, rtl && { flexDirection: "row-reverse" }]}>
      <LinearGradient colors={[G1, G2]} start={{ x: 0, y: 0 }} end={{ x: 0, y: 1 }} style={SL.bar} />
      <Text style={SL.txt}>{text}</Text>
    </View>
  );
}
const SL = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: rs(10), marginBottom: rs(16) },
  bar: { width: rs(4), height: rs(22), borderRadius: rs(2) },
  txt: { fontSize: rs(15), fontWeight: "800", color: T1, letterSpacing: -0.2 },
});

// ── Chip ──────────────────────────────────────────────────────────────────────
function Chip({ icon, label, rtl }: { icon: string; label: string; rtl: boolean }) {
  return (
    <View style={[CHP.wrap, rtl && { flexDirection: "row-reverse" }]}>
      <LinearGradient colors={[G1, G2]} style={CHP.iconBox}>
        <MaterialCommunityIcons name={icon as any} size={rs(14)} color="#fff" />
      </LinearGradient>
      <Text style={CHP.txt}>{label}</Text>
    </View>
  );
}
const CHP = StyleSheet.create({
  wrap: {
    flexDirection: "row", alignItems: "center", gap: rs(8),
    backgroundColor: "#fff", borderRadius: rs(50),
    paddingRight: rs(14), paddingVertical: rs(5),
    shadowColor: "#000", shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.07, shadowRadius: 6, elevation: 2,
  },
  iconBox: { width: rs(28), height: rs(28), borderRadius: rs(14), alignItems: "center", justifyContent: "center" },
  txt: { fontSize: rs(12.5), fontWeight: "700", color: T1 },
});

// ── Screen ────────────────────────────────────────────────────────────────────
export default function PropertyDetailScreen() {
  const { id, data } = useLocalSearchParams<{ id: string; data?: string }>();
  const router       = useRouter();
  const insets       = useSafeAreaInsets();
  const { user }     = useAuth();
  const { t, isRTL } = useLanguage();

  // Parse pre-fetched data passed from home screen for instant render
  const parsedInitial = useMemo<Property | null>(() => {
    if (!data) return null;
    try {
      const p = JSON.parse(data as string);
      return {
        id:            p.id,
        title:         p.title,
        description:   p.description   ?? null,
        price:         p.price,
        currency:      p.currency,
        price_type:    p.price_type,
        property_type: p.property_type ?? null,
        images:        p.images        ?? null,
        address:       p.address       ?? null,
        amenities:     p.amenities     ?? null,
        guests:        p.guests        ?? null,
        bedrooms:      p.bedrooms      ?? null,
        bathrooms:     p.bathrooms     ?? null,
        latitude:      p.latitude      ?? null,
        longitude:     p.longitude     ?? null,
        user_id:       p.host_id,
        host_name:     p.host_name     || "Host",
        host_email:    p.host_email    || "",
        host_phone:    p.host_phone    || "",
      };
    } catch { return null; }
  }, [data]);

  const [prop,     setProp]     = useState<Property | null>(parsedInitial);
  const [loading,  setLoading]  = useState(parsedInitial === null);
  const [imgIndex, setImgIndex] = useState(0);

  // ── Availability / date selection ──────────────────────────────────────────
  const [checkIn,  setCheckIn]  = useState<string | null>(null);
  const [checkOut, setCheckOut] = useState<string | null>(null);
  const { ranges: availRanges, loading: availLoading } = useAvailability(prop?.id ?? null);
  const availDates = useMemo(() => expandRangesToDates(availRanges), [availRanges]);

  const listRef  = useRef<FlatList>(null);
  const btnScale = useRef(new Animated.Value(1)).current;

  // ── Fetch (background refresh if initial data exists, full fetch otherwise) ─
  useEffect(() => {
    if (!id) return;
    (async () => {
      try {
        const { data: p } = await supabase
          .from("properties")
          .select("id,title,description,price,currency,price_type,property_type,images,address,amenities,guests,bedrooms,bathrooms,latitude,longitude,user_id")
          .eq("id", id)
          .single();

        if (!p) { setLoading(false); return; }

        const { data: profile } = await supabase
          .from("profiles")
          .select("full_name,email,phone")
          .eq("id", p.user_id)
          .single();

        setProp({
          ...p,
          host_name:  profile?.full_name || "Host",
          host_email: profile?.email     || "",
          host_phone: profile?.phone     || "",
        });
      } catch { /* silent */ }
      finally { setLoading(false); }
    })();
  }, [id]);


  // ── Date selection helper ─────────────────────────────────────────────────
  const handleSelectDate = (iso: string) => {
    if (!checkIn || (checkIn && checkOut)) {
      // Start fresh selection
      setCheckIn(iso);
      setCheckOut(null);
    } else {
      // Second tap: set check-out (must be after check-in)
      if (iso > checkIn) {
        setCheckOut(iso);
      } else {
        // Tapped before check-in: reset to new start
        setCheckIn(iso);
        setCheckOut(null);
      }
    }
  };

  const nightsCount = checkIn && checkOut
    ? Math.round((new Date(checkOut).getTime() - new Date(checkIn).getTime()) / 86_400_000)
    : 0;

  function fmtShort(iso: string) {
    return new Date(iso).toLocaleDateString(undefined, { month: "short", day: "numeric" });
  }

  // ── Contact host ───────────────────────────────────────────────────────────
  const handleContact = async () => {
    if (!prop || !user) return;
    // Build pre-filled message if dates selected
    const initialMessage = checkIn && checkOut
      ? `Hi! I'd like to book "${prop.title}" from ${fmtShort(checkIn)} to ${fmtShort(checkOut)} (${nightsCount} ${nightsCount === 1 ? "night" : "nights"}). Is it available?`
      : "";
    try {
      // Look for ANY existing conversation between this client and host (not per-property)
      const { data: existing } = await supabase
        .from("conversations")
        .select("id")
        .eq("host_id", prop.user_id)
        .eq("client_id", user.id)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();

      if (existing?.id) {
        router.push({ pathname: "/(client)/messages", params: { conversationId: existing.id, initialMessage } } as any);
        return;
      }
      const { data: nc } = await supabase
        .from("conversations")
        .insert({ host_id: prop.user_id, client_id: user.id, property_id: prop.id })
        .select("id").single();
      if (nc?.id) {
        router.push({ pathname: "/(client)/messages", params: { conversationId: nc.id, initialMessage } } as any);
      }
    } catch { Alert.alert(t("unexpected_error") || "Error"); }
  };

  const ptLabel = (pt: string) =>
    pt === "month" ? (t("per_month_unit") || "month") :
    pt === "week"  ? (t("per_week_unit")  || "week")  : (t("per_night_unit") || "night");

  const openInMaps = () => {
    if (!prop?.latitude || !prop?.longitude) return;
    Linking.openURL(
      `https://www.google.com/maps/search/?api=1&query=${prop.latitude},${prop.longitude}`
    );
  };

  const btnIn  = () => Animated.spring(btnScale, { toValue: 0.96, useNativeDriver: true, speed: 300, bounciness: 0 }).start();
  const btnOut = () => Animated.spring(btnScale, { toValue: 1,    useNativeDriver: true, speed: 300, bounciness: 5 }).start();

  // ── Loading state ──────────────────────────────────────────────────────────
  if (loading) return (
    <View style={S.center}>
      <LinearGradient colors={[G1, G2]} style={S.loadingCircle}>
        <ActivityIndicator size="large" color="#fff" />
      </LinearGradient>
    </View>
  );

  if (!prop) return (
    <View style={S.center}>
      <MaterialCommunityIcons name="home-off-outline" size={rs(56)} color="#CBD5E1" />
      <Text style={{ fontSize: rs(14), color: T2, marginTop: rs(12) }}>{t("no_properties_yet")}</Text>
      <TouchableOpacity style={S.backFallback} onPress={() => router.back()}>
        <Text style={{ color: G1, fontWeight: "700", fontSize: rs(14) }}>{t("back_home") || "Go back"}</Text>
      </TouchableOpacity>
    </View>
  );

  const images   = prop.images?.filter(Boolean) ?? [];
  const initials = prop.host_name.split(" ").map(w => w[0]?.toUpperCase()).slice(0, 2).join("");
  const [av1, av2] = avatarGrad(prop.host_name);

  return (
    <View style={S.screen}>
      <ScrollView showsVerticalScrollIndicator={false} bounces={false}>

        {/* ══════════════════════ HERO ══════════════════════════ */}
        <View style={S.hero}>

          {/* Images */}
          {images.length > 0 ? (
            <FlatList
              ref={listRef}
              data={images}
              horizontal pagingEnabled
              showsHorizontalScrollIndicator={false}
              keyExtractor={(_, i) => String(i)}
              style={{ height: HERO_H }}
              onMomentumScrollEnd={(e) =>
                setImgIndex(Math.round(e.nativeEvent.contentOffset.x / W))
              }
              renderItem={({ item }) => (
                <Image source={{ uri: item }} style={S.heroImg} resizeMode="cover" />
              )}
            />
          ) : (
            <LinearGradient colors={[G1 + "BB", G2 + "BB"]} style={S.heroPlaceholder}>
              <MaterialCommunityIcons name="home-variant-outline" size={rs(72)} color="rgba(255,255,255,0.4)" />
            </LinearGradient>
          )}

          {/* Gradient overlay – black at bottom */}
          <LinearGradient
            colors={["transparent", "rgba(4,4,20,0.78)"]}
            style={S.heroGrad}
          />

          {/* Back button – glassmorphism */}
          <TouchableOpacity
            style={[S.heroBack, { top: insets.top + rs(12) }]}
            onPress={() => router.back()}
            activeOpacity={0.85}
          >
            <MaterialCommunityIcons
              name={isRTL ? "arrow-right" : "arrow-left"}
              size={rs(20)} color="#fff"
            />
          </TouchableOpacity>

          {/* Image counter – glassmorphism pill */}
          {images.length > 1 && (
            <View style={[S.heroCounter, { top: insets.top + rs(12) }]}>
              <MaterialCommunityIcons name="image-multiple-outline" size={rs(12)} color="rgba(255,255,255,0.8)" />
              <Text style={S.heroCounterTxt}>{imgIndex + 1} / {images.length}</Text>
            </View>
          )}

          {/* Title + address + dots inside gradient */}
          <View style={[S.heroContent, isRTL && { alignItems: "flex-end" }]}>
            {prop.property_type ? (
              <View style={S.heroTypePill}>
                <Text style={S.heroTypeTxt}>{prop.property_type}</Text>
              </View>
            ) : null}

            <Text
              style={[S.heroTitle, isRTL && { textAlign: "right" }]}
              numberOfLines={2}
            >
              {prop.title}
            </Text>

            {prop.address ? (
              <View style={[S.heroAddrRow, isRTL && { flexDirection: "row-reverse" }]}>
                <MaterialCommunityIcons name="map-marker" size={rs(13)} color="rgba(255,255,255,0.72)" />
                <Text style={S.heroAddr} numberOfLines={1}>{prop.address}</Text>
              </View>
            ) : null}

            {images.length > 1 && (
              <View style={S.dots}>
                {images.map((_, i) => (
                  <View key={i} style={[S.dot, i === imgIndex && S.dotOn]} />
                ))}
              </View>
            )}
          </View>
        </View>

        {/* ══════════════════════ BODY CARD ═════════════════════ */}
        <View style={S.body}>

          {/* ── Price card (gradient) ── */}
          <LinearGradient
            colors={[G1, G2]}
            start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }}
            style={S.priceCard}
          >
            <View>
              <Text style={S.priceMain}>
                {sym(prop.currency)}{prop.price.toLocaleString()}
              </Text>
              <Text style={S.priceSub}>/ {ptLabel(prop.price_type)}</Text>
            </View>
            <View style={S.priceDecoCircle}>
              <MaterialCommunityIcons name="tag-outline" size={rs(40)} color="rgba(255,255,255,0.18)" />
            </View>
          </LinearGradient>

          {/* ── Capacity chips ── */}
          {(prop.guests || prop.bedrooms || prop.bathrooms) ? (
            <View style={[S.chips, isRTL && { flexDirection: "row-reverse" }]}>
              {prop.guests    ? <Chip rtl={isRTL} icon="account-group-outline" label={`${prop.guests} ${t("guests_field")    || "Guests"}`}   /> : null}
              {prop.bedrooms  ? <Chip rtl={isRTL} icon="bed-outline"           label={`${prop.bedrooms} ${t("bedrooms_field")  || "Beds"}`}     /> : null}
              {prop.bathrooms ? <Chip rtl={isRTL} icon="shower"                label={`${prop.bathrooms} ${t("bathrooms_field") || "Baths"}`}   /> : null}
            </View>
          ) : null}

          {/* ── Gradient accent divider ── */}
          <LinearGradient colors={[G1, G2]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={S.gradLine} />

          {/* ── Description ── */}
          {prop.description ? (
            <View style={S.section}>
              <SLabel text={t("description_section") || "Description"} rtl={isRTL} />
              <Text style={[S.descTxt, isRTL && { textAlign: "right" }]}>
                {prop.description}
              </Text>
              <LinearGradient colors={[G1, G2]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={S.gradLine} />
            </View>
          ) : null}

          {/* ── Amenities ── */}
          {prop.amenities?.length ? (
            <View style={S.section}>
              <SLabel text={t("amenities_section") || "Amenities"} rtl={isRTL} />
              <View style={S.amenGrid}>
                {prop.amenities.map(a => {
                  const [c1, c2] = COLORS[a] ?? [G1, G2];
                  return (
                    <View key={a} style={S.amenCard}>
                      <LinearGradient colors={[c1, c2]} style={S.amenIconBox}>
                        <MaterialCommunityIcons
                          name={(ICONS[a] ?? "check-circle-outline") as any}
                          size={rs(22)} color="#fff"
                        />
                      </LinearGradient>
                      <Text style={S.amenTxt}>{LABELS[a] ?? a}</Text>
                    </View>
                  );
                })}
              </View>
              <LinearGradient colors={[G1, G2]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={S.gradLine} />
            </View>
          ) : null}

          {/* ── Availability / Date Selection ── */}
          <View style={S.section}>
            <SLabel text={t("availability") || "Availability"} rtl={isRTL} />

            {availLoading ? (
              <ActivityIndicator color={G1} style={{ marginVertical: hp(2) }} />
            ) : availDates.size === 0 ? (
              <View style={S.noAvailWrap}>
                <MaterialCommunityIcons name="calendar-blank-outline" size={rs(32)} color="#C4C4D4" />
                <Text style={S.noAvailTxt}>{t("no_availability") || "No availability set yet — contact host for details"}</Text>
              </View>
            ) : (
              <>
                <AvailabilityCalendar
                  mode="view"
                  availableDates={availDates}
                  selectedStart={checkIn}
                  selectedEnd={checkOut}
                  onSelectDate={handleSelectDate}
                />

                {/* Selected range pill */}
                {checkIn && !checkOut && (
                  <View style={S.dateSelRow}>
                    <MaterialCommunityIcons name="calendar-arrow-right" size={rs(16)} color={G1} />
                    <Text style={S.dateSelTxt}>{t("check_in")}: <Text style={S.dateSelVal}>{fmtShort(checkIn)}</Text></Text>
                    <Text style={[S.dateSelTxt, { color: "#9CA3AF" }]}>— {t("select_checkin") || "select check-out"}</Text>
                    <TouchableOpacity onPress={() => { setCheckIn(null); setCheckOut(null); }} activeOpacity={0.7}>
                      <MaterialCommunityIcons name="close-circle" size={rs(16)} color="#9CA3AF" />
                    </TouchableOpacity>
                  </View>
                )}

                {checkIn && checkOut && (
                  <View style={S.dateRangeCard}>
                    <View style={S.dateRangeRow}>
                      <View style={S.dateBlock}>
                        <Text style={S.dateBlockLabel}>{t("check_in")}</Text>
                        <Text style={S.dateBlockVal}>{fmtShort(checkIn)}</Text>
                      </View>
                      <MaterialCommunityIcons name="arrow-right" size={rs(18)} color="#9CA3AF" />
                      <View style={S.dateBlock}>
                        <Text style={S.dateBlockLabel}>{t("check_out")}</Text>
                        <Text style={S.dateBlockVal}>{fmtShort(checkOut)}</Text>
                      </View>
                      <View style={S.nightsBadge}>
                        <Text style={S.nightsTxt}>{nightsCount}</Text>
                        <Text style={S.nightsLabel}>{t("nights") || "nights"}</Text>
                      </View>
                    </View>
                    <TouchableOpacity
                      style={S.clearDatesBtn}
                      onPress={() => { setCheckIn(null); setCheckOut(null); }}
                      activeOpacity={0.7}
                    >
                      <Text style={S.clearDatesTxt}>{t("clear_dates") || "Clear"}</Text>
                    </TouchableOpacity>
                  </View>
                )}
              </>
            )}
          </View>

          {/* ── Location map ── */}
          {prop.latitude && prop.longitude ? (
            <View style={S.section}>
              <SLabel text={t("location_section") || "Location"} rtl={isRTL} />
              <View style={S.mapCard}>
                <WebView
                  source={{ html: staticMapHtml(prop.latitude, prop.longitude) }}
                  style={S.mapWebView}
                  scrollEnabled={false}
                  javaScriptEnabled
                  pointerEvents="none"
                />
              </View>
              <TouchableOpacity
                style={[S.openMapsBtn, isRTL && { flexDirection: "row-reverse" }]}
                onPress={openInMaps}
                activeOpacity={0.8}
              >
                <LinearGradient
                  colors={[G1, G2]}
                  start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }}
                  style={S.openMapsBtnInner}
                >
                  <MaterialCommunityIcons name="google-maps" size={rs(18)} color="#fff" />
                  <Text style={S.openMapsTxt}>{t("open_in_maps") || "Open in Maps"}</Text>
                </LinearGradient>
              </TouchableOpacity>
              <LinearGradient colors={[G1, G2]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={S.gradLine} />
            </View>
          ) : null}

          {/* ── Host card ── */}
          <View style={S.section}>
            <SLabel text={t("host_label")} rtl={isRTL} />

            <View style={[S.hostCard, isRTL && { flexDirection: "row-reverse" }]}>
              {/* Avatar with gradient ring */}
              <LinearGradient colors={[G1, G2]} style={S.avatarRing}>
                <LinearGradient colors={[av1, av2]} style={S.avatarInner}>
                  <Text style={S.avatarTxt}>{initials}</Text>
                </LinearGradient>
              </LinearGradient>

              {/* Info */}
              <View style={[S.hostInfo, isRTL && { alignItems: "flex-end" }]}>
                <Text style={S.hostName}>{prop.host_name}</Text>

                {prop.host_email ? (
                  <View style={[S.hostRow, isRTL && { flexDirection: "row-reverse" }]}>
                    <MaterialCommunityIcons name="email-outline" size={rs(13)} color="#94A3B8" />
                    <Text style={S.hostMeta} numberOfLines={1}>{prop.host_email}</Text>
                  </View>
                ) : null}

                {prop.host_phone ? (
                  <View style={[S.hostRow, isRTL && { flexDirection: "row-reverse" }]}>
                    <MaterialCommunityIcons name="phone-outline" size={rs(13)} color="#94A3B8" />
                    <Text style={S.hostMeta}>{prop.host_phone}</Text>
                  </View>
                ) : null}
              </View>
            </View>
          </View>

          {/* CTA spacer */}
          <View style={{ height: hp(11) }} />
        </View>
      </ScrollView>

      {/* ══════════════════════ CTA BAR ═══════════════════════ */}
      <View style={[S.ctaBar, { paddingBottom: insets.bottom + rs(16) }]}>
        <Animated.View style={{ transform: [{ scale: btnScale }] }}>
          <TouchableOpacity
            onPress={handleContact}
            onPressIn={btnIn}
            onPressOut={btnOut}
            activeOpacity={1}
          >
            <LinearGradient
              colors={[G1, G2]}
              start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }}
              style={S.ctaBtn}
            >
              <MaterialCommunityIcons name="message-text-outline" size={rs(20)} color="#fff" />
              <Text style={S.ctaTxt}>
                {checkIn && checkOut ? (t("contact_host_dates") || "Contact Host about these dates") : t("contact_host")}
              </Text>
            </LinearGradient>
          </TouchableOpacity>
        </Animated.View>
      </View>
    </View>
  );
}

// ── Styles ────────────────────────────────────────────────────────────────────
const S = StyleSheet.create({

  screen: { flex: 1, backgroundColor: BG },
  center: { flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: BG, gap: rs(12) },
  loadingCircle: {
    width: rs(72), height: rs(72), borderRadius: rs(24),
    alignItems: "center", justifyContent: "center",
  },
  backFallback: {
    marginTop: rs(8), paddingHorizontal: rs(24), paddingVertical: rs(10),
    backgroundColor: "#EFF6FF", borderRadius: rs(14),
  },

  // ── Hero ──────────────────────────────────────────────────────────────────
  hero:            { position: "relative", height: HERO_H, backgroundColor: "#0F172A" },
  heroImg:         { width: W, height: HERO_H },
  heroPlaceholder: { width: W, height: HERO_H, alignItems: "center", justifyContent: "center" },

  heroGrad: {
    position: "absolute", bottom: 0, left: 0, right: 0,
    height: HERO_H * 0.68,
  },

  // Glassmorphism back button
  heroBack: {
    position: "absolute", left: rs(16), zIndex: 10,
    width: rs(40), height: rs(40), borderRadius: rs(20),
    backgroundColor: "rgba(255,255,255,0.15)",
    borderWidth: 1, borderColor: "rgba(255,255,255,0.28)",
    alignItems: "center", justifyContent: "center",
  },

  // Glassmorphism counter pill
  heroCounter: {
    position: "absolute", right: rs(16), zIndex: 10,
    flexDirection: "row", alignItems: "center", gap: rs(4),
    paddingHorizontal: rs(12), paddingVertical: rs(6), borderRadius: rs(20),
    backgroundColor: "rgba(255,255,255,0.15)",
    borderWidth: 1, borderColor: "rgba(255,255,255,0.28)",
  },
  heroCounterTxt: { fontSize: rs(12), fontWeight: "700", color: "#fff" },

  // Text content inside hero
  heroContent: {
    position: "absolute", bottom: 0, left: 0, right: 0,
    padding: rs(20), paddingBottom: CARD_R + rs(4),
    gap: rs(5),
  },
  heroTypePill: {
    alignSelf: "flex-start",
    backgroundColor: "rgba(255,255,255,0.2)",
    borderWidth: 1, borderColor: "rgba(255,255,255,0.32)",
    paddingHorizontal: rs(12), paddingVertical: rs(4),
    borderRadius: rs(20), marginBottom: rs(2),
  },
  heroTypeTxt: { fontSize: rs(11), color: "#fff", fontWeight: "700", textTransform: "capitalize" },
  heroTitle:   { fontSize: rs(22), fontWeight: "800", color: "#fff", lineHeight: rs(30) },
  heroAddrRow: { flexDirection: "row", alignItems: "center", gap: rs(4) },
  heroAddr:    { fontSize: rs(12.5), color: "rgba(255,255,255,0.75)", flex: 1 },

  dots: { flexDirection: "row", gap: rs(5), marginTop: rs(6) },
  dot:  { width: rs(5), height: rs(5), borderRadius: rs(3), backgroundColor: "rgba(255,255,255,0.35)" },
  dotOn:{ width: rs(18), borderRadius: rs(3), backgroundColor: "#fff" },

  // ── Body card ─────────────────────────────────────────────────────────────
  body: {
    backgroundColor: BG,
    borderTopLeftRadius: CARD_R,
    borderTopRightRadius: CARD_R,
    marginTop: -CARD_R,
    paddingTop: rs(24),
    paddingHorizontal: rs(20),
    minHeight: hp(55),
  },

  // ── Price card ────────────────────────────────────────────────────────────
  priceCard: {
    flexDirection: "row", alignItems: "center", justifyContent: "space-between",
    borderRadius: rs(22), padding: rs(22), marginBottom: rs(20),
    shadowColor: G2,
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.38,
    shadowRadius: 18,
    elevation: 12,
  },
  priceMain:       { fontSize: rs(32), fontWeight: "800", color: "#fff" },
  priceSub:        { fontSize: rs(13), color: "rgba(255,255,255,0.72)", fontWeight: "500", marginTop: rs(3) },
  priceDecoCircle: { opacity: 0.9 },

  // ── Chips ─────────────────────────────────────────────────────────────────
  chips: { flexDirection: "row", flexWrap: "wrap", gap: rs(10), marginBottom: rs(24) },

  // ── Gradient accent divider ───────────────────────────────────────────────
  gradLine: { height: rs(2), borderRadius: rs(1), marginBottom: rs(26), opacity: 0.18 },

  // ── Section ───────────────────────────────────────────────────────────────
  section: { marginBottom: rs(4) },

  // ── Description ───────────────────────────────────────────────────────────
  descTxt: { fontSize: rs(14.5), color: T2, lineHeight: rs(24), marginBottom: rs(24) },

  // ── Amenities ─────────────────────────────────────────────────────────────
  amenGrid: { flexDirection: "row", flexWrap: "wrap", gap: rs(12), marginBottom: rs(24) },
  amenCard: {
    width: AMEN_CARD_W,
    backgroundColor: "#fff",
    borderRadius: rs(20),
    padding: rs(16),
    alignItems: "center",
    gap: rs(10),
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.07,
    shadowRadius: 10,
    elevation: 3,
  },
  amenIconBox: {
    width: rs(50), height: rs(50), borderRadius: rs(16),
    alignItems: "center", justifyContent: "center",
  },
  amenTxt: { fontSize: rs(12), fontWeight: "700", color: T1, textAlign: "center" },

  // ── Location map ──────────────────────────────────────────────────────────
  mapCard: {
    borderRadius: rs(24),
    overflow: "hidden",
    height: rs(200),
    marginBottom: rs(14),
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 14,
    elevation: 5,
  },
  mapWebView: { flex: 1 },
  openMapsBtn: { marginBottom: rs(24) },
  openMapsBtnInner: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: rs(8),
    paddingVertical: rs(14),
    borderRadius: rs(18),
    shadowColor: G2,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.35,
    shadowRadius: 12,
    elevation: 7,
  },
  openMapsTxt: { fontSize: rs(14), fontWeight: "700", color: "#fff" },

  // ── Host card ─────────────────────────────────────────────────────────────
  hostCard: {
    flexDirection: "row", alignItems: "center", gap: rs(16),
    backgroundColor: "#fff",
    borderRadius: rs(24),
    padding: rs(18),
    shadowColor: G1,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.12,
    shadowRadius: 14,
    elevation: 5,
    marginBottom: rs(20),
  },

  // Avatar with gradient ring
  avatarRing:  {
    width: rs(66), height: rs(66), borderRadius: rs(33),
    padding: rs(3), alignItems: "center", justifyContent: "center",
  },
  avatarInner: {
    width: "100%", height: "100%",
    borderRadius: rs(30), alignItems: "center", justifyContent: "center",
  },
  avatarTxt: { fontSize: rs(20), fontWeight: "800", color: "#fff" },

  hostInfo:  { flex: 1, gap: rs(5) },
  hostName:  { fontSize: rs(16), fontWeight: "800", color: T1 },
  hostRow:   { flexDirection: "row", alignItems: "center", gap: rs(5) },
  hostMeta:  { fontSize: rs(12.5), color: T2, flex: 1 },

  // ── CTA bar ───────────────────────────────────────────────────────────────
  ctaBar: {
    position: "absolute", bottom: 0, left: 0, right: 0,
    paddingHorizontal: rs(20), paddingTop: rs(14),
    backgroundColor: "rgba(245,247,251,0.94)",
  },
  ctaBtn: {
    flexDirection: "row", alignItems: "center", justifyContent: "center",
    gap: rs(10), paddingVertical: rs(19),
    borderRadius: rs(28),
    shadowColor: G2,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.42,
    shadowRadius: 18,
    elevation: 10,
  },
  ctaTxt: { fontSize: rs(16), fontWeight: "800", color: "#fff", letterSpacing: 0.3 },

  // ── Availability section ──────────────────────────────────────────────────
  noAvailWrap: { alignItems: "center", paddingVertical: rs(16), gap: rs(8) },
  noAvailTxt:  { fontSize: rs(13), color: "#9CA3AF", textAlign: "center" },

  dateSelRow:  { flexDirection: "row", alignItems: "center", gap: rs(8), backgroundColor: "#EEF2FF", borderRadius: rs(12), padding: rs(10), marginTop: rs(8) },
  dateSelTxt:  { fontSize: rs(13), fontWeight: "600", color: "#374151" },
  dateSelVal:  { fontWeight: "800", color: "#4F46E5" },

  dateRangeCard: { backgroundColor: "#EEF2FF", borderRadius: rs(16), padding: rs(12), marginTop: rs(8) },
  dateRangeRow:  { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  dateBlock:     { alignItems: "center", gap: rs(2) },
  dateBlockLabel:{ fontSize: rs(10), color: "#9CA3AF", fontWeight: "600" },
  dateBlockVal:  { fontSize: rs(14), color: "#1F2937", fontWeight: "800" },
  nightsBadge:   { alignItems: "center", backgroundColor: "#4F46E5", borderRadius: rs(10), paddingHorizontal: rs(10), paddingVertical: rs(4) },
  nightsTxt:     { fontSize: rs(14), fontWeight: "800", color: "#fff" },
  nightsLabel:   { fontSize: rs(9), color: "rgba(255,255,255,0.8)", fontWeight: "600" },
  clearDatesBtn: { marginTop: rs(8), alignSelf: "flex-end" },
  clearDatesTxt: { fontSize: rs(12), color: "#6B7280", fontWeight: "600" },
});

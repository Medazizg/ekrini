import { useCallback, useEffect, useRef, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TextInput,
  TouchableOpacity,
  Image,
  ActivityIndicator,
  Dimensions,
  Keyboard,
  ScrollView,
} from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { supabase } from "@/src/services/supabase";
import { useLanguage } from "@/src/features/auth/LanguageContext";

// ── Responsive ────────────────────────────────────────────────────────────────
const { width: W } = Dimensions.get("window");
const wp = (p: number) => (W * p) / 100;
const hp = (p: number) => (Dimensions.get("window").height * p) / 100;
const rs = (n: number) => Math.round(n * Math.min(W / 375, 1.4));

// ── Types ─────────────────────────────────────────────────────────────────────
type Property = {
  id: string;
  title: string;
  price: number;
  currency: string;
  price_type: string;
  images: string[] | null;
  address: string | null;
  host_name: string;
  property_type: string | null;
};

// ── Helpers ───────────────────────────────────────────────────────────────────
const sym = (c: string) => c === "USD" ? "$" : c === "EUR" ? "€" : "TND ";

// ─────────────────────────────────────────────────────────────────────────────
export default function SearchScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { t, isRTL } = useLanguage();

  const [query,      setQuery]      = useState("");
  const [zoneFilter, setZoneFilter] = useState("");
  const [properties, setProperties] = useState<Property[]>([]);
  const [filtered,   setFiltered]   = useState<Property[]>([]);
  const [zones,      setZones]      = useState<string[]>([]);
  const [loading,    setLoading]    = useState(true);

  const inputRef = useRef<TextInput>(null);

  // ── Fetch all active properties with host name ─────────────────────────────
  const fetchAll = useCallback(async () => {
    setLoading(true);
    try {
      const { data: props } = await supabase
        .from("properties")
        .select("id, title, price, currency, price_type, images, address, user_id, property_type")
        .eq("is_active", true)
        .order("created_at", { ascending: false });

      if (!props?.length) { setLoading(false); return; }

      const hostIds = [...new Set(props.map((p: any) => p.user_id))];
      const { data: profiles } = await supabase
        .from("profiles")
        .select("id, full_name")
        .in("id", hostIds);

      const profileMap: Record<string, string> = {};
      (profiles ?? []).forEach((p: any) => { profileMap[p.id] = p.full_name || "Host"; });

      const mapped: Property[] = props.map((p: any) => ({
        ...p,
        host_name: profileMap[p.user_id] || "Host",
      }));
      setProperties(mapped);
      setFiltered(mapped);

      // Extract unique zone names — skip pure numeric/coordinate parts
      const isCoord = (s: string) => /^-?\d+(\.\d+)?$/.test(s);
      const zoneSet = new Set<string>();
      mapped.forEach(p => {
        if (!p.address) return;
        const parts = p.address.split(",").map(s => s.trim());
        const zone = [...parts].reverse().find(
          part => part.length > 1 && part.length <= 30 && !isCoord(part)
        );
        if (zone) zoneSet.add(zone);
      });
      setZones([...zoneSet].slice(0, 15));
    } catch { /* silent */ }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { fetchAll(); }, [fetchAll]);

  // ── Filter on query / zone change ─────────────────────────────────────────
  useEffect(() => {
    const q = query.toLowerCase().trim();
    const z = zoneFilter.toLowerCase().trim();
    let results = properties;
    if (q) {
      results = results.filter(p =>
        p.title.toLowerCase().includes(q) ||
        (p.address ?? "").toLowerCase().includes(q) ||
        p.host_name.toLowerCase().includes(q)
      );
    }
    if (z) {
      results = results.filter(p =>
        (p.address ?? "").toLowerCase().includes(z)
      );
    }
    setFiltered(results);
  }, [query, zoneFilter, properties]);

  // ── Render card ───────────────────────────────────────────────────────────
  const renderItem = ({ item }: { item: Property }) => {
    const imgUrl = item.images?.[0] ?? null;
    const priceType =
      item.price_type === "month" ? t("per_month_unit") :
      item.price_type === "week"  ? t("per_week_unit")  : t("per_night_unit");

    return (
      <TouchableOpacity
        style={S.card}
        activeOpacity={0.85}
        onPress={() =>
          router.push({ pathname: "/(client)/property-detail", params: { id: item.id } } as any)
        }
      >
        {imgUrl ? (
          <Image source={{ uri: imgUrl }} style={S.cardImg} resizeMode="cover" />
        ) : (
          <View style={S.cardImgPlaceholder}>
            <MaterialCommunityIcons name="home-variant-outline" size={44} color="#93C5FD" />
          </View>
        )}

        {/* Price badge over image */}
        <View style={S.priceBadge}>
          <Text style={S.priceBadgeTxt}>
            {sym(item.currency)}{item.price.toLocaleString()}
            <Text style={S.priceBadgeType}> /{priceType}</Text>
          </Text>
        </View>

        <View style={S.cardBody}>
          <Text style={[S.cardTitle, isRTL && S.textRight]} numberOfLines={1}>{item.title}</Text>

          {item.address ? (
            <View style={[S.cardRow, isRTL && S.rowReverse]}>
              <MaterialCommunityIcons name="map-marker-outline" size={13} color="#9CA3AF" />
              <Text style={S.cardAddr} numberOfLines={1}>{item.address}</Text>
            </View>
          ) : null}

          <View style={[S.cardFooter, isRTL && S.rowReverse]}>
            <View style={[S.hostRow, isRTL && S.rowReverse]}>
              <MaterialCommunityIcons name="account-circle-outline" size={14} color="#6B7280" />
              <Text style={S.hostTxt} numberOfLines={1}>{item.host_name}</Text>
            </View>
            {item.property_type ? (
              <View style={S.typePill}>
                <Text style={S.typePillTxt}>{item.property_type}</Text>
              </View>
            ) : null}
          </View>
        </View>
      </TouchableOpacity>
    );
  };

  // ── Render ─────────────────────────────────────────────────────────────────
  return (
    <View style={S.screen}>
      {/* ── Header ── */}
      <LinearGradient
        colors={["#2D6CDF", "#6A5AE0"]}
        start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}
        style={[S.header, { paddingTop: insets.top + hp(1.5) }]}
      >
        <View style={[S.headerRow, isRTL && S.rowReverse]}>
          <TouchableOpacity style={S.backBtn} onPress={() => router.back()} activeOpacity={0.8}>
            <MaterialCommunityIcons
              name={isRTL ? "arrow-right" : "arrow-left"}
              size={rs(22)} color="#fff"
            />
          </TouchableOpacity>
          <Text style={S.headerTitle}>{t("search")}</Text>
          <View style={{ width: rs(38) }} />
        </View>

        {/* Search bar */}
        <View style={[S.searchBar, isRTL && S.rowReverse]}>
          <MaterialCommunityIcons name="magnify" size={rs(20)} color="#9CA3AF" />
          <TextInput
            ref={inputRef}
            style={[S.searchInput, isRTL && { textAlign: "right" }]}
            placeholder={t("search_address_ph")}
            placeholderTextColor="#9CA3AF"
            value={query}
            onChangeText={setQuery}
            returnKeyType="search"
            onSubmitEditing={Keyboard.dismiss}
            autoCorrect={false}
          />
          {query.length > 0 && (
            <TouchableOpacity onPress={() => setQuery("")} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
              <MaterialCommunityIcons name="close-circle" size={rs(18)} color="#9CA3AF" />
            </TouchableOpacity>
          )}
        </View>

        {/* Zone / Place filter chips */}
        {zones.length > 0 && (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={S.zonesScroll}
            contentContainerStyle={S.zonesContent}
          >
            {zones.map(zone => (
              <TouchableOpacity
                key={zone}
                style={[S.zoneChip, zoneFilter === zone && S.zoneChipActive]}
                onPress={() => setZoneFilter(zoneFilter === zone ? "" : zone)}
                activeOpacity={0.75}
              >
                <MaterialCommunityIcons
                  name="map-marker"
                  size={rs(11)}
                  color={zoneFilter === zone ? "#2D6CDF" : "rgba(255,255,255,0.9)"}
                />
                <Text style={[S.zoneChipTxt, zoneFilter === zone && S.zoneChipTxtActive]}>
                  {zone}
                </Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
        )}
      </LinearGradient>

      {/* ── Results ── */}
      {loading ? (
        <View style={S.center}>
          <ActivityIndicator size="large" color="#2D6CDF" />
        </View>
      ) : filtered.length === 0 ? (
        <View style={S.center}>
          <MaterialCommunityIcons name="home-search-outline" size={64} color="#D1D5DB" />
          <Text style={S.emptyTxt}>
            {(query || zoneFilter)
              ? `${t("no_properties_yet")} "${query || zoneFilter}"`
              : t("no_properties_yet")}
          </Text>
        </View>
      ) : (
        <FlatList
          data={filtered}
          keyExtractor={(item) => item.id}
          renderItem={renderItem}
          contentContainerStyle={S.list}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          ListHeaderComponent={
            <Text style={[S.resultCount, isRTL && S.textRight]}>
              {filtered.length} {t("active_listings").toLowerCase()}
              {zoneFilter ? ` · ${zoneFilter}` : ""}
            </Text>
          }
        />
      )}
    </View>
  );
}

// ── Styles ────────────────────────────────────────────────────────────────────
const S = StyleSheet.create({
  screen:    { flex: 1, backgroundColor: "#F5F6FA" },
  rowReverse:{ flexDirection: "row-reverse" as const },
  textRight: { textAlign: "right" as const },
  center:    { flex: 1, alignItems: "center", justifyContent: "center", gap: hp(1.5) },

  // Header
  header:      { paddingHorizontal: wp(5), paddingBottom: hp(1.5) },
  headerRow:   { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: hp(1.8) },
  headerTitle: { fontSize: rs(18), fontWeight: "800", color: "#fff" },
  backBtn:     {
    width: rs(38), height: rs(38), borderRadius: rs(12),
    backgroundColor: "rgba(255,255,255,0.2)",
    alignItems: "center", justifyContent: "center",
  },

  // Search bar
  searchBar: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#fff",
    borderRadius: 14,
    paddingHorizontal: wp(4),
    paddingVertical: hp(1.2),
    gap: wp(2),
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 6,
    elevation: 3,
  },
  searchInput: {
    flex: 1,
    fontSize: rs(14),
    color: "#1F2937",
    padding: 0,
  },

  // Zone chips
  zonesScroll:  { marginTop: hp(1.2) },
  zonesContent: { gap: wp(2), paddingBottom: hp(1) },
  zoneChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: wp(1.2),
    backgroundColor: "rgba(255,255,255,0.18)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.35)",
    borderRadius: 50,
    paddingHorizontal: wp(3.5),
    paddingVertical: hp(0.7),
  },
  zoneChipActive: {
    backgroundColor: "#fff",
    borderColor: "#fff",
  },
  zoneChipTxt: {
    fontSize: rs(12),
    fontWeight: "600",
    color: "rgba(255,255,255,0.95)",
  },
  zoneChipTxtActive: {
    color: "#2D6CDF",
  },

  // List
  list:        { padding: wp(4.5), gap: hp(1.5), paddingBottom: hp(6) },
  resultCount: { fontSize: rs(12), color: "#9CA3AF", fontWeight: "600", marginBottom: hp(0.5) },
  emptyTxt:    { fontSize: rs(14), color: "#9CA3AF", fontWeight: "500", textAlign: "center", paddingHorizontal: wp(8) },

  // Card
  card: {
    backgroundColor: "#fff",
    borderRadius: 18,
    overflow: "hidden",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.07,
    shadowRadius: 10,
    elevation: 3,
  },
  cardImg:            { width: "100%", height: hp(20) },
  cardImgPlaceholder: { height: hp(20), backgroundColor: "#EEF2FF", alignItems: "center", justifyContent: "center" },

  // Price badge
  priceBadge: {
    position: "absolute",
    top: hp(1.2),
    right: wp(3),
    backgroundColor: "rgba(0,0,0,0.55)",
    paddingHorizontal: wp(3),
    paddingVertical: hp(0.5),
    borderRadius: 50,
  },
  priceBadgeTxt:  { fontSize: rs(13), fontWeight: "800", color: "#fff" },
  priceBadgeType: { fontSize: rs(11), fontWeight: "400", color: "rgba(255,255,255,0.8)" },

  cardBody:  { padding: wp(4) },
  cardTitle: { fontSize: rs(15), fontWeight: "700", color: "#1F2937", marginBottom: hp(0.5) },
  cardRow:   { flexDirection: "row", alignItems: "center", gap: 4, marginBottom: hp(0.6) },
  cardAddr:  { fontSize: rs(12), color: "#9CA3AF", flex: 1 },

  cardFooter: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: hp(0.3) },
  hostRow:    { flexDirection: "row", alignItems: "center", gap: 5 },
  hostTxt:    { fontSize: rs(12), color: "#6B7280", fontWeight: "500", maxWidth: wp(45) },

  typePill: {
    backgroundColor: "#EEF2FF",
    paddingHorizontal: wp(2.5),
    paddingVertical: hp(0.3),
    borderRadius: 50,
  },
  typePillTxt: { fontSize: rs(10.5), color: "#4F46E5", fontWeight: "700", textTransform: "capitalize" },
});

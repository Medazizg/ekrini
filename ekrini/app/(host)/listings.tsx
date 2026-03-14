import { useEffect, useRef, useState, useCallback } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Image,
  Alert,
  ActivityIndicator,
  Animated,
  Dimensions,
  RefreshControl,
} from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { supabase } from "@/src/services/supabase";
import { useAuth } from "@/src/features/auth/AuthContext";
import { useLanguage } from "@/src/features/auth/LanguageContext";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import AppLogo from "@/src/components/AppLogo";

// ── Responsive ────────────────────────────────────────────────────────────────
const { width: W } = Dimensions.get("window");
const wp = (p: number) => (W * p) / 100;
const hp = (p: number) => (Dimensions.get("window").height * p) / 100;
const rs = (n: number) => Math.round(n * Math.min(W / 375, 1.4));
const isTablet = W >= 768;

// ── Theme ─────────────────────────────────────────────────────────────────────
const INDIGO     = "#4F46E5";
const GRAD_START = "#38BDF8";
const GRAD_END   = "#6366F1";
const BG         = "#F5F6FA";

// ── Amenity icon map ──────────────────────────────────────────────────────────
const AMENITY_ICONS: Record<string, string> = {
  wifi: "wifi", parking: "parking", ac: "air-conditioner",
  kitchen: "silverware-fork-knife", tv: "television", pool: "pool",
};

// ── Types ─────────────────────────────────────────────────────────────────────
type Property = {
  id: string;
  title: string;
  description: string;
  price: number;
  price_type: "day" | "month";
  currency: string;
  property_type: string;
  listing_category?: string | null;
  address: string;
  amenities: string[];
  guests: number;
  bedrooms: number;
  bathrooms: number;
  images: string[];
  created_at: string;
  is_active?: boolean;
};

type SortKey  = "newest" | "price_asc" | "price_desc";
type ViewMode = "grid" | "list";

// ── Skeleton card ─────────────────────────────────────────────────────────────
function SkeletonCard({ pulse }: { pulse: Animated.Value }) {
  const bg = pulse.interpolate({ inputRange: [0, 1], outputRange: ["#F1F5F9", "#E2E8F0"] });
  return (
    <View style={SK.card}>
      <Animated.View style={[SK.img, { backgroundColor: bg }]} />
      <View style={SK.body}>
        <Animated.View style={[SK.line, { width: "75%", backgroundColor: bg }]} />
        <Animated.View style={[SK.line, { width: "50%", backgroundColor: bg, marginTop: 8 }]} />
        <Animated.View style={[SK.line, { width: "35%", backgroundColor: bg, marginTop: 8 }]} />
      </View>
    </View>
  );
}
const SK = StyleSheet.create({
  card: { backgroundColor: "#fff", borderRadius: 20, overflow: "hidden", marginBottom: hp(2), shadowColor: "#000", shadowOffset: { width: 0, height: 3 }, shadowOpacity: 0.07, shadowRadius: 8, elevation: 3 },
  img:  { width: "100%", height: hp(20) },
  body: { padding: wp(4) },
  line: { height: rs(12), borderRadius: 6 },
});

// ─────────────────────────────────────────────────────────────────────────────
export default function HostListingsScreen() {
  const router = useRouter();
  const { user } = useAuth();
  const { t } = useLanguage();
  const insets = useSafeAreaInsets();

  const [properties, setProperties] = useState<Property[]>([]);
  const [loading,    setLoading]    = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [deleting,   setDeleting]   = useState<string | null>(null);
  const [sortKey,    setSortKey]    = useState<SortKey>("newest");
  const [viewMode,   setViewMode]   = useState<ViewMode>("grid");
  const [filter,     setFilter]     = useState<"all" | "active" | "inactive">("all");

  // Skeleton pulse animation
  const pulseAnim = useRef(new Animated.Value(0)).current;
  // Cards slide-in
  const slideAnim = useRef(new Animated.Value(24)).current;

  useEffect(() => {
    Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, { toValue: 1, duration: 700, useNativeDriver: false }),
        Animated.timing(pulseAnim, { toValue: 0, duration: 700, useNativeDriver: false }),
      ])
    ).start();
  }, [pulseAnim]);

  // ── Fetch ─────────────────────────────────────────────────────────────────
  const fetchProperties = useCallback(async () => {
    if (!user) return;
    try {
      const { data, error } = await supabase
        .from("properties")
        .select("*")
        .eq("user_id", user.id)
        .order("created_at", { ascending: false });
      if (error) throw error;
      setProperties(data as Property[]);
      Animated.timing(slideAnim, { toValue: 0, duration: 380, useNativeDriver: true }).start();
    } catch (err: any) {
      Alert.alert(t("error_title") || "Error", err.message || "Failed to load listings.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [user, slideAnim]);

  useEffect(() => { fetchProperties(); }, [fetchProperties]);

  const onRefresh = () => { setRefreshing(true); fetchProperties(); };

  // ── Delete ────────────────────────────────────────────────────────────────
  const handleDelete = (prop: Property) => {
    Alert.alert(
      "Delete Property",
      `"${prop.title}" ${t("delete_perm_msg")}`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete", style: "destructive",
          onPress: async () => {
            setDeleting(prop.id);
            try {
              // Remove images from storage
              const paths = prop.images.map(url => {
                const parts = url.split("/property-images/");
                return parts[1] ?? "";
              }).filter(Boolean);
              if (paths.length) {
                await supabase.storage.from("property-images").remove(paths);
              }
              // Remove from DB
              const { error } = await supabase.from("properties").delete().eq("id", prop.id);
              if (error) throw error;
              setProperties(p => p.filter(x => x.id !== prop.id));
            } catch (err: any) {
              Alert.alert(t("error_title") || "Error", err.message || "Delete failed.");
            } finally {
              setDeleting(null);
            }
          },
        },
      ]
    );
  };

  // ── Active toggle ──────────────────────────────────────────────────────────
  const toggleActive = async (prop: Property) => {
    const newVal = prop.is_active === false ? true : false;
    // Optimistic update
    setProperties(p => p.map(x => x.id === prop.id ? { ...x, is_active: newVal } : x));
    try {
      const { error } = await supabase
        .from("properties")
        .update({ is_active: newVal })
        .eq("id", prop.id);
      if (error) throw error;
    } catch (err: any) {
      // Revert on failure
      setProperties(p => p.map(x => x.id === prop.id ? { ...x, is_active: !newVal } : x));
      Alert.alert(t("error_title") || "Error", err.message || "Could not update status.");
    }
  };

  // ── Sort & filter ─────────────────────────────────────────────────────────
  const sorted = [...properties].sort((a, b) => {
    if (sortKey === "price_asc")  return a.price - b.price;
    if (sortKey === "price_desc") return b.price - a.price;
    return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
  });
  const filtered = filter === "all"
    ? sorted
    : sorted.filter(p => filter === "active" ? p.is_active !== false : p.is_active === false);

  // ── Price symbol ──────────────────────────────────────────────────────────
  const sym = (c: string) => c === "USD" ? "$" : c === "EUR" ? "€" : "DT ";

  // ── Card width ────────────────────────────────────────────────────────────
  const cardW = isTablet
    ? (W - wp(9) * 2 - wp(3)) / 2
    : viewMode === "grid"
    ? (W - wp(9)) / 2 - wp(1.5)
    : W - wp(9);

  // ── Render property card ──────────────────────────────────────────────────
  const renderCard = (prop: Property, _idx: number) => {
    const mainImg = prop.images?.[0];
    const priceLabel = prop.price_type === "day" ? "Per Night" : "Per Month";
    const isDeleting = deleting === prop.id;
    const isList = viewMode === "list" && !isTablet;

    if (isList) {
      return (
        <Animated.View key={prop.id} style={{ transform: [{ translateY: slideAnim }], opacity: slideAnim.interpolate({ inputRange: [0, 24], outputRange: [1, 0] }) }}>
          <View style={[S.listCard, { opacity: isDeleting ? 0.4 : 1 }]}>
            {/* Image */}
            <View style={S.listImgWrap}>
              {mainImg
                ? <Image source={{ uri: mainImg }} style={S.listImg} />
                : <View style={[S.listImg, S.imgPlaceholder]}>
                    <MaterialCommunityIcons name="home-outline" size={rs(28)} color="#C4C4D4" />
                  </View>
              }
              <View style={S.priceBadge}>
                <Text style={S.priceBadgeTxt}>{priceLabel}</Text>
              </View>
            </View>
            {/* Body */}
            <View style={S.listBody}>
              <Text style={S.cardTitle} numberOfLines={1}>{prop.title}</Text>
              <View style={S.cardLocRow}>
                <MaterialCommunityIcons name="map-marker-outline" size={rs(12)} color="#9CA3AF" />
                <Text style={S.cardLoc} numberOfLines={1}>{prop.address || "—"}</Text>
              </View>
              <Text style={S.cardPrice}>
                {sym(prop.currency)}{prop.price}
                <Text style={S.cardPriceSub}> / {prop.price_type === "day" ? t("per_night_short") : t("per_mo_short")}</Text>
              </Text>
              {/* Amenities */}
              {prop.amenities?.length > 0 && (
                <View style={S.amenRow}>
                  {prop.amenities.slice(0, 3).map(a => (
                    <MaterialCommunityIcons key={a} name={AMENITY_ICONS[a] as any || "star-outline"} size={rs(14)} color="#818CF8" />
                  ))}
                </View>
              )}
              {/* Actions */}
              <View style={S.actionsRow}>
                <TouchableOpacity onPress={() => toggleActive(prop)} activeOpacity={0.75}>
                  <View style={[S.activeBadge, prop.is_active === false && S.inactiveBadge]}>
                    <Text style={[S.activeBadgeTxt, prop.is_active === false && S.inactiveBadgeTxt]}>
                      {prop.is_active === false ? t("inactive_badge") : t("active_badge")}
                    </Text>
                  </View>
                </TouchableOpacity>
                <View style={S.iconBtns}>
                  <ActionBtn icon="calendar-check-outline" color={INDIGO} onPress={() => router.push({ pathname: "/(host)/availability", params: { propertyId: prop.id, propertyTitle: prop.title } } as any)} />
                  <ActionBtn icon="pencil-outline"   color="#6366F1" onPress={() => router.push((prop.listing_category === "car" ? `/(host)/edit-car?id=${prop.id}` : `/(host)/edit-property?id=${prop.id}`) as any)} />
                  <ActionBtn icon="trash-can-outline" color="#EF4444" onPress={() => handleDelete(prop)} loading={isDeleting} />
                </View>
              </View>
            </View>
          </View>
        </Animated.View>
      );
    }

    // Grid card
    return (
      <Animated.View key={prop.id} style={{ width: cardW, transform: [{ translateY: slideAnim }], opacity: slideAnim.interpolate({ inputRange: [0, 24], outputRange: [1, 0] }) }}>
        <View style={[S.gridCard, { opacity: isDeleting ? 0.4 : 1 }]}>
          {/* Image */}
          <View style={S.gridImgWrap}>
            {mainImg
              ? <Image source={{ uri: mainImg }} style={S.gridImg} />
              : <View style={[S.gridImg, S.imgPlaceholder]}>
                  <MaterialCommunityIcons name="home-outline" size={rs(32)} color="#C4C4D4" />
                </View>
            }
            {/* Badges */}
            <LinearGradient colors={[GRAD_START + "CC", GRAD_END + "CC"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={S.typeBadge}>
              <Text style={S.typeBadgeTxt}>{priceLabel}</Text>
            </LinearGradient>
            {prop.images?.length > 1 && (
              <View style={S.photoCountBadge}>
                <MaterialCommunityIcons name="image-multiple" size={rs(10)} color="#fff" />
                <Text style={S.photoCountTxt}>{prop.images.length} Photos</Text>
              </View>
            )}
          </View>
          {/* Body */}
          <View style={S.gridBody}>
            <Text style={S.cardTitle} numberOfLines={1}>{prop.title}</Text>
            <View style={S.cardLocRow}>
              <MaterialCommunityIcons name="map-marker-outline" size={rs(11)} color="#9CA3AF" />
              <Text style={S.cardLoc} numberOfLines={1}>{prop.address || "—"}</Text>
            </View>
            {/* Price */}
            <Text style={S.cardPrice}>
              {sym(prop.currency)}{prop.price}
              <Text style={S.cardPriceSub}>/{prop.price_type === "day" ? t("per_night_short") : t("per_mo_short")}</Text>
            </Text>
            {/* Amenities */}
            {prop.amenities?.length > 0 && (
              <View style={S.amenRow}>
                {prop.amenities.slice(0, 3).map(a => (
                  <View key={a} style={S.amenChip}>
                    <MaterialCommunityIcons name={AMENITY_ICONS[a] as any || "star-outline"} size={rs(11)} color="#818CF8" />
                    <Text style={S.amenChipTxt}>{a.charAt(0).toUpperCase() + a.slice(1)}</Text>
                  </View>
                ))}
              </View>
            )}
            {/* Footer */}
            <View style={S.cardFooter}>
              <TouchableOpacity onPress={() => toggleActive(prop)} activeOpacity={0.75}>
                <View style={[S.activeBadge, prop.is_active === false && S.inactiveBadge]}>
                  <Text style={[S.activeBadgeTxt, prop.is_active === false && S.inactiveBadgeTxt]}>
                    {prop.is_active === false ? t("inactive_badge") : t("active_badge")}
                  </Text>
                </View>
              </TouchableOpacity>
              <View style={S.iconBtns}>
                <ActionBtn icon="calendar-check-outline" color={INDIGO} onPress={() => router.push({ pathname: "/(host)/availability", params: { propertyId: prop.id, propertyTitle: prop.title } } as any)} size="sm" />
                <ActionBtn icon="pencil-outline"   color="#6366F1" onPress={() => router.push((prop.listing_category === "car" ? `/(host)/edit-car?id=${prop.id}` : `/(host)/edit-property?id=${prop.id}`) as any)} size="sm" />
                <ActionBtn icon="trash-can-outline" color="#EF4444" onPress={() => handleDelete(prop)} loading={isDeleting} size="sm" />
              </View>
            </View>
          </View>
        </View>
      </Animated.View>
    );
  };

  // ── Main render ───────────────────────────────────────────────────────────
  return (
    <View style={S.screen}>
      <ScrollView
        contentContainerStyle={S.scroll}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={INDIGO} />}
      >
        <View style={[S.inner, { paddingTop: insets.top + 16 }]}>

          {/* ── Back button ── */}
          <TouchableOpacity style={S.backRow} onPress={() => router.back()} activeOpacity={0.7}>
            <View style={S.backIcon}>
              <MaterialCommunityIcons name="chevron-left" size={rs(20)} color={INDIGO} />
            </View>
            <Text style={S.backTxt}>Back</Text>
          </TouchableOpacity>

          {/* ── Page header ── */}
          <View style={S.pageHead}>
            <View style={S.pageTitleBlock}>
              <Text style={S.tagLine}>{t("host_dashboard_tag")}</Text>
              <Text style={S.pageTitle}>{t("my_listings")}</Text>
              <Text style={S.pageSub}>{t("manage_listings_sub")}</Text>
            </View>
            <AppLogo size={rs(50)} />
            <TouchableOpacity onPress={() => router.push("/(host)/add-property" as any)} activeOpacity={0.85}>
              <LinearGradient colors={[GRAD_START, GRAD_END]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={S.addBtn}>
                <MaterialCommunityIcons name="plus" size={rs(16)} color="#fff" />
                <Text style={S.addBtnTxt}>{t("add_btn_label")}</Text>
              </LinearGradient>
            </TouchableOpacity>
          </View>

          {/* ── Stats row ── */}
          {!loading && properties.length > 0 && (
            <View style={S.statsRow}>
              <StatChip icon="home-city-outline" value={properties.length} label={t("total_stat")} color={INDIGO} />
              <StatChip icon="cash-multiple"     value={`${sym(properties[0]?.currency ?? "USD")}${Math.round(properties.reduce((s, p) => s + p.price, 0) / properties.length)}`} label={t("avg_price_stat")} color="#10B981" />
              <StatChip icon="image-multiple"    value={properties.reduce((s, p) => s + (p.images?.length ?? 0), 0)} label={t("photos_stat")} color="#F59E0B" />
            </View>
          )}

          {/* ── Toolbar ── */}
          {!loading && properties.length > 0 && (
            <View style={S.toolbar}>
              {/* Filter pills */}
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }}>
                <View style={S.filterRow}>
                  {(["all", "active", "inactive"] as const).map(f => (
                    <TouchableOpacity key={f} style={[S.filterPill, filter === f && S.filterPillOn]} onPress={() => setFilter(f)} activeOpacity={0.8}>
                      {filter === f && <LinearGradient colors={[GRAD_START, GRAD_END]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={StyleSheet.absoluteFill} />}
                      <Text style={[S.filterTxt, filter === f && S.filterTxtOn]}>{f === "all" ? t("all_filter") : f === "active" ? t("active_filter") : t("inactive_filter")}</Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </ScrollView>

              {/* Right: sort + view toggle */}
              <View style={S.toolRight}>
                {/* Sort */}
                <TouchableOpacity
                  style={S.sortBtn}
                  onPress={() => setSortKey(k => k === "newest" ? "price_asc" : k === "price_asc" ? "price_desc" : "newest")}
                  activeOpacity={0.8}
                >
                  <MaterialCommunityIcons name="sort-variant" size={rs(15)} color={INDIGO} />
                  <Text style={S.sortTxt}>{sortKey === "newest" ? t("newest_sort") : sortKey === "price_asc" ? t("price_up_sort") : t("price_down_sort")}</Text>
                </TouchableOpacity>

                {/* View toggle */}
                <View style={S.viewToggle}>
                  {(["grid", "list"] as const).map(m => (
                    <TouchableOpacity key={m} style={[S.viewBtn, viewMode === m && S.viewBtnOn]} onPress={() => setViewMode(m)} activeOpacity={0.8}>
                      <MaterialCommunityIcons name={m === "grid" ? "view-grid-outline" : "view-list-outline"} size={rs(16)} color={viewMode === m ? "#fff" : "#9CA3AF"} />
                    </TouchableOpacity>
                  ))}
                </View>
              </View>
            </View>
          )}

          {/* ── Loading skeletons ── */}
          {loading && (
            <View style={S.gridWrap}>
              {[0, 1, 2, 3].map(i => <SkeletonCard key={i} pulse={pulseAnim} />)}
            </View>
          )}

          {/* ── Empty state ── */}
          {!loading && filtered.length === 0 && (
            <View style={S.emptyCard}>
              <LinearGradient colors={["#EEF2FF", "#F0F9FF"]} style={S.emptyIconWrap}>
                <MaterialCommunityIcons name="home-search-outline" size={rs(52)} color="#818CF8" />
              </LinearGradient>
              <Text style={S.emptyTitle}>{t("no_properties_title")}</Text>
              <Text style={S.emptySub}>
                {filter !== "all"
                  ? t("no_filter_sub")
                  : t("no_properties_sub")
                }
              </Text>
              {filter === "all" && (
                <TouchableOpacity onPress={() => router.push("/(host)/add-property" as any)} activeOpacity={0.85}>
                  <LinearGradient colors={[GRAD_START, GRAD_END]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={S.emptyBtn}>
                    <MaterialCommunityIcons name="plus" size={rs(16)} color="#fff" />
                    <Text style={S.emptyBtnTxt}>{t("add_first_property")}</Text>
                  </LinearGradient>
                </TouchableOpacity>
              )}
            </View>
          )}

          {/* ── Grid / List ── */}
          {!loading && filtered.length > 0 && (
            <View style={[S.gridWrap, viewMode === "grid" && !isTablet && S.gridRow]}>
              {filtered.map((prop, idx) => renderCard(prop, idx))}
            </View>
          )}

          <View style={{ height: hp(4) }} />
        </View>
      </ScrollView>
    </View>
  );
}

// ── Action button helper ──────────────────────────────────────────────────────
function ActionBtn({
  icon, color, onPress, loading = false, size = "md",
}: {
  icon: string; color: string; onPress: () => void; loading?: boolean; size?: "sm" | "md";
}) {
  const dim = size === "sm" ? rs(28) : rs(34);
  return (
    <TouchableOpacity
      style={[S.actionBtn, { width: dim, height: dim, borderRadius: dim / 2, backgroundColor: color + "15" }]}
      onPress={onPress}
      disabled={loading}
      activeOpacity={0.75}
    >
      {loading
        ? <ActivityIndicator size="small" color={color} />
        : <MaterialCommunityIcons name={icon as any} size={size === "sm" ? rs(13) : rs(16)} color={color} />
      }
    </TouchableOpacity>
  );
}

// ── Stat chip ─────────────────────────────────────────────────────────────────
function StatChip({ icon, value, label, color }: { icon: string; value: any; label: string; color: string }) {
  return (
    <View style={[S.statChip, { borderColor: color + "30" }]}>
      <MaterialCommunityIcons name={icon as any} size={rs(18)} color={color} />
      <Text style={[S.statVal, { color }]}>{value}</Text>
      <Text style={S.statLabel}>{label}</Text>
    </View>
  );
}

// ── Styles ────────────────────────────────────────────────────────────────────
const S = StyleSheet.create({
  screen: { flex: 1, backgroundColor: BG },
  scroll: { flexGrow: 1 },
  inner:  { paddingHorizontal: wp(4.5), paddingTop: hp(5), maxWidth: 900, alignSelf: "center", width: "100%" },

  // back
  backRow:  { flexDirection: "row", alignItems: "center", gap: wp(2), marginBottom: hp(2) },
  backIcon: { width: rs(32), height: rs(32), borderRadius: rs(10), backgroundColor: "#EEF2FF", alignItems: "center", justifyContent: "center" },
  backTxt:  { fontSize: rs(13), color: INDIGO, fontWeight: "600" },

  // page header
  pageHead:       { flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between", marginBottom: hp(2.5) },
  pageTitleBlock: { flex: 1 },
  tagLine:        { fontSize: rs(10.5), fontWeight: "800", color: INDIGO, letterSpacing: 1.8, textTransform: "uppercase", marginBottom: hp(0.4) },
  pageTitle:      { fontSize: rs(26), fontWeight: "800", color: "#1F2937", letterSpacing: -0.4, marginBottom: hp(0.3) },
  pageSub:        { fontSize: rs(12.5), color: "#9CA3AF" },
  addBtn:         { flexDirection: "row", alignItems: "center", gap: wp(1.5), paddingHorizontal: wp(4), paddingVertical: hp(1.2), borderRadius: 50, shadowColor: GRAD_END, shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.35, shadowRadius: 10, elevation: 6 },
  addBtnTxt:      { color: "#fff", fontSize: rs(13), fontWeight: "700" },

  // stats
  statsRow: { flexDirection: "row", gap: wp(2.5), marginBottom: hp(2) },
  statChip: { flex: 1, alignItems: "center", backgroundColor: "#fff", borderRadius: 16, paddingVertical: hp(1.5), borderWidth: 1, shadowColor: "#000", shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.05, shadowRadius: 6, elevation: 2 },
  statVal:  { fontSize: rs(16), fontWeight: "800", marginTop: hp(0.3) },
  statLabel:{ fontSize: rs(10), color: "#9CA3AF", fontWeight: "600", marginTop: hp(0.2) },

  // toolbar
  toolbar:    { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: hp(2), gap: wp(2) },
  filterRow:  { flexDirection: "row", gap: wp(2) },
  filterPill: { paddingHorizontal: wp(4), paddingVertical: hp(0.8), borderRadius: 50, overflow: "hidden", backgroundColor: "#fff", borderWidth: 1, borderColor: "#E5E7EB" },
  filterPillOn:{},
  filterTxt:  { fontSize: rs(12), fontWeight: "600", color: "#9CA3AF" },
  filterTxtOn:{ color: "#fff" },
  toolRight:  { flexDirection: "row", alignItems: "center", gap: wp(2) },
  sortBtn:    { flexDirection: "row", alignItems: "center", gap: wp(1), backgroundColor: "#EEF2FF", paddingHorizontal: wp(3), paddingVertical: hp(0.8), borderRadius: 50 },
  sortTxt:    { fontSize: rs(11), fontWeight: "700", color: INDIGO },
  viewToggle: { flexDirection: "row", backgroundColor: "#F1F5F9", borderRadius: 50, padding: 3 },
  viewBtn:    { width: rs(28), height: rs(28), borderRadius: rs(14), alignItems: "center", justifyContent: "center" },
  viewBtnOn:  { backgroundColor: INDIGO },

  // grid / list layout
  gridWrap: { gap: hp(2) },
  gridRow:  { flexDirection: "row", flexWrap: "wrap", gap: wp(3) },

  // grid card
  gridCard:    { backgroundColor: "#fff", borderRadius: 20, overflow: "hidden", shadowColor: INDIGO, shadowOffset: { width: 0, height: 6 }, shadowOpacity: 0.08, shadowRadius: 16, elevation: 5 },
  gridImgWrap: { position: "relative" },
  gridImg:     { width: "100%", aspectRatio: 4 / 3, resizeMode: "cover" },
  gridBody:    { padding: wp(3.5) },

  // list card
  listCard:    { backgroundColor: "#fff", borderRadius: 20, overflow: "hidden", flexDirection: "row", shadowColor: INDIGO, shadowOffset: { width: 0, height: 6 }, shadowOpacity: 0.08, shadowRadius: 16, elevation: 5 },
  listImgWrap: { position: "relative", width: wp(32) },
  listImg:     { width: wp(32), height: "100%", resizeMode: "cover", minHeight: hp(14) },
  listBody:    { flex: 1, padding: wp(3.5), justifyContent: "space-between" },

  // shared card
  imgPlaceholder: { backgroundColor: "#EEF2FF", alignItems: "center", justifyContent: "center" },
  typeBadge:      { position: "absolute", top: 10, left: 10, paddingHorizontal: wp(2.5), paddingVertical: hp(0.5), borderRadius: 50 },
  typeBadgeTxt:   { fontSize: rs(9.5), fontWeight: "800", color: "#fff", letterSpacing: 0.5 },
  photoCountBadge:{ position: "absolute", top: 10, right: 10, flexDirection: "row", alignItems: "center", gap: 3, backgroundColor: "rgba(0,0,0,0.5)", paddingHorizontal: wp(2), paddingVertical: hp(0.4), borderRadius: 50 },
  photoCountTxt:  { fontSize: rs(9.5), color: "#fff", fontWeight: "700" },
  priceBadge:     { position: "absolute", top: 8, left: 8, backgroundColor: INDIGO, paddingHorizontal: wp(2), paddingVertical: 2, borderRadius: 50 },
  priceBadgeTxt:  { fontSize: rs(9), fontWeight: "700", color: "#fff" },
  cardTitle:      { fontSize: rs(14), fontWeight: "700", color: "#1F2937", marginBottom: hp(0.4) },
  cardLocRow:     { flexDirection: "row", alignItems: "center", gap: wp(1), marginBottom: hp(0.6) },
  cardLoc:        { fontSize: rs(11), color: "#9CA3AF", flex: 1 },
  cardPrice:      { fontSize: rs(16), fontWeight: "800", color: INDIGO, marginBottom: hp(0.6) },
  cardPriceSub:   { fontSize: rs(11), fontWeight: "500", color: "#9CA3AF" },
  amenRow:        { flexDirection: "row", gap: wp(1.5), flexWrap: "wrap", marginBottom: hp(0.8) },
  amenChip:       { flexDirection: "row", alignItems: "center", gap: 3, backgroundColor: "#EEF2FF", paddingHorizontal: wp(2), paddingVertical: hp(0.3), borderRadius: 50 },
  amenChipTxt:    { fontSize: rs(9.5), color: INDIGO, fontWeight: "600" },
  cardFooter:     { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: hp(0.5) },
  actionsRow:     { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: hp(1) },
  activeBadge:     { backgroundColor: "#D1FAE5", paddingHorizontal: wp(2.5), paddingVertical: hp(0.3), borderRadius: 50 },
  activeBadgeTxt:  { fontSize: rs(10), fontWeight: "700", color: "#059669" },
  inactiveBadge:   { backgroundColor: "#FEE2E2" },
  inactiveBadgeTxt:{ color: "#DC2626" },
  iconBtns:       { flexDirection: "row", gap: wp(1.5) },
  actionBtn:      { alignItems: "center", justifyContent: "center" },

  // empty state
  emptyCard:    { backgroundColor: "#fff", borderRadius: 28, padding: wp(8), alignItems: "center", shadowColor: INDIGO, shadowOffset: { width: 0, height: 8 }, shadowOpacity: 0.09, shadowRadius: 20, elevation: 8, marginTop: hp(2) },
  emptyIconWrap:{ width: rs(96), height: rs(96), borderRadius: rs(28), alignItems: "center", justifyContent: "center", marginBottom: hp(2) },
  emptyTitle:   { fontSize: rs(20), fontWeight: "800", color: "#1F2937", marginBottom: hp(0.8) },
  emptySub:     { fontSize: rs(13), color: "#9CA3AF", textAlign: "center", lineHeight: rs(13) * 1.6, marginBottom: hp(3) },
  emptyBtn:     { flexDirection: "row", alignItems: "center", gap: wp(2), paddingHorizontal: wp(6), paddingVertical: hp(1.6), borderRadius: 50, shadowColor: GRAD_END, shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.35, shadowRadius: 10, elevation: 6 },
  emptyBtnTxt:  { color: "#fff", fontSize: rs(14), fontWeight: "700" },
});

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
const wp  = (p: number) => (W * p) / 100;
const hp  = (p: number) => (Dimensions.get("window").height * p) / 100;
const rs  = (n: number) => Math.round(n * Math.min(W / 375, 1.4));
const isTablet = W >= 768;

// ── Theme ─────────────────────────────────────────────────────────────────────
const INDIGO     = "#4F46E5";
const GRAD_START = "#38BDF8";
const GRAD_END   = "#6366F1";
const BG         = "#F5F6FA";

// ── Types ─────────────────────────────────────────────────────────────────────
type BookingStatus = "pending" | "confirmed" | "cancelled" | "completed";

type Booking = {
  id: string;
  property_id: string;
  host_id: string;
  client_id: string;
  client_name: string;
  client_email: string;
  check_in: string;
  check_out: string;
  guests: number;
  total_price: number;
  currency: string;
  status: BookingStatus;
  created_at: string;
  properties: {
    title: string;
    address: string;
    images: string[];
  } | null;
};

type FilterKey = "all" | BookingStatus;

// ── Status config ─────────────────────────────────────────────────────────────
const STATUS: Record<BookingStatus, { label: string; bg: string; color: string; icon: string }> = {
  pending:   { label: "Pending",   bg: "#FEF3C7", color: "#D97706", icon: "clock-outline"         },
  confirmed: { label: "Confirmed", bg: "#D1FAE5", color: "#059669", icon: "check-circle-outline"  },
  cancelled: { label: "Cancelled", bg: "#FEE2E2", color: "#DC2626", icon: "close-circle-outline"  },
  completed: { label: "Completed", bg: "#EEF2FF", color: "#4F46E5", icon: "flag-checkered"        },
};

// ── Helpers ───────────────────────────────────────────────────────────────────
const sym = (c: string) => c === "USD" ? "$" : c === "EUR" ? "€" : "DT ";

const fmtDate = (d: string) => {
  const dt = new Date(d);
  return dt.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
};

const nights = (ci: string, co: string) =>
  Math.max(1, Math.round((new Date(co).getTime() - new Date(ci).getTime()) / 86_400_000));

// ── Skeleton card ─────────────────────────────────────────────────────────────
function SkeletonCard({ pulse }: { pulse: Animated.Value }) {
  const bg = pulse.interpolate({ inputRange: [0, 1], outputRange: ["#F1F5F9", "#E2E8F0"] });
  return (
    <View style={SK.card}>
      <Animated.View style={[SK.img, { backgroundColor: bg }]} />
      <View style={SK.body}>
        <Animated.View style={[SK.line, { width: "60%", backgroundColor: bg }]} />
        <Animated.View style={[SK.line, { width: "40%", backgroundColor: bg, marginTop: 8 }]} />
        <Animated.View style={[SK.line, { width: "80%", backgroundColor: bg, marginTop: 8 }]} />
        <Animated.View style={[SK.line, { width: "30%", backgroundColor: bg, marginTop: 12 }]} />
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
export default function HostBookingsScreen() {
  const router = useRouter();
  const { user } = useAuth();
  const { t } = useLanguage();
  const insets = useSafeAreaInsets();

  const [bookings,   setBookings]   = useState<Booking[]>([]);
  const [loading,    setLoading]    = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [filter,     setFilter]     = useState<FilterKey>("all");
  const [updating,   setUpdating]   = useState<string | null>(null);

  const pulseAnim = useRef(new Animated.Value(0)).current;
  const slideAnim = useRef(new Animated.Value(28)).current;

  // Skeleton shimmer
  useEffect(() => {
    Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, { toValue: 1, duration: 700, useNativeDriver: false }),
        Animated.timing(pulseAnim, { toValue: 0, duration: 700, useNativeDriver: false }),
      ])
    ).start();
  }, [pulseAnim]);

  // ── Fetch ──────────────────────────────────────────────────────────────────
  const fetchBookings = useCallback(async () => {
    if (!user) return;
    try {
      const { data, error } = await supabase
        .from("bookings")
        .select("*, properties(title, address, images)")
        .eq("host_id", user.id)
        .order("created_at", { ascending: false });
      if (error) throw error;
      setBookings((data ?? []) as Booking[]);
      Animated.timing(slideAnim, { toValue: 0, duration: 380, useNativeDriver: true }).start();
    } catch (err: any) {
      Alert.alert(t("error_title") || "Error", err.message || t("failed_to_load_bookings") || "Failed to load bookings.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [user, slideAnim, t]);

  useEffect(() => { fetchBookings(); }, [fetchBookings]);
  const onRefresh = () => { setRefreshing(true); fetchBookings(); };

  // ── Update status ──────────────────────────────────────────────────────────
  const updateStatus = async (bookingId: string, newStatus: BookingStatus) => {
    setUpdating(bookingId);
    try {
      const { error } = await supabase
        .from("bookings")
        .update({ status: newStatus })
        .eq("id", bookingId);
      if (error) throw error;
      setBookings(p => p.map(b => b.id === bookingId ? { ...b, status: newStatus } : b));
    } catch (err: any) {
      Alert.alert(t("error_title") || "Error", err.message || "Failed to update booking.");
    } finally {
      setUpdating(null);
    }
  };

  const confirmAction = (title: string, msg: string, onConfirm: () => void, destructive = false) => {
    Alert.alert(title, msg, [
      { text: t("cancel") || "Cancel", style: "cancel" },
      { text: t("confirm") || "Confirm", style: destructive ? "destructive" : "default", onPress: onConfirm },
    ]);
  };

  // ── Filter ─────────────────────────────────────────────────────────────────
  const filtered = filter === "all" ? bookings : bookings.filter(b => b.status === filter);

  // ── Stats ──────────────────────────────────────────────────────────────────
  const stats = {
    total:     bookings.length,
    pending:   bookings.filter(b => b.status === "pending").length,
    confirmed: bookings.filter(b => b.status === "confirmed").length,
    earnings:  bookings.filter(b => b.status === "completed").reduce((s, b) => s + b.total_price, 0),
  };

  // ── Render card ────────────────────────────────────────────────────────────
  const renderCard = (booking: Booking) => {
    const st      = STATUS[booking.status];
    const prop    = booking.properties;
    const mainImg = prop?.images?.[0];
    const n       = nights(booking.check_in, booking.check_out);
    const isUp    = updating === booking.id;

    return (
      <Animated.View
        key={booking.id}
        style={{
          transform: [{ translateY: slideAnim }],
          opacity: slideAnim.interpolate({ inputRange: [0, 28], outputRange: [1, 0] }),
          width: isTablet ? (W - wp(9) * 2 - wp(3)) / 2 : W - wp(9),
        }}
      >
        <View style={[S.card, isUp && { opacity: 0.6 }]}>

          {/* ── Property image ── */}
          <View style={S.imgWrap}>
            {mainImg
              ? <Image source={{ uri: mainImg }} style={S.img} />
              : (
                <View style={[S.img, S.imgPlaceholder]}>
                  <MaterialCommunityIcons name="home-outline" size={rs(36)} color="#C4C4D4" />
                </View>
              )
            }
            {/* Status badge */}
            <View style={[S.statusBadge, { backgroundColor: st.bg }]}>
              <MaterialCommunityIcons name={st.icon as any} size={rs(11)} color={st.color} />
              <Text style={[S.statusTxt, { color: st.color }]}>
                {booking.status === "pending" ? t("pending_badge") : booking.status === "confirmed" ? t("confirmed_badge") : booking.status === "cancelled" ? t("cancelled_badge") : t("completed_badge")}
              </Text>
            </View>
          </View>

          {/* ── Card body ── */}
          <View style={S.body}>

            {/* Property title + location */}
            <Text style={S.propTitle} numberOfLines={1}>
              {prop?.title ?? t("unknown_property")}
            </Text>
            <View style={S.locRow}>
              <MaterialCommunityIcons name="map-marker-outline" size={rs(12)} color="#9CA3AF" />
              <Text style={S.locTxt} numberOfLines={1}>{prop?.address ?? "—"}</Text>
            </View>

            {/* Divider */}
            <View style={S.div} />

            {/* Booking details grid */}
            <View style={S.detailGrid}>
              <DetailCell icon="account-outline"    label={t("guest_detail")}    value={booking.client_name || "—"} />
              <DetailCell icon="calendar-arrow-right" label={t("check_in_detail")}  value={fmtDate(booking.check_in)} />
              <DetailCell icon="calendar-arrow-left"  label={t("check_out_detail")} value={fmtDate(booking.check_out)} />
              <DetailCell icon="weather-night"        label={n !== 1 ? t("nights_detail") : t("night_detail")} value={`${n}`} />
              <DetailCell icon="account-group-outline" label={booking.guests !== 1 ? t("guests_plural") : t("guest_singular")} value={`${booking.guests}`} />
            </View>

            {/* Total price */}
            <View style={S.priceRow}>
              <Text style={S.priceLbl}>{t("total_price_label")}</Text>
              <LinearGradient
                colors={[GRAD_START, GRAD_END]}
                start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }}
                style={S.priceGrad}
              >
                <Text style={S.priceAmt}>
                  {sym(booking.currency ?? "USD")}{booking.total_price?.toLocaleString()}
                </Text>
              </LinearGradient>
            </View>

            {/* ── Actions ── */}
            {booking.status === "pending" && (
              <View style={S.actions}>
                <TouchableOpacity
                  style={S.rejectBtn}
                  onPress={() => confirmAction(t("reject_booking_title"), t("reject_booking_msg"), () => updateStatus(booking.id, "cancelled"), true)}
                  disabled={isUp}
                  activeOpacity={0.8}
                >
                  {isUp
                    ? <ActivityIndicator size="small" color="#DC2626" />
                    : <Text style={S.rejectTxt}>{t("reject_booking_btn")}</Text>
                  }
                </TouchableOpacity>
                <TouchableOpacity
                  style={S.acceptBtnWrap}
                  onPress={() => confirmAction(t("accept_booking_title"), t("accept_booking_msg"), () => updateStatus(booking.id, "confirmed"))}
                  disabled={isUp}
                  activeOpacity={0.85}
                >
                  <LinearGradient colors={[GRAD_START, GRAD_END]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={S.acceptBtn}>
                    {isUp
                      ? <ActivityIndicator size="small" color="#fff" />
                      : (
                        <>
                          <MaterialCommunityIcons name="check" size={rs(14)} color="#fff" />
                          <Text style={S.acceptTxt}>{t("accept_booking_btn")}</Text>
                        </>
                      )
                    }
                  </LinearGradient>
                </TouchableOpacity>
              </View>
            )}

            {booking.status === "confirmed" && (
              <TouchableOpacity
                style={S.completeBtn}
                onPress={() => confirmAction(t("complete_booking_title"), t("complete_booking_msg"), () => updateStatus(booking.id, "completed"))}
                disabled={isUp}
                activeOpacity={0.8}
              >
                {isUp
                  ? <ActivityIndicator size="small" color={INDIGO} />
                  : (
                    <>
                      <MaterialCommunityIcons name="flag-checkered" size={rs(14)} color={INDIGO} />
                      <Text style={S.completeTxt}>{t("mark_completed_btn")}</Text>
                    </>
                  )
                }
              </TouchableOpacity>
            )}

          </View>
        </View>
      </Animated.View>
    );
  };

  // ── Render ─────────────────────────────────────────────────────────────────
  return (
    <View style={S.screen}>
      <ScrollView
        contentContainerStyle={S.scroll}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={INDIGO} />}
      >
        <View style={[S.inner, { paddingTop: insets.top + 16 }]}>

          {/* ── Home button ── */}
          <TouchableOpacity style={S.homeBtn} onPress={() => router.navigate("/(host)/dashboard" as any)} activeOpacity={0.7}>
            <View style={S.homeIcon}><MaterialCommunityIcons name="chevron-left" size={rs(20)} color={INDIGO} /></View>
            <Text style={S.homeBtnTxt}>Home</Text>
          </TouchableOpacity>

          {/* ── Page header ── */}
          <View style={S.pageHead}>
            <View style={S.pageTitleBlock}>
              <Text style={S.tagLine}>{t("host_dashboard_tag")}</Text>
              <Text style={S.pageTitle}>{t("my_bookings")}</Text>
              <Text style={S.pageSub}>{t("my_bookings_page_sub")}</Text>
            </View>
            <AppLogo size={rs(50)} />
          </View>

          {/* ── Stats row ── */}
          {!loading && bookings.length > 0 && (
            <View style={S.statsRow}>
              <StatChip icon="calendar-multiple" value={stats.total}     label={t("total_stat")}     color={INDIGO}    />
              <StatChip icon="clock-outline"      value={stats.pending}   label={t("pending_stat")}   color="#D97706"   />
              <StatChip icon="check-circle"       value={stats.confirmed} label={t("confirmed_stat")} color="#059669"   />
              <StatChip
                icon="cash-multiple"
                value={`${sym("TND")}${Math.round(stats.earnings)}`}
                label={t("earned_stat")}
                color="#F59E0B"
              />
            </View>
          )}

          {/* ── Filter pills ── */}
          {!loading && bookings.length > 0 && (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: hp(2) }}>
              <View style={S.filterRow}>
                {(["all", "pending", "confirmed", "cancelled", "completed"] as FilterKey[]).map(f => {
                  const on  = filter === f;
                  const cfg = f !== "all" ? STATUS[f as BookingStatus] : null;
                  return (
                    <TouchableOpacity
                      key={f}
                      style={[S.filterPill, on && S.filterPillOn]}
                      onPress={() => setFilter(f)}
                      activeOpacity={0.8}
                    >
                      {on && (
                        <LinearGradient
                          colors={cfg ? [cfg.bg, cfg.bg] : [GRAD_START, GRAD_END]}
                          start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }}
                          style={StyleSheet.absoluteFill}
                        />
                      )}
                      {cfg && on && (
                        <MaterialCommunityIcons name={cfg.icon as any} size={rs(11)} color={cfg.color} />
                      )}
                      <Text style={[
                        S.filterTxt,
                        on && { color: cfg ? cfg.color : "#fff", fontWeight: "700" },
                      ]}>
                        {f === "all" ? t("all_filter") : f === "pending" ? t("pending_badge") : f === "confirmed" ? t("confirmed_badge") : f === "cancelled" ? t("cancelled_badge") : t("completed_badge")}
                        {f !== "all" && bookings.filter(b => b.status === f).length > 0
                          ? ` (${bookings.filter(b => b.status === f).length})`
                          : ""}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </ScrollView>
          )}

          {/* ── Skeletons ── */}
          {loading && (
            <View style={S.grid}>
              {[0, 1, 2, 3].map(i => <SkeletonCard key={i} pulse={pulseAnim} />)}
            </View>
          )}

          {/* ── Empty state ── */}
          {!loading && filtered.length === 0 && (
            <View style={S.emptyCard}>
              <LinearGradient colors={["#EEF2FF", "#F0F9FF"]} style={S.emptyIconWrap}>
                <MaterialCommunityIcons name="calendar-blank-outline" size={rs(52)} color="#818CF8" />
              </LinearGradient>
              <Text style={S.emptyTitle}>{t("no_bookings_title")}</Text>
              <Text style={S.emptySub}>
                {filter === "all"
                  ? t("no_bookings_page_sub")
                  : t("no_filter_bookings_sub")
                }
              </Text>
              {filter !== "all" && (
                <TouchableOpacity onPress={() => setFilter("all")} activeOpacity={0.85}>
                  <LinearGradient colors={[GRAD_START, GRAD_END]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={S.emptyBtn}>
                    <Text style={S.emptyBtnTxt}>{t("show_all_bookings")}</Text>
                  </LinearGradient>
                </TouchableOpacity>
              )}
            </View>
          )}

          {/* ── Cards ── */}
          {!loading && filtered.length > 0 && (
            <View style={[S.grid, isTablet && S.gridTablet]}>
              {filtered.map(b => renderCard(b))}
            </View>
          )}

          <View style={{ height: hp(4) }} />
        </View>
      </ScrollView>
    </View>
  );
}

// ── Detail cell ───────────────────────────────────────────────────────────────
function DetailCell({ icon, label, value }: { icon: string; label: string; value: string }) {
  return (
    <View style={DC.cell}>
      <View style={DC.iconWrap}>
        <MaterialCommunityIcons name={icon as any} size={rs(13)} color="#818CF8" />
      </View>
      <View>
        <Text style={DC.label}>{label}</Text>
        <Text style={DC.value}>{value}</Text>
      </View>
    </View>
  );
}
const DC = StyleSheet.create({
  cell:    { flexDirection: "row", alignItems: "center", gap: wp(2), marginBottom: hp(0.9) },
  iconWrap:{ width: rs(26), height: rs(26), borderRadius: rs(8), backgroundColor: "#EEF2FF", alignItems: "center", justifyContent: "center" },
  label:   { fontSize: rs(9.5), color: "#9CA3AF", fontWeight: "600", textTransform: "uppercase", letterSpacing: 0.4 },
  value:   { fontSize: rs(12.5), color: "#1F2937", fontWeight: "600" },
});

// ── Stat chip ─────────────────────────────────────────────────────────────────
function StatChip({ icon, value, label, color }: { icon: string; value: any; label: string; color: string }) {
  return (
    <View style={[SC.chip, { borderColor: color + "30" }]}>
      <MaterialCommunityIcons name={icon as any} size={rs(16)} color={color} />
      <Text style={[SC.val, { color }]}>{value}</Text>
      <Text style={SC.lbl}>{label}</Text>
    </View>
  );
}
const SC = StyleSheet.create({
  chip: { flex: 1, alignItems: "center", backgroundColor: "#fff", borderRadius: 16, paddingVertical: hp(1.4), borderWidth: 1, shadowColor: "#000", shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.05, shadowRadius: 6, elevation: 2 },
  val:  { fontSize: rs(15), fontWeight: "800", marginTop: hp(0.2) },
  lbl:  { fontSize: rs(9.5), color: "#9CA3AF", fontWeight: "600", marginTop: hp(0.1) },
});

// ── Styles ────────────────────────────────────────────────────────────────────
const S = StyleSheet.create({
  screen: { flex: 1, backgroundColor: BG },
  scroll: { flexGrow: 1 },
  inner:  { paddingHorizontal: wp(4.5), paddingTop: hp(5), maxWidth: 960, alignSelf: "center", width: "100%" },

  // back
  backRow:  { flexDirection: "row", alignItems: "center", gap: wp(2), marginBottom: hp(2.5) },
  backIcon: { width: rs(30), height: rs(30), borderRadius: rs(10), backgroundColor: "#EEF2FF", alignItems: "center", justifyContent: "center" },
  backTxt:  { fontSize: rs(13), color: INDIGO, fontWeight: "600" },

  // header
  pageHead:       { flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between", marginBottom: hp(2.5) },
  pageTitleBlock: { flex: 1 },
  tagLine:        { fontSize: rs(10.5), fontWeight: "800", color: INDIGO, letterSpacing: 1.8, textTransform: "uppercase", marginBottom: hp(0.4) },
  pageTitle:      { fontSize: rs(26), fontWeight: "800", color: "#1F2937", letterSpacing: -0.4, marginBottom: hp(0.3) },
  pageSub:        { fontSize: rs(12.5), color: "#9CA3AF" },

  // stats
  statsRow: { flexDirection: "row", gap: wp(2), marginBottom: hp(2.2) },

  // filter
  filterRow:    { flexDirection: "row", gap: wp(2), paddingRight: wp(4.5) },
  filterPill:   { flexDirection: "row", alignItems: "center", gap: wp(1.2), paddingHorizontal: wp(3.5), paddingVertical: hp(0.75), borderRadius: 50, overflow: "hidden", backgroundColor: "#fff", borderWidth: 1, borderColor: "#E5E7EB" },
  filterPillOn: { borderColor: "transparent" },
  filterTxt:    { fontSize: rs(12), fontWeight: "600", color: "#9CA3AF" },

  // grid
  grid:       { gap: hp(2) },
  gridTablet: { flexDirection: "row", flexWrap: "wrap", gap: wp(3) },

  // card
  card: {
    backgroundColor: "#fff",
    borderRadius: 20,
    overflow: "hidden",
    shadowColor: INDIGO,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.08,
    shadowRadius: 18,
    elevation: 5,
  },

  // image
  imgWrap:      { position: "relative" },
  img:          { width: "100%", aspectRatio: 16 / 9, resizeMode: "cover" },
  imgPlaceholder:{ backgroundColor: "#EEF2FF", alignItems: "center", justifyContent: "center" },
  statusBadge:  { position: "absolute", top: 10, right: 10, flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: wp(2.5), paddingVertical: hp(0.5), borderRadius: 50 },
  statusTxt:    { fontSize: rs(10.5), fontWeight: "700" },

  // body
  body:      { padding: wp(4) },
  propTitle: { fontSize: rs(15.5), fontWeight: "800", color: "#1F2937", marginBottom: hp(0.4) },
  locRow:    { flexDirection: "row", alignItems: "center", gap: wp(1) },
  locTxt:    { fontSize: rs(11.5), color: "#9CA3AF", flex: 1 },
  div:       { height: 1, backgroundColor: "#F1F5F9", marginVertical: hp(1.5) },
  detailGrid:{ gap: 0 },

  // price
  priceRow:  { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: hp(1.2), marginBottom: hp(1.4) },
  priceLbl:  { fontSize: rs(12), color: "#9CA3AF", fontWeight: "600" },
  priceGrad: { borderRadius: 8, paddingHorizontal: wp(3), paddingVertical: hp(0.5) },
  priceAmt:  { fontSize: rs(18), fontWeight: "800", color: "#fff" },

  // actions
  actions:      { flexDirection: "row", gap: wp(2.5) },
  rejectBtn:    { flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", paddingVertical: hp(1.4), borderRadius: 50, borderWidth: 1.5, borderColor: "#FECACA", backgroundColor: "#FFF8F8" },
  rejectTxt:    { fontSize: rs(13.5), fontWeight: "700", color: "#DC2626" },
  acceptBtnWrap:{ flex: 1.4 },
  acceptBtn:    { flexDirection: "row", alignItems: "center", justifyContent: "center", paddingVertical: hp(1.4), borderRadius: 50, gap: wp(1.5) },
  acceptTxt:    { fontSize: rs(13.5), fontWeight: "700", color: "#fff" },
  completeBtn:  { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: wp(1.5), paddingVertical: hp(1.4), borderRadius: 50, borderWidth: 1.5, borderColor: "#C7D2FE", backgroundColor: "#EEF2FF" },
  completeTxt:  { fontSize: rs(13.5), fontWeight: "700", color: INDIGO },

  // empty
  emptyCard:    { backgroundColor: "#fff", borderRadius: 28, padding: wp(8), alignItems: "center", shadowColor: INDIGO, shadowOffset: { width: 0, height: 8 }, shadowOpacity: 0.09, shadowRadius: 20, elevation: 8, marginTop: hp(2) },
  emptyIconWrap:{ width: rs(96), height: rs(96), borderRadius: rs(28), alignItems: "center", justifyContent: "center", marginBottom: hp(2) },
  emptyTitle:   { fontSize: rs(20), fontWeight: "800", color: "#1F2937", marginBottom: hp(0.8) },
  emptySub:     { fontSize: rs(13), color: "#9CA3AF", textAlign: "center", lineHeight: rs(13) * 1.6, marginBottom: hp(3) },
  emptyBtn:     { flexDirection: "row", alignItems: "center", gap: wp(2), paddingHorizontal: wp(6), paddingVertical: hp(1.6), borderRadius: 50, shadowColor: GRAD_END, shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.35, shadowRadius: 10, elevation: 6 },
  emptyBtnTxt:  { color: "#fff", fontSize: rs(14), fontWeight: "700" },

  // ── Home button
  homeBtn:    { flexDirection: "row", alignItems: "center", gap: wp(2), marginBottom: hp(2) },
  homeIcon:   { width: rs(32), height: rs(32), borderRadius: rs(10), backgroundColor: "#EEF2FF", alignItems: "center", justifyContent: "center" },
  homeBtnTxt: { fontSize: rs(13), color: INDIGO, fontWeight: "600" },
});

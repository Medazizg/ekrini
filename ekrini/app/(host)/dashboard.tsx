import { useEffect, useState, useCallback } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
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

// ── Theme ─────────────────────────────────────────────────────────────────────
const INDIGO     = "#4F46E5";
const GRAD_START = "#38BDF8";
const GRAD_END   = "#6366F1";
const BG         = "#F5F6FA";

// ── Types ─────────────────────────────────────────────────────────────────────
type Stats = {
  activeListings: number;
  pendingBookings: number;
  totalEarnings: number;
  currency: string;
};

// ── Helpers ───────────────────────────────────────────────────────────────────
function getInitials(name: string) {
  return name.split(" ").map(p => p[0]?.toUpperCase()).slice(0, 2).join("");
}

// ─────────────────────────────────────────────────────────────────────────────
export default function HostDashboard() {
  const router = useRouter();
  const { user } = useAuth();
  const { t } = useLanguage();
  const insets = useSafeAreaInsets();

  const role = user?.user_metadata?.role as string | undefined;

  // ── Role guard: redirect non-hosts away ───────────────────────────────────
  useEffect(() => {
    if (user && role && role !== "host") {
      router.replace("/(client)/home" as any);
    }
  }, [user, role, router]);

  const [stats,      setStats]      = useState<Stats>({ activeListings: 0, pendingBookings: 0, totalEarnings: 0, currency: "TND" });
  const [loading,    setLoading]    = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // ── Fetch stats ────────────────────────────────────────────────────────────
  const fetchStats = useCallback(async () => {
    if (!user) { setLoading(false); return; }
    try {
      const [
        { count: activeCount },
        { count: pendingCount },
        { data: earningsData },
      ] = await Promise.all([
        supabase
          .from("properties")
          .select("id", { count: "exact", head: true })
          .eq("user_id", user.id)
          .neq("is_active", false),
        supabase
          .from("bookings")
          .select("id", { count: "exact", head: true })
          .eq("host_id", user.id)
          .eq("status", "pending"),
        supabase
          .from("bookings")
          .select("total_price, currency")
          .eq("host_id", user.id)
          .eq("status", "confirmed"),
      ]);

      const total = earningsData?.reduce((s, b) => s + (b.total_price ?? 0), 0) ?? 0;
      const currency = earningsData?.[0]?.currency ?? "TND";

      setStats({
        activeListings: activeCount ?? 0,
        pendingBookings: pendingCount ?? 0,
        totalEarnings: total,
        currency,
      });
    } catch {}
    finally { setLoading(false); setRefreshing(false); }
  }, [user]);

  useEffect(() => { fetchStats(); }, [fetchStats]);

  const onRefresh = () => { setRefreshing(true); fetchStats(); };

  // ── Derived ────────────────────────────────────────────────────────────────
  const displayName  = user?.user_metadata?.full_name || "Host";
  const displayEmail = user?.email || "";
  const initials     = getInitials(displayName);

  const sym = (c: string) => c === "USD" ? "$" : c === "EUR" ? "€" : "TND ";

  // ── Quick action items ─────────────────────────────────────────────────────
  const quickActions = [
    { icon: "plus-circle-outline",   label: t("add_property"), color: INDIGO,    bg: "#EEF2FF", onPress: () => router.push("/(host)/add-listing-type" as any) },
    { icon: "home-city-outline",     label: t("my_listings"),  color: "#0EA5E9", bg: "#F0F9FF", onPress: () => router.push("/(host)/listings" as any) },
    { icon: "calendar-check-outline",label: t("bookings"),     color: "#10B981", bg: "#ECFDF5", onPress: () => router.push("/(host)/bookings" as any) },
    { icon: "message-outline",       label: t("messages"),     color: "#F59E0B", bg: "#FFFBEB", onPress: () => router.push("/(host)/messages" as any) },
  ];

  // ── Dashboard rows ─────────────────────────────────────────────────────────
  const dashRows = [
    {
      icon: "home-city-outline",
      label: t("active_listings"),
      value: loading ? "—" : String(stats.activeListings),
      color: INDIGO,
      bg: "#EEF2FF",
      onPress: () => router.push("/(host)/listings" as any),
    },
    {
      icon: "calendar-clock-outline",
      label: t("pending_bookings"),
      value: loading ? "—" : String(stats.pendingBookings),
      color: "#F59E0B",
      bg: "#FFFBEB",
      onPress: () => router.push("/(host)/bookings" as any),
    },
    {
      icon: "cash-multiple",
      label: t("total_earnings"),
      value: loading ? "—" : `${sym(stats.currency)}${stats.totalEarnings.toLocaleString()}`,
      color: "#10B981",
      bg: "#ECFDF5",
      onPress: undefined,
    },
  ];

  // ── Render ─────────────────────────────────────────────────────────────────
  return (
    <View style={S.screen}>
      <ScrollView
        contentContainerStyle={S.scroll}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={GRAD_START} />}
      >
        {/* ── Gradient header ── */}
        <LinearGradient
          colors={[GRAD_START, GRAD_END]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={[S.header, { paddingTop: insets.top + 20 }]}
        >
          {/* Top row: welcome + icons */}
          <View style={S.headerTop}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: rs(10) }}>
              <AppLogo size={rs(48)} />
              <View>
                <Text style={S.welcomeLabel}>{t("welcome_back_home")}</Text>
                <Text style={S.welcomeName} numberOfLines={1}>{displayName}</Text>
              </View>
            </View>
            <View style={S.headerIcons}>
              <TouchableOpacity
                style={S.headerIconBtn}
                onPress={() => router.push("/(host)/notifications" as any)}
                activeOpacity={0.8}
              >
                <MaterialCommunityIcons name="bell-outline" size={rs(20)} color="#fff" />
              </TouchableOpacity>
              <TouchableOpacity
                style={S.headerIconBtn}
                onPress={() => router.push("/(host)/settings" as any)}
                activeOpacity={0.8}
              >
                <MaterialCommunityIcons name="cog-outline" size={rs(20)} color="#fff" />
              </TouchableOpacity>
            </View>
          </View>

          {/* Account card */}
          <View style={S.accountCard}>
            <View style={S.accountAvatarWrap}>
              <Text style={S.accountAvatarTxt}>{initials}</Text>
            </View>
            <View style={S.accountInfo}>
              <Text style={S.accountName} numberOfLines={1}>{displayName}</Text>
              <Text style={S.accountEmail} numberOfLines={1}>{displayEmail}</Text>
            </View>
            <View style={S.activeBadge}>
              <View style={S.activeDot} />
              <Text style={S.activeTxt}>{t("active")}</Text>
            </View>
          </View>
        </LinearGradient>

        {/* ── Body ── */}
        <View style={S.body}>

          {/* ── Quick actions ── */}
          <Text style={S.sectionTitle}>{t("quick_actions")}</Text>
          <View style={S.quickRow}>
            {quickActions.map((item) => (
              <TouchableOpacity
                key={item.label}
                style={[S.quickItem, { backgroundColor: item.bg }]}
                onPress={item.onPress}
                activeOpacity={0.75}
              >
                <View style={[S.quickIconWrap, { backgroundColor: item.color + "20" }]}>
                  <MaterialCommunityIcons name={item.icon as any} size={rs(22)} color={item.color} />
                </View>
                <Text style={[S.quickLabel, { color: item.color }]}>{item.label}</Text>
              </TouchableOpacity>
            ))}
          </View>

          {/* ── Dashboard stats ── */}
          <Text style={S.sectionTitle}>{t("your_dashboard")}</Text>
          <View style={S.dashCard}>
            {dashRows.map((row, idx) => (
              <View key={row.label}>
                <TouchableOpacity
                  style={S.dashRow}
                  onPress={row.onPress}
                  disabled={!row.onPress}
                  activeOpacity={row.onPress ? 0.7 : 1}
                >
                  <View style={[S.dashIconWrap, { backgroundColor: row.bg }]}>
                    <MaterialCommunityIcons name={row.icon as any} size={rs(18)} color={row.color} />
                  </View>
                  <View style={S.dashRowBody}>
                    <Text style={S.dashLabel}>{row.label}</Text>
                    {loading
                      ? <ActivityIndicator size="small" color={row.color} style={{ alignSelf: "flex-start" }} />
                      : <Text style={[S.dashValue, { color: row.color }]}>{row.value}</Text>
                    }
                  </View>
                  {row.onPress && (
                    <MaterialCommunityIcons name="chevron-right" size={rs(20)} color="#D1D5DB" />
                  )}
                </TouchableOpacity>
                {idx < dashRows.length - 1 && <View style={S.divider} />}
              </View>
            ))}
          </View>

          <View style={{ height: hp(4) }} />
        </View>
      </ScrollView>
    </View>
  );
}

// ── Styles ────────────────────────────────────────────────────────────────────
const S = StyleSheet.create({
  screen: { flex: 1, backgroundColor: BG },
  scroll: { flexGrow: 1 },

  // ── Header gradient
  header: {
    paddingHorizontal: wp(5),
    paddingBottom: hp(3.5),
  },
  headerTop: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    marginBottom: hp(2.5),
  },
  welcomeLabel: { fontSize: rs(13), color: "rgba(255,255,255,0.8)", fontWeight: "500" },
  welcomeName:  { fontSize: rs(22), color: "#fff", fontWeight: "800", maxWidth: wp(55) },

  headerIcons:  { flexDirection: "row", gap: wp(2), marginTop: hp(0.5) },
  headerIconBtn: {
    width: rs(38),
    height: rs(38),
    borderRadius: rs(12),
    backgroundColor: "rgba(255,255,255,0.2)",
    alignItems: "center",
    justifyContent: "center",
  },

  // Account card inside header
  accountCard: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "rgba(255,255,255,0.18)",
    borderRadius: 18,
    padding: wp(4),
    gap: wp(3),
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.3)",
  },
  accountAvatarWrap: {
    width: rs(44),
    height: rs(44),
    borderRadius: rs(14),
    backgroundColor: "rgba(255,255,255,0.3)",
    alignItems: "center",
    justifyContent: "center",
  },
  accountAvatarTxt: { fontSize: rs(16), fontWeight: "800", color: "#fff" },
  accountInfo: { flex: 1 },
  accountName:  { fontSize: rs(15), fontWeight: "700", color: "#fff", marginBottom: 2 },
  accountEmail: { fontSize: rs(11.5), color: "rgba(255,255,255,0.75)", fontWeight: "400" },
  activeBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    backgroundColor: "rgba(255,255,255,0.25)",
    paddingHorizontal: wp(2.5),
    paddingVertical: hp(0.5),
    borderRadius: 50,
  },
  activeDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: "#4ADE80" },
  activeTxt: { fontSize: rs(11), fontWeight: "700", color: "#fff" },

  // ── Body
  body: { paddingHorizontal: wp(4.5), paddingTop: hp(2.5), maxWidth: 900, alignSelf: "center", width: "100%" },

  sectionTitle: {
    fontSize: rs(11),
    fontWeight: "800",
    color: "#9CA3AF",
    letterSpacing: 1.5,
    textTransform: "uppercase",
    marginBottom: hp(1.5),
    marginLeft: wp(0.5),
  },

  // ── Quick actions
  quickRow: {
    flexDirection: "row",
    gap: wp(3),
    marginBottom: hp(3),
  },
  quickItem: {
    flex: 1,
    alignItems: "center",
    paddingVertical: hp(2),
    borderRadius: 18,
    gap: hp(0.8),
  },
  quickIconWrap: {
    width: rs(46),
    height: rs(46),
    borderRadius: rs(14),
    alignItems: "center",
    justifyContent: "center",
  },
  quickLabel: {
    fontSize: rs(10),
    fontWeight: "700",
    textAlign: "center",
  },

  // ── Dashboard rows
  dashCard: {
    backgroundColor: "#fff",
    borderRadius: 20,
    overflow: "hidden",
    shadowColor: INDIGO,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.06,
    shadowRadius: 12,
    elevation: 3,
    marginBottom: hp(2.5),
  },
  dashRow: {
    flexDirection: "row",
    alignItems: "center",
    padding: wp(4),
    gap: wp(3),
  },
  dashIconWrap: {
    width: rs(40),
    height: rs(40),
    borderRadius: rs(12),
    alignItems: "center",
    justifyContent: "center",
  },
  dashRowBody: { flex: 1 },
  dashLabel: {
    fontSize: rs(12),
    color: "#6B7280",
    fontWeight: "500",
    marginBottom: 3,
  },
  dashValue: {
    fontSize: rs(18),
    fontWeight: "800",
  },
  divider: {
    height: 1,
    backgroundColor: "#F1F5F9",
    marginHorizontal: wp(4),
  },
});

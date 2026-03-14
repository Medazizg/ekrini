import { useEffect, useState, useCallback } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  RefreshControl,
  Dimensions,
  Alert,
} from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import AppLogo from "@/src/components/AppLogo";
import { supabase } from "@/src/services/supabase";
import { useAuth } from "@/src/features/auth/AuthContext";

const { width: W } = Dimensions.get("window");
const wp = (p: number) => (W * p) / 100;
const hp = (p: number) => (Dimensions.get("window").height * p) / 100;
const rs = (n: number) => Math.round(n * Math.min(W / 375, 1.4));

const INDIGO      = "#4F46E5";
const GRAD_START  = "#38BDF8";
const GRAD_END    = "#6366F1";
const BG          = "#F5F6FA";

type Stats = {
  totalClients: number;
  totalHosts: number;
  totalProperties: number;
  activeProperties: number;
  newToday: number;
};

type RecentUser = {
  id: string;
  full_name: string;
  email: string;
  role: string;
  created_at: string;
};

export default function OwnerDashboard() {
  const router = useRouter();
  const { user, signOut } = useAuth();

  const [stats, setStats]           = useState<Stats>({ totalClients: 0, totalHosts: 0, totalProperties: 0, activeProperties: 0, newToday: 0 });
  const [recentUsers, setRecentUsers] = useState<RecentUser[]>([]);
  const [loading, setLoading]       = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const fetchData = useCallback(async () => {
    try {
      const today = new Date();
      today.setHours(0, 0, 0, 0);

      const [clientsRes, hostsRes, propsRes, todayRes, recentRes] = await Promise.all([
        supabase.from("profiles").select("id", { count: "exact", head: true }).eq("role", "client"),
        supabase.from("profiles").select("id", { count: "exact", head: true }).eq("role", "host"),
        supabase.from("properties").select("id", { count: "exact", head: true }),
        supabase.from("profiles").select("id", { count: "exact", head: true }).gte("created_at", today.toISOString()),
        supabase.from("profiles").select("id, full_name, email, role, created_at").neq("role", "owner").order("created_at", { ascending: false }).limit(5),
      ]);

      const activeRes = await supabase
        .from("properties")
        .select("id", { count: "exact", head: true })
        .eq("is_active", true);

      setStats({
        totalClients:     clientsRes.count ?? 0,
        totalHosts:       hostsRes.count ?? 0,
        totalProperties:  propsRes.count ?? 0,
        activeProperties: activeRes.count ?? 0,
        newToday:         todayRes.count ?? 0,
      });
      setRecentUsers((recentRes.data as RecentUser[]) ?? []);
    } catch (err: any) {
      Alert.alert("Error", err.message || "Failed to load data.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => { fetchData(); }, [fetchData]);
  const onRefresh = () => { setRefreshing(true); fetchData(); };

  const handleSignOut = () => {
    Alert.alert("Sign Out", "Are you sure you want to sign out?", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Sign Out",
        style: "destructive",
        onPress: async () => {
          await signOut();
          router.replace("/(auth)/login" as any);
        },
      },
    ]);
  };

  const ownerName = user?.user_metadata?.full_name ?? "Owner";
  const initials  = ownerName.split(" ").map((w: string) => w[0]).join("").toUpperCase().slice(0, 2);

  return (
    <View style={S.screen}>
      <ScrollView
        contentContainerStyle={S.scroll}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={INDIGO} />}
      >
        {/* ── Header ── */}
        <LinearGradient colors={[GRAD_START, GRAD_END]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={S.header}>
          <View style={S.headerTop}>
            {/* Left icon */}
            <TouchableOpacity style={S.headerIconBtn} activeOpacity={0.8}>
              <MaterialCommunityIcons name="bell-outline" size={rs(22)} color="#fff" />
            </TouchableOpacity>

            {/* Center logo */}
            <AppLogo size={rs(48)} />

            {/* Right 2 icons */}
            <View style={S.headerRight}>
              <View style={S.avatar}>
                <Text style={S.avatarTxt}>{initials}</Text>
              </View>
              <TouchableOpacity onPress={handleSignOut} style={S.signOutBtn} activeOpacity={0.8}>
                <MaterialCommunityIcons name="logout" size={rs(18)} color="#fff" />
              </TouchableOpacity>
            </View>
          </View>
          {stats.newToday > 0 && (
            <View style={S.todayBadge}>
              <MaterialCommunityIcons name="account-plus-outline" size={rs(13)} color="#fff" />
              <Text style={S.todayBadgeTxt}>{stats.newToday} new user{stats.newToday > 1 ? "s" : ""} today</Text>
            </View>
          )}
        </LinearGradient>

        <View style={S.inner}>

          {/* ── Stat cards ── */}
          <Text style={S.sectionTitle}>Platform Overview</Text>
          <View style={S.statsGrid}>
            <StatCard icon="account-outline"      label="Clients"     value={stats.totalClients}     color="#4F46E5" bg="#EEF2FF" onPress={() => router.push("/(admin)/users" as any)} />
            <StatCard icon="home-account"          label="Hosts"       value={stats.totalHosts}       color="#0EA5E9" bg="#F0F9FF" onPress={() => router.push("/(admin)/hosts" as any)} />
            <StatCard icon="home-city-outline"     label="Properties"  value={stats.totalProperties}  color="#10B981" bg="#ECFDF5" />
            <StatCard icon="check-circle-outline"  label="Active"      value={stats.activeProperties} color="#F59E0B" bg="#FFFBEB" />
          </View>

          {/* ── Quick actions ── */}
          <Text style={S.sectionTitle}>Quick Access</Text>
          <View style={S.actionsRow}>
            <QuickBtn icon="account-group-outline" label="All Clients"    color={INDIGO}    onPress={() => router.push("/(admin)/users" as any)} />
            <QuickBtn icon="home-account"           label="All Hosts"      color="#0EA5E9"   onPress={() => router.push("/(admin)/hosts" as any)} />
            <QuickBtn icon="chart-bar"              label="Reports"        color="#10B981"   onPress={() => router.push("/(admin)/reports" as any)} />
            <QuickBtn icon="cash-multiple"          label="Payments"       color="#F59E0B"   onPress={() => router.push("/(admin)/payments" as any)} />
            <QuickBtn icon="message-text-outline"   label="Support"        color="#8B5CF6"   onPress={() => router.push("/(admin)/support" as any)} />
          </View>

          {/* ── Recent registrations ── */}
          <Text style={S.sectionTitle}>Recent Registrations</Text>
          {loading ? (
            <View style={S.loadingCard}>
              <Text style={S.loadingTxt}>Loading...</Text>
            </View>
          ) : recentUsers.length === 0 ? (
            <View style={S.emptyCard}>
              <MaterialCommunityIcons name="account-clock-outline" size={rs(40)} color="#C4C4D4" />
              <Text style={S.emptyTxt}>No users yet</Text>
            </View>
          ) : (
            <View style={S.listCard}>
              {recentUsers.map((u, i) => (
                <View key={u.id} style={[S.userRow, i < recentUsers.length - 1 && S.userRowBorder]}>
                  <View style={[S.userAvatar, { backgroundColor: u.role === "host" ? "#EEF2FF" : "#F0F9FF" }]}>
                    <Text style={[S.userAvatarTxt, { color: u.role === "host" ? INDIGO : "#0EA5E9" }]}>
                      {(u.full_name ?? "?").charAt(0).toUpperCase()}
                    </Text>
                  </View>
                  <View style={S.userInfo}>
                    <Text style={S.userName} numberOfLines={1}>{u.full_name ?? "—"}</Text>
                    <Text style={S.userEmail} numberOfLines={1}>{u.email ?? "—"}</Text>
                  </View>
                  <View style={[S.roleBadge, { backgroundColor: u.role === "host" ? "#EEF2FF" : "#F0F9FF" }]}>
                    <Text style={[S.roleTxt, { color: u.role === "host" ? INDIGO : "#0EA5E9" }]}>
                      {u.role === "host" ? "Host" : "Client"}
                    </Text>
                  </View>
                </View>
              ))}
            </View>
          )}

          <View style={{ height: hp(3) }} />
        </View>
      </ScrollView>
    </View>
  );
}

function StatCard({ icon, label, value, color, bg, onPress }: { icon: string; label: string; value: number; color: string; bg: string; onPress?: () => void }) {
  return (
    <TouchableOpacity style={[S.statCard, { borderColor: color + "20" }]} onPress={onPress} activeOpacity={onPress ? 0.8 : 1}>
      <View style={[S.statIcon, { backgroundColor: bg }]}>
        <MaterialCommunityIcons name={icon as any} size={rs(22)} color={color} />
      </View>
      <Text style={[S.statVal, { color }]}>{value}</Text>
      <Text style={S.statLabel}>{label}</Text>
    </TouchableOpacity>
  );
}

function QuickBtn({ icon, label, color, onPress }: { icon: string; label: string; color: string; onPress: () => void }) {
  return (
    <TouchableOpacity style={S.quickBtn} onPress={onPress} activeOpacity={0.8}>
      <View style={[S.quickIcon, { backgroundColor: color + "15" }]}>
        <MaterialCommunityIcons name={icon as any} size={rs(22)} color={color} />
      </View>
      <Text style={S.quickLabel} numberOfLines={1}>{label}</Text>
    </TouchableOpacity>
  );
}

const S = StyleSheet.create({
  screen: { flex: 1, backgroundColor: BG },
  scroll: { flexGrow: 1 },
  inner:  { paddingHorizontal: wp(4.5), paddingTop: hp(2.5) },

  header: {
    paddingHorizontal: wp(5),
    paddingTop: hp(6),
    paddingBottom: hp(3),
    borderBottomLeftRadius: 28,
    borderBottomRightRadius: 28,
  },
  headerTop:    { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  headerIconBtn:{ width: rs(38), height: rs(38), borderRadius: rs(19), backgroundColor: "rgba(255,255,255,0.2)", alignItems: "center", justifyContent: "center" },
  headerRight:  { flexDirection: "row", alignItems: "center", gap: wp(2.5) },
  avatar:       { width: rs(42), height: rs(42), borderRadius: rs(21), backgroundColor: "rgba(255,255,255,0.25)", alignItems: "center", justifyContent: "center" },
  avatarTxt:    { fontSize: rs(16), fontWeight: "800", color: "#fff" },
  signOutBtn:   { width: rs(36), height: rs(36), borderRadius: rs(18), backgroundColor: "rgba(255,255,255,0.2)", alignItems: "center", justifyContent: "center" },
  todayBadge:   { flexDirection: "row", alignItems: "center", gap: wp(1.5), marginTop: hp(1.5), backgroundColor: "rgba(255,255,255,0.2)", alignSelf: "flex-start", paddingHorizontal: wp(3), paddingVertical: hp(0.6), borderRadius: 50 },
  todayBadgeTxt:{ fontSize: rs(11), color: "#fff", fontWeight: "700" },

  sectionTitle: { fontSize: rs(14), fontWeight: "700", color: "#374151", marginBottom: hp(1.5), marginTop: hp(2) },

  statsGrid: { flexDirection: "row", flexWrap: "wrap", gap: wp(3) },
  statCard:  { width: (W - wp(9) - wp(3)) / 2, backgroundColor: "#fff", borderRadius: 20, padding: wp(4), alignItems: "center", borderWidth: 1, shadowColor: "#000", shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.05, shadowRadius: 8, elevation: 3 },
  statIcon:  { width: rs(48), height: rs(48), borderRadius: rs(14), alignItems: "center", justifyContent: "center", marginBottom: hp(1) },
  statVal:   { fontSize: rs(26), fontWeight: "800" },
  statLabel: { fontSize: rs(11), color: "#9CA3AF", fontWeight: "600", marginTop: hp(0.3) },

  actionsRow: { flexDirection: "row", flexWrap: "wrap", gap: wp(2.5) },
  quickBtn:   { alignItems: "center", width: (W - wp(9) - wp(10)) / 5, minWidth: rs(58) },
  quickIcon:  { width: rs(50), height: rs(50), borderRadius: rs(15), alignItems: "center", justifyContent: "center", marginBottom: hp(0.8) },
  quickLabel: { fontSize: rs(10), color: "#374151", fontWeight: "600", textAlign: "center" },

  listCard: { backgroundColor: "#fff", borderRadius: 20, overflow: "hidden", shadowColor: "#000", shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.05, shadowRadius: 8, elevation: 3 },
  userRow:  { flexDirection: "row", alignItems: "center", paddingHorizontal: wp(4), paddingVertical: hp(1.5), gap: wp(3) },
  userRowBorder: { borderBottomWidth: 1, borderBottomColor: "#F1F5F9" },
  userAvatar:    { width: rs(38), height: rs(38), borderRadius: rs(19), alignItems: "center", justifyContent: "center" },
  userAvatarTxt: { fontSize: rs(16), fontWeight: "800" },
  userInfo:      { flex: 1 },
  userName:      { fontSize: rs(13.5), fontWeight: "700", color: "#1F2937" },
  userEmail:     { fontSize: rs(11.5), color: "#9CA3AF", marginTop: hp(0.2) },
  roleBadge:     { paddingHorizontal: wp(2.5), paddingVertical: hp(0.4), borderRadius: 50 },
  roleTxt:       { fontSize: rs(10.5), fontWeight: "700" },

  loadingCard: { backgroundColor: "#fff", borderRadius: 20, padding: wp(8), alignItems: "center" },
  loadingTxt:  { color: "#9CA3AF", fontSize: rs(13) },
  emptyCard:   { backgroundColor: "#fff", borderRadius: 20, padding: wp(8), alignItems: "center", gap: wp(2) },
  emptyTxt:    { color: "#9CA3AF", fontSize: rs(13) },
});

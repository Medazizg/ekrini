import { useEffect, useState, useCallback } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  RefreshControl,
  Dimensions,
  Alert,
} from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { supabase } from "@/src/services/supabase";
import AppLogo from "@/src/components/AppLogo";

const { width: W } = Dimensions.get("window");
const wp = (p: number) => (W * p) / 100;
const hp = (p: number) => (Dimensions.get("window").height * p) / 100;
const rs = (n: number) => Math.round(n * Math.min(W / 375, 1.4));

const INDIGO     = "#4F46E5";
const GRAD_START = "#38BDF8";
const GRAD_END   = "#6366F1";
const GREEN      = "#10B981";
const AMBER      = "#F59E0B";
const BG         = "#F5F6FA";

type MonthData = { month: string; clients: number; hosts: number; properties: number };
type TopHost   = { full_name: string; email: string; property_count: number };

export default function ReportsScreen() {
  const [totalClients,    setTotalClients]    = useState(0);
  const [totalHosts,      setTotalHosts]      = useState(0);
  const [totalProperties, setTotalProperties] = useState(0);
  const [activeProperties,setActiveProperties]= useState(0);
  const [monthlyData,     setMonthlyData]     = useState<MonthData[]>([]);
  const [topHosts,        setTopHosts]        = useState<TopHost[]>([]);
  const [loading,         setLoading]         = useState(true);
  const [refreshing,      setRefreshing]      = useState(false);

  const fetchReports = useCallback(async () => {
    try {
      const [clientsRes, hostsRes, propsRes, activeRes, allProfilesRes, allPropsRes] = await Promise.all([
        supabase.from("profiles").select("id", { count: "exact", head: true }).eq("role", "client"),
        supabase.from("profiles").select("id", { count: "exact", head: true }).eq("role", "host"),
        supabase.from("properties").select("id", { count: "exact", head: true }),
        supabase.from("properties").select("id", { count: "exact", head: true }).eq("is_active", true),
        supabase.from("profiles").select("id, role, created_at").neq("role", "owner"),
        supabase.from("properties").select("id, user_id, created_at"),
      ]);

      setTotalClients(clientsRes.count ?? 0);
      setTotalHosts(hostsRes.count ?? 0);
      setTotalProperties(propsRes.count ?? 0);
      setActiveProperties(activeRes.count ?? 0);

      // Build last-6-months data
      const profiles  = (allProfilesRes.data ?? []) as any[];
      const props     = (allPropsRes.data ?? []) as any[];
      const months: MonthData[] = [];
      for (let i = 5; i >= 0; i--) {
        const d     = new Date();
        d.setDate(1);
        d.setMonth(d.getMonth() - i);
        const start = new Date(d.getFullYear(), d.getMonth(), 1);
        const end   = new Date(d.getFullYear(), d.getMonth() + 1, 0, 23, 59, 59);
        const label = d.toLocaleString("en", { month: "short" });

        const inRange = (iso: string) => { const t = new Date(iso); return t >= start && t <= end; };
        months.push({
          month:      label,
          clients:    profiles.filter(p => p.role === "client" && inRange(p.created_at)).length,
          hosts:      profiles.filter(p => p.role === "host"   && inRange(p.created_at)).length,
          properties: props.filter(p => inRange(p.created_at)).length,
        });
      }
      setMonthlyData(months);

      // Top hosts by property count
      const hostProfiles = profiles.filter(p => p.role === "host");
      const withCounts = await Promise.all(
        hostProfiles.slice(0, 20).map(async (h) => {
          const { count } = await supabase
            .from("properties")
            .select("id", { count: "exact", head: true })
            .eq("user_id", h.id);
          return { ...h, property_count: count ?? 0 };
        })
      );
      const sorted = withCounts.sort((a, b) => b.property_count - a.property_count).slice(0, 5);
      setTopHosts(sorted as TopHost[]);
    } catch (err: any) {
      Alert.alert("Error", err.message || "Failed to load reports.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => { fetchReports(); }, [fetchReports]);
  const onRefresh = () => { setRefreshing(true); fetchReports(); };

  const maxClients    = Math.max(...monthlyData.map(m => m.clients), 1);
  const maxProperties = Math.max(...monthlyData.map(m => m.properties), 1);
  const CHART_H       = hp(14);

  return (
    <View style={S.screen}>
      <ScrollView
        contentContainerStyle={S.scroll}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={INDIGO} />}
      >
        {/* ── Header ── */}
        <LinearGradient colors={[GRAD_START, GRAD_END]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={S.header}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: rs(12) }}>
            <AppLogo size={rs(48)} />
            <View>
              <Text style={S.headerTitle}>Reports</Text>
              <Text style={S.headerSub}>Platform analytics overview</Text>
            </View>
          </View>
        </LinearGradient>

        <View style={S.inner}>
          {/* ── KPI cards ── */}
          <Text style={S.sectionTitle}>Key Numbers</Text>
          <View style={S.kpiRow}>
            <KpiCard icon="account-outline"    value={totalClients}     label="Clients"          color={INDIGO}   />
            <KpiCard icon="home-account"        value={totalHosts}       label="Hosts"             color="#0EA5E9"  />
          </View>
          <View style={S.kpiRow}>
            <KpiCard icon="home-city-outline"  value={totalProperties}   label="Total Properties"  color={GREEN}    />
            <KpiCard icon="check-circle-outline"value={activeProperties} label="Active Listings"   color={AMBER}    />
          </View>

          {/* ── Monthly new registrations chart ── */}
          <Text style={S.sectionTitle}>New Registrations (Last 6 Months)</Text>
          {loading ? (
            <View style={S.loadingCard}><Text style={S.loadingTxt}>Loading chart...</Text></View>
          ) : (
            <View style={S.chartCard}>
              <View style={[S.chart, { height: CHART_H }]}>
                {monthlyData.map((m, i) => {
                  const clientH  = (m.clients    / maxClients)    * CHART_H * 0.9;
                  const hostH    = (m.hosts       / maxClients)    * CHART_H * 0.9;
                  const propH    = (m.properties  / maxProperties) * CHART_H * 0.9;
                  return (
                    <View key={i} style={S.chartCol}>
                      <View style={S.barsGroup}>
                        {clientH > 0    && <View style={[S.bar, { height: clientH,  backgroundColor: INDIGO + "CC" }]} />}
                        {hostH > 0      && <View style={[S.bar, { height: hostH,    backgroundColor: "#0EA5E9CC"   }]} />}
                        {propH > 0      && <View style={[S.bar, { height: propH,    backgroundColor: GREEN + "CC"  }]} />}
                      </View>
                      <Text style={S.chartLabel}>{m.month}</Text>
                    </View>
                  );
                })}
              </View>
              {/* Legend */}
              <View style={S.legend}>
                <LegendDot color={INDIGO}    label="Clients" />
                <LegendDot color="#0EA5E9"   label="Hosts" />
                <LegendDot color={GREEN}     label="Properties" />
              </View>
            </View>
          )}

          {/* ── Top hosts ── */}
          <Text style={S.sectionTitle}>Top Hosts by Listings</Text>
          {loading ? (
            <View style={S.loadingCard}><Text style={S.loadingTxt}>Loading...</Text></View>
          ) : topHosts.length === 0 ? (
            <View style={S.emptyCard}>
              <MaterialCommunityIcons name="home-account" size={rs(40)} color="#C4C4D4" />
              <Text style={S.emptyTxt}>No hosts yet</Text>
            </View>
          ) : (
            <View style={S.listCard}>
              {topHosts.map((h, i) => {
                const initials = (h.full_name ?? "?").split(" ").map(w => w[0]).join("").toUpperCase().slice(0, 2);
                return (
                  <View key={i} style={[S.topRow, i < topHosts.length - 1 && S.topRowBorder]}>
                    <Text style={S.rank}>#{i + 1}</Text>
                    <View style={S.hostAvatar}>
                      <Text style={S.hostAvatarTxt}>{initials}</Text>
                    </View>
                    <View style={S.hostInfo}>
                      <Text style={S.hostName} numberOfLines={1}>{h.full_name ?? "—"}</Text>
                      <Text style={S.hostEmail} numberOfLines={1}>{h.email ?? "—"}</Text>
                    </View>
                    <View style={S.propCountBadge}>
                      <MaterialCommunityIcons name="home-city-outline" size={rs(12)} color={GREEN} />
                      <Text style={S.propCountTxt}>{h.property_count}</Text>
                    </View>
                  </View>
                );
              })}
            </View>
          )}

          <View style={{ height: hp(3) }} />
        </View>
      </ScrollView>
    </View>
  );
}

function KpiCard({ icon, value, label, color }: { icon: string; value: number; label: string; color: string }) {
  return (
    <View style={[S.kpiCard, { borderColor: color + "20" }]}>
      <View style={[S.kpiIcon, { backgroundColor: color + "15" }]}>
        <MaterialCommunityIcons name={icon as any} size={rs(22)} color={color} />
      </View>
      <Text style={[S.kpiVal, { color }]}>{value}</Text>
      <Text style={S.kpiLabel}>{label}</Text>
    </View>
  );
}

function LegendDot({ color, label }: { color: string; label: string }) {
  return (
    <View style={S.legendItem}>
      <View style={[S.dot, { backgroundColor: color }]} />
      <Text style={S.legendTxt}>{label}</Text>
    </View>
  );
}

const S = StyleSheet.create({
  screen: { flex: 1, backgroundColor: BG },
  scroll: { flexGrow: 1 },
  inner:  { paddingHorizontal: wp(4.5), paddingTop: hp(2) },

  header: {
    paddingHorizontal: wp(5),
    paddingTop: hp(6),
    paddingBottom: hp(3),
    borderBottomLeftRadius: 28,
    borderBottomRightRadius: 28,
  },
  headerTitle: { fontSize: rs(24), fontWeight: "800", color: "#fff" },
  headerSub:   { fontSize: rs(13), color: "rgba(255,255,255,0.8)", marginTop: hp(0.3) },

  sectionTitle: { fontSize: rs(14), fontWeight: "700", color: "#374151", marginBottom: hp(1.5), marginTop: hp(2) },

  kpiRow:  { flexDirection: "row", gap: wp(3), marginBottom: wp(3) },
  kpiCard: { flex: 1, backgroundColor: "#fff", borderRadius: 20, padding: wp(4), alignItems: "center", borderWidth: 1, shadowColor: "#000", shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.05, shadowRadius: 8, elevation: 3 },
  kpiIcon: { width: rs(46), height: rs(46), borderRadius: rs(13), alignItems: "center", justifyContent: "center", marginBottom: hp(1) },
  kpiVal:  { fontSize: rs(28), fontWeight: "800" },
  kpiLabel:{ fontSize: rs(11), color: "#9CA3AF", fontWeight: "600", marginTop: hp(0.3) },

  chartCard: { backgroundColor: "#fff", borderRadius: 20, padding: wp(4), shadowColor: "#000", shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.05, shadowRadius: 8, elevation: 3 },
  chart:     { flexDirection: "row", alignItems: "flex-end", justifyContent: "space-around" },
  chartCol:  { alignItems: "center", flex: 1 },
  barsGroup: { flexDirection: "row", alignItems: "flex-end", gap: 2 },
  bar:       { width: rs(8), borderRadius: rs(4) },
  chartLabel:{ fontSize: rs(10), color: "#9CA3AF", fontWeight: "600", marginTop: hp(0.8) },
  legend:    { flexDirection: "row", justifyContent: "center", gap: wp(5), marginTop: hp(2) },
  legendItem:{ flexDirection: "row", alignItems: "center", gap: wp(1.5) },
  dot:       { width: rs(8), height: rs(8), borderRadius: rs(4) },
  legendTxt: { fontSize: rs(11), color: "#6B7280", fontWeight: "600" },

  listCard: { backgroundColor: "#fff", borderRadius: 20, overflow: "hidden", shadowColor: "#000", shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.05, shadowRadius: 8, elevation: 3 },
  topRow:   { flexDirection: "row", alignItems: "center", paddingHorizontal: wp(4), paddingVertical: hp(1.5), gap: wp(3) },
  topRowBorder: { borderBottomWidth: 1, borderBottomColor: "#F1F5F9" },
  rank:     { fontSize: rs(13), fontWeight: "800", color: "#9CA3AF", width: rs(22) },
  hostAvatar:   { width: rs(36), height: rs(36), borderRadius: rs(18), backgroundColor: "#EEF2FF", alignItems: "center", justifyContent: "center" },
  hostAvatarTxt:{ fontSize: rs(13), fontWeight: "800", color: INDIGO },
  hostInfo:     { flex: 1 },
  hostName:     { fontSize: rs(13.5), fontWeight: "700", color: "#1F2937" },
  hostEmail:    { fontSize: rs(11.5), color: "#9CA3AF" },
  propCountBadge:{ flexDirection: "row", alignItems: "center", gap: 3, backgroundColor: "#ECFDF5", paddingHorizontal: wp(2), paddingVertical: hp(0.3), borderRadius: 50 },
  propCountTxt:  { fontSize: rs(11), fontWeight: "700", color: GREEN },

  loadingCard: { backgroundColor: "#fff", borderRadius: 20, padding: wp(8), alignItems: "center" },
  loadingTxt:  { color: "#9CA3AF", fontSize: rs(13) },
  emptyCard:   { backgroundColor: "#fff", borderRadius: 20, padding: wp(8), alignItems: "center", gap: wp(2) },
  emptyTxt:    { color: "#9CA3AF", fontSize: rs(13) },
});

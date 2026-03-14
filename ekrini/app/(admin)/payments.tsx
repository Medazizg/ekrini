import { useEffect, useState, useCallback } from "react";
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TextInput,
  TouchableOpacity,
  RefreshControl,
  Dimensions,
  ActivityIndicator,
} from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { supabase } from "@/src/services/supabase";
import AppLogo from "@/src/components/AppLogo";

const { width: W } = Dimensions.get("window");
const wp = (p: number) => (W * p) / 100;
const hp = (p: number) => (Dimensions.get("window").height * p) / 100;
const rs = (n: number) => Math.round(n * Math.min(W / 375, 1.4));

const INDIGO      = "#4F46E5";
const GRAD_START  = "#38BDF8";
const GRAD_END    = "#6366F1";
const GREEN       = "#10B981";
const AMBER       = "#F59E0B";
const RED         = "#EF4444";
const BG          = "#F5F6FA";

type Payment = {
  id: string;
  amount: number;
  currency: string;
  status: "completed" | "pending" | "refunded" | "failed";
  created_at: string;
  host_name: string;
  client_name: string;
  property_title: string;
};

type HostEarning = {
  host_name: string;
  host_id: string;
  total_price: number;
  currency: string;
  property_count: number;
};

const STATUS_COLOR: Record<string, string> = {
  completed: GREEN,
  pending:   AMBER,
  refunded:  "#3B82F6",
  failed:    RED,
};

const STATUS_BG: Record<string, string> = {
  completed: "#ECFDF5",
  pending:   "#FFFBEB",
  refunded:  "#EFF6FF",
  failed:    "#FEF2F2",
};

function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

export default function PaymentsScreen() {
  const [payments, setPayments]       = useState<Payment[]>([]);
  const [filtered, setFiltered]       = useState<Payment[]>([]);
  const [hostEarnings, setHostEarnings] = useState<HostEarning[]>([]);
  const [search, setSearch]           = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "completed" | "pending" | "refunded" | "failed">("all");
  const [loading, setLoading]         = useState(true);
  const [refreshing, setRefreshing]   = useState(false);
  const [hasPaymentsTable, setHasPaymentsTable] = useState(true);

  const fetchPayments = useCallback(async () => {
    try {
      // Try payments table first
      const { data: payData, error: payErr } = await supabase
        .from("payments")
        .select("id, amount, currency, status, created_at, host_id, client_id, property_id")
        .order("created_at", { ascending: false })
        .limit(100);

      if (payErr) {
        // Payments table doesn't exist yet - load from properties as fallback
        setHasPaymentsTable(false);
        const { data: hostsData } = await supabase
          .from("profiles")
          .select("id, full_name")
          .eq("role", "host");

        const hosts = (hostsData ?? []) as any[];
        const earnings: HostEarning[] = await Promise.all(
          hosts.map(async (h) => {
            const { data: props } = await supabase
              .from("properties")
              .select("id, price, currency")
              .eq("user_id", h.id);
            const propsArr = (props ?? []) as any[];
            const total = propsArr.reduce((s: number, p: any) => s + (p.price ?? 0), 0);
            return {
              host_name:      h.full_name ?? "Unknown",
              host_id:        h.id,
              total_price:    total,
              currency:       propsArr[0]?.currency ?? "USD",
              property_count: propsArr.length,
            };
          })
        );
        setHostEarnings(earnings.sort((a, b) => b.total_price - a.total_price));
        setPayments([]);
        setFiltered([]);
        return;
      }

      setHasPaymentsTable(true);
      const rows = (payData ?? []) as any[];

      // Fetch profile names
      const allIds = [...new Set([...rows.map(r => r.host_id), ...rows.map(r => r.client_id)].filter(Boolean))];
      let profileMap: Record<string, string> = {};
      if (allIds.length > 0) {
        const { data: profs } = await supabase.from("profiles").select("id, full_name").in("id", allIds);
        profileMap = Object.fromEntries((profs ?? []).map((p: any) => [p.id, p.full_name ?? "Unknown"]));
      }

      // Fetch property titles
      const propIds = [...new Set(rows.map(r => r.property_id).filter(Boolean))];
      let propMap: Record<string, string> = {};
      if (propIds.length > 0) {
        const { data: props } = await supabase.from("properties").select("id, title").in("id", propIds);
        propMap = Object.fromEntries((props ?? []).map((p: any) => [p.id, p.title ?? "—"]));
      }

      const mapped: Payment[] = rows.map(r => ({
        id:              r.id,
        amount:          r.amount ?? 0,
        currency:        r.currency ?? "USD",
        status:          r.status ?? "pending",
        created_at:      r.created_at,
        host_name:       profileMap[r.host_id]   ?? "Host",
        client_name:     profileMap[r.client_id] ?? "Client",
        property_title:  propMap[r.property_id]  ?? "—",
      }));

      setPayments(mapped);
      setFiltered(mapped);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => { fetchPayments(); }, [fetchPayments]);

  useEffect(() => {
    let result = payments;
    if (statusFilter !== "all") result = result.filter(p => p.status === statusFilter);
    const q = search.toLowerCase().trim();
    if (q) result = result.filter(p =>
      p.host_name.toLowerCase().includes(q) ||
      p.client_name.toLowerCase().includes(q) ||
      p.property_title.toLowerCase().includes(q)
    );
    setFiltered(result);
  }, [search, statusFilter, payments]);

  const onRefresh = () => { setRefreshing(true); fetchPayments(); };

  const totalCompleted = payments.filter(p => p.status === "completed").reduce((s, p) => s + p.amount, 0);
  const totalPending   = payments.filter(p => p.status === "pending").reduce((s, p) => s + p.amount, 0);
  const totalRefunded  = payments.filter(p => p.status === "refunded").reduce((s, p) => s + p.amount, 0);
  const currSym        = (c: string) => c === "USD" ? "$" : c === "EUR" ? "€" : "DT ";

  const renderPayment = ({ item }: { item: Payment }) => (
    <View style={S.payItem}>
      <View style={[S.statusDot, { backgroundColor: STATUS_BG[item.status] }]}>
        <MaterialCommunityIcons
          name={item.status === "completed" ? "check-circle" : item.status === "pending" ? "clock-outline" : item.status === "refunded" ? "arrow-u-left-top" : "close-circle"}
          size={rs(18)}
          color={STATUS_COLOR[item.status]}
        />
      </View>
      <View style={S.payInfo}>
        <Text style={S.payTitle} numberOfLines={1}>{item.property_title}</Text>
        <Text style={S.paySub} numberOfLines={1}>{item.client_name} → {item.host_name}</Text>
        <Text style={S.payDate}>{formatDate(item.created_at)}</Text>
      </View>
      <View style={S.payRight}>
        <Text style={[S.payAmount, { color: STATUS_COLOR[item.status] }]}>
          {currSym(item.currency)}{item.amount.toLocaleString()}
        </Text>
        <View style={[S.statusBadge, { backgroundColor: STATUS_BG[item.status] }]}>
          <Text style={[S.statusTxt, { color: STATUS_COLOR[item.status] }]}>
            {item.status.charAt(0).toUpperCase() + item.status.slice(1)}
          </Text>
        </View>
      </View>
    </View>
  );

  const renderHostEarning = ({ item, index }: { item: HostEarning; index: number }) => (
    <View style={S.hostItem}>
      <Text style={S.hostRank}>#{index + 1}</Text>
      <View style={S.hostAvatar}>
        <Text style={S.hostAvatarTxt}>{item.host_name.charAt(0).toUpperCase()}</Text>
      </View>
      <View style={S.hostInfo}>
        <Text style={S.hostName} numberOfLines={1}>{item.host_name}</Text>
        <Text style={S.hostSub}>{item.property_count} listing{item.property_count !== 1 ? "s" : ""}</Text>
      </View>
      <Text style={S.hostTotal}>
        {currSym(item.currency)}{item.total_price.toLocaleString()}
      </Text>
    </View>
  );

  return (
    <View style={S.screen}>
      {/* Header */}
      <LinearGradient colors={[GRAD_START, GRAD_END]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={S.header}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: rs(12) }}>
          <AppLogo size={rs(48)} />
          <View>
            <Text style={S.headerTitle}>Payments</Text>
            <Text style={S.headerSub}>{hasPaymentsTable ? "Transaction history" : "Host earnings overview"}</Text>
          </View>
        </View>
      </LinearGradient>

      {loading ? (
        <View style={S.center}>
          <ActivityIndicator size="large" color={INDIGO} />
          <Text style={S.loadingTxt}>Loading payments...</Text>
        </View>
      ) : !hasPaymentsTable ? (
        // Fallback: show host earnings from property prices
        <FlatList
          data={hostEarnings}
          keyExtractor={i => i.host_id}
          renderItem={renderHostEarning}
          contentContainerStyle={S.list}
          showsVerticalScrollIndicator={false}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={INDIGO} />}
          ListHeaderComponent={
            <View style={S.inner}>
              <View style={S.infoCard}>
                <MaterialCommunityIcons name="information-outline" size={rs(18)} color="#3B82F6" />
                <Text style={S.infoTxt}>No payments table yet. Showing host listing values.</Text>
              </View>
              <Text style={S.sectionTitle}>Host Listing Values</Text>
            </View>
          }
          ListEmptyComponent={
            <View style={S.center}>
              <MaterialCommunityIcons name="cash-remove" size={rs(52)} color="#C4C4D4" />
              <Text style={S.emptyTxt}>No hosts found</Text>
            </View>
          }
        />
      ) : (
        <>
          {/* Summary cards */}
          <View style={S.summaryRow}>
            <SummaryCard label="Completed"  value={`$${totalCompleted.toLocaleString()}`}  color={GREEN} icon="check-circle-outline" />
            <SummaryCard label="Pending"    value={`$${totalPending.toLocaleString()}`}    color={AMBER} icon="clock-outline" />
            <SummaryCard label="Refunded"   value={`$${totalRefunded.toLocaleString()}`}   color="#3B82F6" icon="arrow-u-left-top" />
          </View>

          {/* Filter pills */}
          <View style={S.filterRow}>
            {(["all", "completed", "pending", "refunded", "failed"] as const).map(s => (
              <TouchableOpacity
                key={s}
                style={[S.pill, statusFilter === s && S.pillActive]}
                onPress={() => setStatusFilter(s)}
                activeOpacity={0.8}
              >
                {statusFilter === s && <LinearGradient colors={[GRAD_START, GRAD_END]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={StyleSheet.absoluteFill} />}
                <Text style={[S.pillTxt, statusFilter === s && S.pillTxtActive]}>
                  {s.charAt(0).toUpperCase() + s.slice(1)}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          {/* Search */}
          <View style={S.searchWrap}>
            <MaterialCommunityIcons name="magnify" size={rs(18)} color="#9CA3AF" />
            <TextInput
              style={S.searchInput}
              placeholder="Search payments..."
              placeholderTextColor="#9CA3AF"
              value={search}
              onChangeText={setSearch}
              autoCapitalize="none"
            />
            {search.length > 0 && (
              <TouchableOpacity onPress={() => setSearch("")}>
                <MaterialCommunityIcons name="close-circle" size={rs(16)} color="#9CA3AF" />
              </TouchableOpacity>
            )}
          </View>

          <FlatList
            data={filtered}
            keyExtractor={i => i.id}
            renderItem={renderPayment}
            contentContainerStyle={S.list}
            showsVerticalScrollIndicator={false}
            refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={INDIGO} />}
            ListEmptyComponent={
              <View style={S.center}>
                <MaterialCommunityIcons name="cash-remove" size={rs(52)} color="#C4C4D4" />
                <Text style={S.emptyTxt}>{search || statusFilter !== "all" ? "No payments match your filters" : "No payments yet"}</Text>
              </View>
            }
          />
        </>
      )}
    </View>
  );
}

function SummaryCard({ label, value, color, icon }: { label: string; value: string; color: string; icon: string }) {
  return (
    <View style={[S.summaryCard, { borderColor: color + "25" }]}>
      <MaterialCommunityIcons name={icon as any} size={rs(18)} color={color} />
      <Text style={[S.summaryVal, { color }]}>{value}</Text>
      <Text style={S.summaryLabel}>{label}</Text>
    </View>
  );
}

const S = StyleSheet.create({
  screen: { flex: 1, backgroundColor: BG },

  header: {
    paddingHorizontal: wp(5),
    paddingTop: hp(6),
    paddingBottom: hp(3),
    borderBottomLeftRadius: 28,
    borderBottomRightRadius: 28,
  },
  headerTitle: { fontSize: rs(24), fontWeight: "800", color: "#fff" },
  headerSub:   { fontSize: rs(13), color: "rgba(255,255,255,0.8)", marginTop: hp(0.3) },

  summaryRow: { flexDirection: "row", paddingHorizontal: wp(4.5), paddingTop: hp(2), gap: wp(2.5) },
  summaryCard:{ flex: 1, backgroundColor: "#fff", borderRadius: 16, padding: wp(3), alignItems: "center", borderWidth: 1, gap: hp(0.4), shadowColor: "#000", shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.04, shadowRadius: 4, elevation: 1 },
  summaryVal: { fontSize: rs(14), fontWeight: "800" },
  summaryLabel:{ fontSize: rs(9.5), color: "#9CA3AF", fontWeight: "600" },

  filterRow: { flexDirection: "row", paddingHorizontal: wp(4.5), paddingTop: hp(1.5), gap: wp(1.5), flexWrap: "wrap" },
  pill:      { paddingHorizontal: wp(3), paddingVertical: hp(0.7), borderRadius: 50, overflow: "hidden", backgroundColor: "#fff", borderWidth: 1, borderColor: "#E5E7EB" },
  pillActive: {},
  pillTxt:   { fontSize: rs(11.5), fontWeight: "600", color: "#9CA3AF" },
  pillTxtActive:{ color: "#fff" },

  searchWrap: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#fff",
    marginHorizontal: wp(4.5),
    marginTop: hp(1.5),
    marginBottom: hp(0.5),
    paddingHorizontal: wp(4),
    paddingVertical: hp(1.2),
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    gap: wp(2),
  },
  searchInput: { flex: 1, fontSize: rs(13.5), color: "#1F2937", padding: 0 },

  list:  { paddingHorizontal: wp(4.5), paddingBottom: hp(4), paddingTop: hp(1) },
  inner: { paddingHorizontal: wp(4.5), paddingTop: hp(2) },

  payItem: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#fff",
    paddingHorizontal: wp(4),
    paddingVertical: hp(1.5),
    borderRadius: 16,
    gap: wp(3),
    marginTop: hp(0.8),
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 4,
    elevation: 1,
  },
  statusDot: { width: rs(38), height: rs(38), borderRadius: rs(12), alignItems: "center", justifyContent: "center" },
  payInfo:   { flex: 1 },
  payTitle:  { fontSize: rs(13.5), fontWeight: "700", color: "#1F2937" },
  paySub:    { fontSize: rs(11.5), color: "#6B7280", marginTop: hp(0.2) },
  payDate:   { fontSize: rs(10.5), color: "#9CA3AF", marginTop: hp(0.1) },
  payRight:  { alignItems: "flex-end", gap: hp(0.5) },
  payAmount: { fontSize: rs(15), fontWeight: "800" },
  statusBadge:{ paddingHorizontal: wp(2), paddingVertical: hp(0.3), borderRadius: 50 },
  statusTxt:  { fontSize: rs(10), fontWeight: "700" },

  // Host earnings
  sectionTitle: { fontSize: rs(14), fontWeight: "700", color: "#374151", marginBottom: hp(1.5), marginTop: hp(1) },
  infoCard:  { flexDirection: "row", alignItems: "center", gap: wp(2), backgroundColor: "#EFF6FF", borderRadius: 12, padding: wp(3.5), marginBottom: hp(1.5) },
  infoTxt:   { flex: 1, fontSize: rs(12.5), color: "#3B82F6", fontWeight: "600" },
  hostItem:  { flexDirection: "row", alignItems: "center", backgroundColor: "#fff", paddingHorizontal: wp(4), paddingVertical: hp(1.5), borderRadius: 16, gap: wp(3), marginTop: hp(0.8), shadowColor: "#000", shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.04, shadowRadius: 4, elevation: 1 },
  hostRank:  { fontSize: rs(13), fontWeight: "800", color: "#9CA3AF", width: rs(22) },
  hostAvatar:{ width: rs(38), height: rs(38), borderRadius: rs(19), backgroundColor: "#EEF2FF", alignItems: "center", justifyContent: "center" },
  hostAvatarTxt:{ fontSize: rs(15), fontWeight: "800", color: INDIGO },
  hostInfo:  { flex: 1 },
  hostName:  { fontSize: rs(14), fontWeight: "700", color: "#1F2937" },
  hostSub:   { fontSize: rs(12), color: "#9CA3AF", marginTop: hp(0.2) },
  hostTotal: { fontSize: rs(16), fontWeight: "800", color: GREEN },

  center:     { flex: 1, alignItems: "center", justifyContent: "center", gap: wp(3), paddingTop: hp(10) },
  loadingTxt: { fontSize: rs(14), color: "#9CA3AF" },
  emptyTxt:   { fontSize: rs(14), color: "#9CA3AF", textAlign: "center", paddingHorizontal: wp(8) },
});

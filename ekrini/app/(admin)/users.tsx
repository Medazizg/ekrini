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
  Alert,
} from "react-native";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { supabase } from "@/src/services/supabase";
import AppLogo from "@/src/components/AppLogo";

const { width: W } = Dimensions.get("window");
const wp = (p: number) => (W * p) / 100;
const hp = (p: number) => (Dimensions.get("window").height * p) / 100;
const rs = (n: number) => Math.round(n * Math.min(W / 375, 1.4));

const INDIGO = "#4F46E5";
const SKY    = "#0EA5E9";
const BG     = "#F5F6FA";

type Client = {
  id: string;
  full_name: string;
  email: string;
  phone: string | null;
  created_at: string;
};

export default function ClientsScreen() {
  const [clients, setClients]     = useState<Client[]>([]);
  const [filtered, setFiltered]   = useState<Client[]>([]);
  const [search, setSearch]       = useState("");
  const [loading, setLoading]     = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const fetchClients = useCallback(async () => {
    try {
      const { data, error } = await supabase
        .from("profiles")
        .select("id, full_name, email, phone, created_at")
        .eq("role", "client")
        .order("created_at", { ascending: false });
      if (error) throw error;
      setClients((data as Client[]) ?? []);
      setFiltered((data as Client[]) ?? []);
    } catch (err: any) {
      Alert.alert("Error", err.message || "Failed to load clients.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => { fetchClients(); }, [fetchClients]);

  useEffect(() => {
    const q = search.toLowerCase().trim();
    if (!q) { setFiltered(clients); return; }
    setFiltered(clients.filter(c =>
      c.full_name?.toLowerCase().includes(q) ||
      c.email?.toLowerCase().includes(q) ||
      c.phone?.includes(q)
    ));
  }, [search, clients]);

  const onRefresh = () => { setRefreshing(true); fetchClients(); };

  const formatDate = (iso: string) => {
    const d = new Date(iso);
    return d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
  };

  const renderItem = ({ item, index }: { item: Client; index: number }) => {
    const initials = (item.full_name ?? "?").split(" ").map(w => w[0]).join("").toUpperCase().slice(0, 2);
    const colors   = ["#EEF2FF", "#F0F9FF", "#ECFDF5", "#FEF9C3", "#FDF2F8"];
    const txColors = [INDIGO, SKY, "#10B981", "#D97706", "#DB2777"];
    const ci = index % colors.length;

    return (
      <View style={S.item}>
        <View style={[S.avatar, { backgroundColor: colors[ci] }]}>
          <Text style={[S.avatarTxt, { color: txColors[ci] }]}>{initials}</Text>
        </View>
        <View style={S.info}>
          <Text style={S.name} numberOfLines={1}>{item.full_name ?? "—"}</Text>
          <Text style={S.sub} numberOfLines={1}>{item.email ?? "—"}</Text>
          {item.phone ? <Text style={S.sub2} numberOfLines={1}>{item.phone}</Text> : null}
        </View>
        <Text style={S.date}>{formatDate(item.created_at)}</Text>
      </View>
    );
  };

  return (
    <View style={S.screen}>
      {/* Header */}
      <View style={S.header}>
        {/* Left icon */}
        <TouchableOpacity style={S.headerIconBtn} activeOpacity={0.8}>
          <MaterialCommunityIcons name="filter-variant" size={rs(20)} color={INDIGO} />
        </TouchableOpacity>

        {/* Center logo */}
        <AppLogo size={rs(46)} />

        {/* Right 2 icons */}
        <View style={S.headerRight}>
          <View style={S.countBadge}>
            <Text style={S.countTxt}>{clients.length}</Text>
          </View>
          <TouchableOpacity style={S.headerIconBtn} activeOpacity={0.8} onPress={onRefresh}>
            <MaterialCommunityIcons name="refresh" size={rs(20)} color={INDIGO} />
          </TouchableOpacity>
        </View>
      </View>

      {/* Search */}
      <View style={S.searchWrap}>
        <MaterialCommunityIcons name="magnify" size={rs(18)} color="#9CA3AF" />
        <TextInput
          style={S.searchInput}
          placeholder="Search by name, email or phone..."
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

      {loading ? (
        <View style={S.center}>
          <Text style={S.loadingTxt}>Loading clients...</Text>
        </View>
      ) : filtered.length === 0 ? (
        <View style={S.center}>
          <MaterialCommunityIcons name="account-search-outline" size={rs(52)} color="#C4C4D4" />
          <Text style={S.emptyTxt}>{search ? "No clients match your search" : "No clients yet"}</Text>
        </View>
      ) : (
        <FlatList
          data={filtered}
          keyExtractor={i => i.id}
          renderItem={renderItem}
          contentContainerStyle={S.list}
          showsVerticalScrollIndicator={false}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={INDIGO} />}
          ItemSeparatorComponent={() => <View style={S.sep} />}
        />
      )}
    </View>
  );
}

const S = StyleSheet.create({
  screen: { flex: 1, backgroundColor: BG },

  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: wp(5),
    paddingTop: hp(6),
    paddingBottom: hp(2),
    backgroundColor: "#fff",
    borderBottomWidth: 1,
    borderBottomColor: "#F1F5F9",
  },
  headerIconBtn: { width: rs(38), height: rs(38), borderRadius: rs(19), backgroundColor: "#EEF2FF", alignItems: "center", justifyContent: "center" },
  headerRight:   { flexDirection: "row", alignItems: "center", gap: wp(2) },
  countBadge: { backgroundColor: "#EEF2FF", paddingHorizontal: wp(2.5), paddingVertical: hp(0.4), borderRadius: 50, alignItems: "center", justifyContent: "center" },
  countTxt:   { fontSize: rs(12), fontWeight: "700", color: INDIGO },

  searchWrap: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#fff",
    marginHorizontal: wp(4.5),
    marginVertical: hp(1.5),
    paddingHorizontal: wp(4),
    paddingVertical: hp(1.2),
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    gap: wp(2),
  },
  searchInput: { flex: 1, fontSize: rs(13.5), color: "#1F2937", padding: 0 },

  list: { paddingHorizontal: wp(4.5), paddingBottom: hp(4) },
  sep:  { height: 1, backgroundColor: "#F1F5F9", marginLeft: wp(16) },

  item: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#fff",
    paddingHorizontal: wp(4),
    paddingVertical: hp(1.6),
    borderRadius: 16,
    gap: wp(3),
    marginTop: hp(0.8),
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 4,
    elevation: 1,
  },
  avatar:    { width: rs(42), height: rs(42), borderRadius: rs(21), alignItems: "center", justifyContent: "center" },
  avatarTxt: { fontSize: rs(16), fontWeight: "800" },
  info:      { flex: 1 },
  name:      { fontSize: rs(14), fontWeight: "700", color: "#1F2937" },
  sub:       { fontSize: rs(12), color: "#6B7280", marginTop: hp(0.2) },
  sub2:      { fontSize: rs(11.5), color: "#9CA3AF", marginTop: hp(0.1) },
  date:      { fontSize: rs(10.5), color: "#9CA3AF", fontWeight: "600", textAlign: "right" },

  center:     { flex: 1, alignItems: "center", justifyContent: "center", gap: wp(3) },
  loadingTxt: { fontSize: rs(14), color: "#9CA3AF" },
  emptyTxt:   { fontSize: rs(14), color: "#9CA3AF", textAlign: "center" },
});

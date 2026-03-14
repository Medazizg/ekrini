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
  Modal,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator,
} from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { supabase } from "@/src/services/supabase";
import { useAuth } from "@/src/features/auth/AuthContext";
import AppLogo from "@/src/components/AppLogo";

const { width: W } = Dimensions.get("window");
const wp = (p: number) => (W * p) / 100;
const hp = (p: number) => (Dimensions.get("window").height * p) / 100;
const rs = (n: number) => Math.round(n * Math.min(W / 375, 1.4));

const INDIGO  = "#4F46E5";
const SKY     = "#0EA5E9";
const GREEN   = "#10B981";
const RED     = "#EF4444";
const BG      = "#F5F6FA";
const GRAD_S  = "#38BDF8";
const GRAD_E  = "#6366F1";

type Host = {
  id: string;
  full_name: string;
  email: string;
  phone: string | null;
  created_at: string;
  property_count?: number;
  is_banned?: boolean;
};

export default function HostsScreen() {
  const { user } = useAuth();
  const [hosts, setHosts]           = useState<Host[]>([]);
  const [filtered, setFiltered]     = useState<Host[]>([]);
  const [search, setSearch]         = useState("");
  const [loading, setLoading]       = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Contact modal
  const [contactHost, setContactHost] = useState<Host | null>(null);
  const [contactMsg,  setContactMsg]  = useState("");
  const [sending,     setSending]     = useState(false);

  const fetchHosts = useCallback(async () => {
    try {
      const { data: hostProfiles, error } = await supabase
        .from("profiles")
        .select("id, full_name, email, phone, created_at, is_banned")
        .eq("role", "host")
        .order("created_at", { ascending: false });
      if (error) throw error;

      const profiles = (hostProfiles as Host[]) ?? [];
      const withCounts: Host[] = await Promise.all(
        profiles.map(async (h) => {
          const { count } = await supabase
            .from("properties")
            .select("id", { count: "exact", head: true })
            .eq("user_id", h.id);
          return { ...h, property_count: count ?? 0 };
        })
      );

      setHosts(withCounts);
      setFiltered(withCounts);
    } catch (err: any) {
      Alert.alert("Error", err.message || "Failed to load hosts.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => { fetchHosts(); }, [fetchHosts]);

  useEffect(() => {
    const q = search.toLowerCase().trim();
    if (!q) { setFiltered(hosts); return; }
    setFiltered(hosts.filter(h =>
      h.full_name?.toLowerCase().includes(q) ||
      h.email?.toLowerCase().includes(q) ||
      h.phone?.includes(q)
    ));
  }, [search, hosts]);

  const onRefresh = () => { setRefreshing(true); fetchHosts(); };

  const formatDate = (iso: string) => {
    return new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
  };

  // ── Ban / Unban ────────────────────────────────────────────────────────────
  const handleBan = (host: Host) => {
    const newVal = !host.is_banned;
    Alert.alert(
      newVal ? "Ban Host" : "Unban Host",
      newVal
        ? `Suspend ${host.full_name}'s account? They will be notified.`
        : `Restore ${host.full_name}'s account?`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: newVal ? "Ban" : "Unban",
          style: newVal ? "destructive" : "default",
          onPress: async () => {
            await supabase.from("profiles").update({ is_banned: newVal }).eq("id", host.id);
            await supabase.from("notifications").insert({
              user_id: host.id,
              type: "system",
              title: newVal ? "Account Suspended" : "Account Restored",
              body: newVal
                ? "Your host account has been suspended by the platform admin."
                : "Your host account has been restored. You can now use the platform again.",
              is_read: false,
            });
            const update = (list: Host[]) =>
              list.map(h => h.id === host.id ? { ...h, is_banned: newVal } : h);
            setHosts(update);
            setFiltered(update);
          },
        },
      ]
    );
  };

  // ── Contact (send message) ────────────────────────────────────────────────
  const handleContact = async () => {
    if (!contactHost || !contactMsg.trim() || !user) return;
    setSending(true);
    try {
      // Find or create conversation (admin as client_id)
      const { data: ex } = await supabase
        .from("conversations")
        .select("id")
        .eq("host_id", contactHost.id)
        .eq("client_id", user.id)
        .limit(1)
        .maybeSingle();

      let convId = ex?.id ?? null;
      if (!convId) {
        const { data: nc } = await supabase
          .from("conversations")
          .insert({ host_id: contactHost.id, client_id: user.id })
          .select("id")
          .single();
        convId = nc?.id ?? null;
      }

      if (convId) {
        await supabase.from("messages").insert({
          conversation_id: convId,
          sender_id: user.id,
          receiver_id: contactHost.id,
          content: contactMsg.trim(),
        });
        await supabase.from("conversations").update({
          last_message: contactMsg.trim(),
          last_message_at: new Date().toISOString(),
          unread_host_count: 1,
        }).eq("id", convId);
        await supabase.from("notifications").insert({
          user_id: contactHost.id,
          type: "support",
          title: "Message from Platform Admin",
          body: contactMsg.trim(),
          is_read: false,
        });
      }

      setContactMsg("");
      setContactHost(null);
      Alert.alert("Sent", "Your message has been sent to the host.");
    } catch (err: any) {
      Alert.alert("Error", err.message || "Failed to send message.");
    } finally {
      setSending(false);
    }
  };

  // ── Render each host card ─────────────────────────────────────────────────
  const renderItem = ({ item, index }: { item: Host; index: number }) => {
    const initials = (item.full_name ?? "?").split(" ").map(w => w[0]).join("").toUpperCase().slice(0, 2);
    const bgColors  = ["#EEF2FF", "#F0FFF4", "#FFF7ED", "#F0F9FF"];
    const txtColors = [INDIGO, GREEN, "#F59E0B", SKY];
    const ci = index % bgColors.length;

    return (
      <View style={[S.item, item.is_banned && S.itemBanned]}>
        {/* Avatar */}
        <View style={[S.avatar, { backgroundColor: bgColors[ci] }]}>
          <Text style={[S.avatarTxt, { color: txtColors[ci] }]}>{initials}</Text>
          {item.is_banned && (
            <View style={S.bannedDot}>
              <MaterialCommunityIcons name="cancel" size={rs(10)} color="#fff" />
            </View>
          )}
        </View>

        {/* Info */}
        <View style={S.info}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
            <Text style={S.name} numberOfLines={1}>{item.full_name ?? "—"}</Text>
            {item.is_banned && (
              <View style={S.bannedBadge}>
                <Text style={S.bannedBadgeTxt}>BANNED</Text>
              </View>
            )}
          </View>
          <Text style={S.sub} numberOfLines={1}>{item.email ?? "—"}</Text>
          {item.phone ? <Text style={S.sub2}>{item.phone}</Text> : null}

          {/* Action buttons */}
          <View style={S.actionRow}>
            {/* Contact */}
            <TouchableOpacity
              style={S.actionBtn}
              onPress={() => { setContactHost(item); setContactMsg(""); }}
              activeOpacity={0.75}
            >
              <MaterialCommunityIcons name="message-text-outline" size={rs(13)} color={INDIGO} />
              <Text style={[S.actionTxt, { color: INDIGO }]}>Contact</Text>
            </TouchableOpacity>

            {/* Ban / Unban */}
            <TouchableOpacity
              style={[S.actionBtn, item.is_banned ? S.unbanBtn : S.banBtn]}
              onPress={() => handleBan(item)}
              activeOpacity={0.75}
            >
              <MaterialCommunityIcons
                name={item.is_banned ? "account-check-outline" : "account-cancel-outline"}
                size={rs(13)}
                color={item.is_banned ? GREEN : RED}
              />
              <Text style={[S.actionTxt, { color: item.is_banned ? GREEN : RED }]}>
                {item.is_banned ? "Unban" : "Ban"}
              </Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Right: property count + date */}
        <View style={S.right}>
          <View style={S.propBadge}>
            <MaterialCommunityIcons name="home-city-outline" size={rs(12)} color={GREEN} />
            <Text style={S.propTxt}>{item.property_count ?? 0}</Text>
          </View>
          <Text style={S.date}>{formatDate(item.created_at)}</Text>
        </View>
      </View>
    );
  };

  // ── Contact Modal ─────────────────────────────────────────────────────────
  const renderContactModal = () => {
    if (!contactHost) return null;
    const initials = (contactHost.full_name ?? "?").split(" ").map(w => w[0]).join("").toUpperCase().slice(0, 2);
    return (
      <Modal visible animationType="slide" transparent onRequestClose={() => setContactHost(null)}>
        <KeyboardAvoidingView
          behavior={Platform.OS === "ios" ? "padding" : "height"}
          style={{ flex: 1 }}
        >
          <TouchableOpacity
            style={S.modalBackdrop}
            activeOpacity={1}
            onPress={() => setContactHost(null)}
          />
          <View style={S.modalSheet}>
            {/* Handle */}
            <View style={S.modalHandle} />

            {/* Host header */}
            <View style={S.modalHostRow}>
              <LinearGradient colors={[GRAD_S, GRAD_E]} style={S.modalAvatar}>
                <Text style={S.modalAvatarTxt}>{initials}</Text>
              </LinearGradient>
              <View style={{ flex: 1 }}>
                <Text style={S.modalHostName}>{contactHost.full_name}</Text>
                <Text style={S.modalHostSub}>{contactHost.email}</Text>
              </View>
              <TouchableOpacity onPress={() => setContactHost(null)} style={S.modalCloseBtn}>
                <MaterialCommunityIcons name="close" size={rs(18)} color="#6B7280" />
              </TouchableOpacity>
            </View>

            {/* Admin badge */}
            <View style={S.adminBadgeRow}>
              <LinearGradient colors={[GRAD_S, GRAD_E]} style={S.adminBadge}>
                <MaterialCommunityIcons name="shield-account" size={rs(12)} color="#fff" />
                <Text style={S.adminBadgeTxt}>Sending as Platform Admin</Text>
              </LinearGradient>
            </View>

            {/* Message input */}
            <TextInput
              style={S.modalInput}
              placeholder={`Write a message to ${contactHost.full_name?.split(" ")[0]}...`}
              placeholderTextColor="#9CA3AF"
              value={contactMsg}
              onChangeText={setContactMsg}
              multiline
              maxLength={500}
              autoFocus
            />
            <Text style={S.charCount}>{contactMsg.length}/500</Text>

            {/* Send button */}
            <TouchableOpacity
              onPress={handleContact}
              disabled={sending || !contactMsg.trim()}
              activeOpacity={0.85}
            >
              <LinearGradient
                colors={contactMsg.trim() ? [GRAD_S, GRAD_E] : ["#E5E7EB", "#E5E7EB"]}
                start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }}
                style={S.sendBtn}
              >
                {sending ? (
                  <ActivityIndicator size="small" color="#fff" />
                ) : (
                  <>
                    <MaterialCommunityIcons name="send" size={rs(16)} color={contactMsg.trim() ? "#fff" : "#9CA3AF"} />
                    <Text style={[S.sendBtnTxt, !contactMsg.trim() && { color: "#9CA3AF" }]}>
                      Send Message
                    </Text>
                  </>
                )}
              </LinearGradient>
            </TouchableOpacity>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    );
  };

  // ── Main render ───────────────────────────────────────────────────────────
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
            <Text style={S.countTxt}>{hosts.length}</Text>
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
          <ActivityIndicator size="large" color={INDIGO} />
          <Text style={S.loadingTxt}>Loading hosts...</Text>
        </View>
      ) : filtered.length === 0 ? (
        <View style={S.center}>
          <MaterialCommunityIcons name="home-search-outline" size={rs(52)} color="#C4C4D4" />
          <Text style={S.emptyTxt}>{search ? "No hosts match your search" : "No hosts yet"}</Text>
        </View>
      ) : (
        <FlatList
          data={filtered}
          keyExtractor={i => i.id}
          renderItem={renderItem}
          contentContainerStyle={S.list}
          showsVerticalScrollIndicator={false}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={INDIGO} />}
        />
      )}

      {renderContactModal()}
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
  headerIconBtn: { width: rs(38), height: rs(38), borderRadius: rs(19), backgroundColor: "#ECFDF5", alignItems: "center", justifyContent: "center" },
  headerRight:   { flexDirection: "row", alignItems: "center", gap: wp(2) },
  countBadge: { backgroundColor: "#ECFDF5", paddingHorizontal: wp(2.5), paddingVertical: hp(0.4), borderRadius: 50, alignItems: "center", justifyContent: "center" },
  countTxt:   { fontSize: rs(12), fontWeight: "700", color: GREEN },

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

  item: {
    flexDirection: "row",
    alignItems: "flex-start",
    backgroundColor: "#fff",
    paddingHorizontal: wp(4),
    paddingVertical: hp(1.6),
    borderRadius: 16,
    gap: wp(3),
    marginTop: hp(0.8),
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 6,
    elevation: 2,
  },
  itemBanned: {
    borderWidth: 1,
    borderColor: "#FEE2E2",
    backgroundColor: "#FFF5F5",
  },

  avatar: {
    width: rs(44),
    height: rs(44),
    borderRadius: rs(22),
    alignItems: "center",
    justifyContent: "center",
    position: "relative",
  },
  avatarTxt:  { fontSize: rs(16), fontWeight: "800" },
  bannedDot: {
    position: "absolute",
    bottom: -1,
    right: -1,
    width: rs(16),
    height: rs(16),
    borderRadius: rs(8),
    backgroundColor: RED,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1.5,
    borderColor: "#fff",
  },

  info: { flex: 1 },
  name: { fontSize: rs(14), fontWeight: "700", color: "#1F2937" },
  sub:  { fontSize: rs(12), color: "#6B7280", marginTop: hp(0.2) },
  sub2: { fontSize: rs(11.5), color: "#9CA3AF", marginTop: hp(0.1) },

  bannedBadge:    { backgroundColor: "#FEE2E2", paddingHorizontal: 6, paddingVertical: 2, borderRadius: 6 },
  bannedBadgeTxt: { fontSize: rs(9), fontWeight: "800", color: RED, letterSpacing: 0.5 },

  actionRow: { flexDirection: "row", gap: wp(2), marginTop: hp(0.8) },
  actionBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: wp(2.5),
    paddingVertical: hp(0.5),
    borderRadius: 8,
    backgroundColor: "#EEF2FF",
  },
  banBtn:   { backgroundColor: "#FEF2F2" },
  unbanBtn: { backgroundColor: "#ECFDF5" },
  actionTxt: { fontSize: rs(11), fontWeight: "700" },

  right:     { alignItems: "flex-end", gap: hp(0.5) },
  propBadge: { flexDirection: "row", alignItems: "center", gap: 3, backgroundColor: "#ECFDF5", paddingHorizontal: wp(2), paddingVertical: hp(0.3), borderRadius: 50 },
  propTxt:   { fontSize: rs(11), fontWeight: "700", color: GREEN },
  date:      { fontSize: rs(10.5), color: "#9CA3AF", fontWeight: "600" },

  center:     { flex: 1, alignItems: "center", justifyContent: "center", gap: wp(3) },
  loadingTxt: { fontSize: rs(14), color: "#9CA3AF" },
  emptyTxt:   { fontSize: rs(14), color: "#9CA3AF", textAlign: "center" },

  // ── Contact Modal ─────────────────────────────────────────────────────────
  modalBackdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(0,0,0,0.4)",
  },
  modalSheet: {
    backgroundColor: "#fff",
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    padding: wp(5),
    paddingBottom: hp(4),
    gap: hp(1.5),
  },
  modalHandle: {
    width: wp(10),
    height: 4,
    backgroundColor: "#E5E7EB",
    borderRadius: 2,
    alignSelf: "center",
    marginBottom: hp(0.5),
  },
  modalHostRow:    { flexDirection: "row", alignItems: "center", gap: wp(3) },
  modalAvatar:     { width: rs(48), height: rs(48), borderRadius: rs(24), alignItems: "center", justifyContent: "center" },
  modalAvatarTxt:  { fontSize: rs(18), fontWeight: "800", color: "#fff" },
  modalHostName:   { fontSize: rs(16), fontWeight: "800", color: "#1F2937" },
  modalHostSub:    { fontSize: rs(12), color: "#9CA3AF", marginTop: 2 },
  modalCloseBtn:   { width: rs(34), height: rs(34), borderRadius: rs(17), backgroundColor: "#F3F4F6", alignItems: "center", justifyContent: "center" },

  adminBadgeRow: { alignItems: "flex-start" },
  adminBadge:    { flexDirection: "row", alignItems: "center", gap: 5, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 20 },
  adminBadgeTxt: { fontSize: rs(11), fontWeight: "700", color: "#fff" },

  modalInput: {
    backgroundColor: "#F9FAFB",
    borderWidth: 1,
    borderColor: "#E5E7EB",
    borderRadius: 14,
    padding: wp(4),
    fontSize: rs(14),
    color: "#1F2937",
    minHeight: hp(12),
    maxHeight: hp(20),
    textAlignVertical: "top",
  },
  charCount: { fontSize: rs(11), color: "#9CA3AF", textAlign: "right", marginTop: -hp(0.5) },

  sendBtn:    { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, paddingVertical: hp(1.8), borderRadius: 16 },
  sendBtnTxt: { fontSize: rs(15), fontWeight: "800", color: "#fff" },
});

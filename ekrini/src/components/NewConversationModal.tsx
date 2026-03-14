/**
 * NewConversationModal — search for a host (or client) and start a new thread.
 *
 * - Client: searches hosts by name/phone, sees their profile + listings, taps "Message"
 * - Host: searches clients by name/phone, taps "Message"
 */
import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Dimensions,
  FlatList,
  Image,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { supabase } from "@/src/services/supabase";

// ── Layout ────────────────────────────────────────────────────────────────────
const { width: W } = Dimensions.get("window");
const rs = (n: number) => Math.round(n * Math.min(W / 375, 1.4));
const wp = (p: number) => (W * p) / 100;
const hp = (p: number) => (Dimensions.get("window").height * p) / 100;

// ── Theme ─────────────────────────────────────────────────────────────────────
const INDIGO      = "#4F46E5";
const GRAD_START  = "#38BDF8";
const GRAD_END    = "#6366F1";
const BG          = "#EDF0F8";

// ── Avatar helpers ────────────────────────────────────────────────────────────
const AVATAR_COLORS: [string, string][] = [
  ["#38BDF8", "#6366F1"], ["#34D399", "#059669"],
  ["#F472B6", "#EC4899"], ["#FB923C", "#F59E0B"],
  ["#818CF8", "#4F46E5"],
];
function avatarGrad(name: string): [string, string] {
  return AVATAR_COLORS[(name.charCodeAt(0) || 0) % AVATAR_COLORS.length];
}
function getInitials(name: string) {
  return name.split(" ").map(p => p[0]?.toUpperCase()).slice(0, 2).join("");
}

// ── Types ─────────────────────────────────────────────────────────────────────
interface Profile {
  id: string;
  full_name: string | null;
  email: string | null;
  phone: string | null;
  avatar_url?: string | null;
}

interface Listing {
  id: string;
  title: string;
  price: number;
  currency: string;
  price_type: string;
  images: string[] | null;
}

export interface NewConversationResult {
  convId: string;
  otherUser: { id: string; full_name: string; avatar_url?: string | null };
}

export interface NewConversationModalProps {
  visible: boolean;
  onClose: () => void;
  currentUserId: string;
  isHostUser: boolean;
  onConversationStart: (result: NewConversationResult) => void;
}

// ── Component ─────────────────────────────────────────────────────────────────
export default function NewConversationModal({
  visible,
  onClose,
  currentUserId,
  isHostUser,
  onConversationStart,
}: NewConversationModalProps) {
  const insets = useSafeAreaInsets();

  const [query,    setQuery]    = useState("");
  const [users,    setUsers]    = useState<Profile[]>([]);
  const [loading,  setLoading]  = useState(false);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [listings, setListings] = useState<Listing[]>([]);
  const [starting, setStarting] = useState(false);

  // Fetch profiles when modal opens
  useEffect(() => {
    if (!visible) { setQuery(""); setExpanded(null); setListings([]); return; }
    setLoading(true);
    const role = isHostUser ? "client" : "host";
    supabase
      .from("profiles")
      .select("id, full_name, email, phone, avatar_url")
      .eq("role", role)
      .order("full_name")
      .then(({ data }) => {
        setUsers(data ?? []);
        setLoading(false);
      });
  }, [visible, isHostUser]);

  // Client-side filter by name or phone
  const filtered = useMemo(() => {
    const q = query.toLowerCase().trim();
    if (!q) return users;
    return users.filter(u =>
      (u.full_name ?? "").toLowerCase().includes(q) ||
      (u.phone ?? "").includes(q)
    );
  }, [users, query]);

  // Expand a user row — fetch their listings (for hosts only)
  const handleExpand = useCallback(async (uid: string) => {
    if (expanded === uid) { setExpanded(null); setListings([]); return; }
    setExpanded(uid);
    setListings([]);
    if (!isHostUser) {
      // Searching hosts → fetch their listings
      const { data } = await supabase
        .from("properties")
        .select("id, title, price, currency, price_type, images")
        .eq("user_id", uid)
        .eq("is_active", true)
        .order("created_at", { ascending: false })
        .limit(5);
      setListings(data ?? []);
    }
  }, [expanded, isHostUser]);

  // Create or find a conversation then callback
  const startConversation = useCallback(async (other: Profile) => {
    if (!currentUserId || starting) return;
    setStarting(true);
    try {
      const hostId   = isHostUser ? currentUserId : other.id;
      const clientId = isHostUser ? other.id       : currentUserId;

      // Reuse existing thread
      const { data: ex } = await supabase
        .from("conversations")
        .select("id")
        .eq("host_id", hostId)
        .eq("client_id", clientId)
        .limit(1)
        .maybeSingle();

      let convId = ex?.id ?? null;

      if (!convId) {
        const { data: nc } = await supabase
          .from("conversations")
          .insert({ host_id: hostId, client_id: clientId })
          .select("id")
          .single();
        convId = nc?.id ?? null;
      }

      if (convId) {
        onConversationStart({
          convId,
          otherUser: {
            id: other.id,
            full_name: other.full_name ?? "User",
            avatar_url: other.avatar_url,
          },
        });
      }
    } finally {
      setStarting(false);
    }
  }, [currentUserId, isHostUser, starting, onConversationStart]);

  // ── Render user row ────────────────────────────────────────────────────────
  function renderUser(user: Profile) {
    const name = user.full_name ?? "Unknown";
    const isExp = expanded === user.id;
    const [c1, c2] = avatarGrad(name);

    return (
      <View key={user.id} style={M.userCard}>
        <TouchableOpacity
          style={M.userRow}
          onPress={() => handleExpand(user.id)}
          activeOpacity={0.75}
        >
          {/* Avatar */}
          {user.avatar_url ? (
            <Image source={{ uri: user.avatar_url }} style={M.avatar} />
          ) : (
            <LinearGradient colors={[c1, c2]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={M.avatar}>
              <Text style={M.avatarTxt}>{getInitials(name)}</Text>
            </LinearGradient>
          )}

          {/* Name + info */}
          <View style={M.userInfo}>
            <Text style={M.userName} numberOfLines={1}>{name}</Text>
            {user.phone ? (
              <Text style={M.userSub} numberOfLines={1}>{user.phone}</Text>
            ) : user.email ? (
              <Text style={M.userSub} numberOfLines={1}>{user.email}</Text>
            ) : null}
          </View>

          {/* Chevron */}
          <MaterialCommunityIcons
            name={isExp ? "chevron-up" : "chevron-down"}
            size={rs(20)}
            color="#9CA3AF"
          />
        </TouchableOpacity>

        {/* Expanded section */}
        {isExp && (
          <View style={M.expandedWrap}>
            {/* Contact pill */}
            {user.phone && (
              <View style={M.contactRow}>
                <MaterialCommunityIcons name="phone-outline" size={rs(14)} color={INDIGO} />
                <Text style={M.contactTxt}>{user.phone}</Text>
              </View>
            )}
            {user.email && (
              <View style={M.contactRow}>
                <MaterialCommunityIcons name="email-outline" size={rs(14)} color={INDIGO} />
                <Text style={M.contactTxt}>{user.email}</Text>
              </View>
            )}

            {/* Property listings (for hosts only) */}
            {!isHostUser && (
              listings.length === 0 ? (
                <Text style={M.noListings}>No active listings</Text>
              ) : (
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  style={M.listingsScroll}
                  contentContainerStyle={{ gap: wp(3), paddingRight: wp(2) }}
                >
                  {listings.map(l => (
                    <View key={l.id} style={M.listingCard}>
                      {l.images?.[0] ? (
                        <Image source={{ uri: l.images[0] }} style={M.listingImg} />
                      ) : (
                        <View style={[M.listingImg, M.listingImgFallback]}>
                          <MaterialCommunityIcons name="home-outline" size={rs(20)} color="#C4C4D4" />
                        </View>
                      )}
                      <Text style={M.listingTitle} numberOfLines={2}>{l.title}</Text>
                      <Text style={M.listingPrice}>
                        {l.price} {l.currency}/{l.price_type === "month" ? "mo" : l.price_type === "week" ? "wk" : "night"}
                      </Text>
                    </View>
                  ))}
                </ScrollView>
              )
            )}

            {/* Message button */}
            <TouchableOpacity
              style={M.msgBtn}
              onPress={() => startConversation(user)}
              activeOpacity={0.85}
              disabled={starting}
            >
              <LinearGradient
                colors={[GRAD_START, GRAD_END]}
                start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }}
                style={M.msgBtnGrad}
              >
                {starting ? (
                  <ActivityIndicator size="small" color="#fff" />
                ) : (
                  <>
                    <MaterialCommunityIcons name="message-text-outline" size={rs(16)} color="#fff" />
                    <Text style={M.msgBtnTxt}>Message {name.split(" ")[0]}</Text>
                  </>
                )}
              </LinearGradient>
            </TouchableOpacity>
          </View>
        )}
      </View>
    );
  }

  // ── Main render ────────────────────────────────────────────────────────────
  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={onClose}
    >
      <View style={[M.root, { paddingTop: insets.top }]}>
        {/* Header */}
        <View style={M.header}>
          <View style={M.headerLeft}>
            <LinearGradient
              colors={[GRAD_START, GRAD_END]}
              start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }}
              style={M.headerPill}
            >
              <MaterialCommunityIcons name="pencil-plus-outline" size={rs(15)} color="#fff" />
              <Text style={M.headerPillTxt}>New Message</Text>
            </LinearGradient>
          </View>
          <TouchableOpacity style={M.closeBtn} onPress={onClose} activeOpacity={0.7}>
            <MaterialCommunityIcons name="close" size={rs(20)} color="#6B7280" />
          </TouchableOpacity>
        </View>

        <Text style={M.headerTitle}>
          {isHostUser ? "Find a client" : "Find a host"}
        </Text>

        {/* Search bar */}
        <View style={M.searchBar}>
          <MaterialCommunityIcons name="magnify" size={rs(18)} color="#9CA3AF" />
          <TextInput
            style={M.searchInput}
            placeholder={isHostUser ? "Search by name or phone…" : "Search host by name or phone…"}
            placeholderTextColor="#9CA3AF"
            value={query}
            onChangeText={setQuery}
            autoCorrect={false}
            autoCapitalize="none"
          />
          {query.length > 0 && (
            <TouchableOpacity onPress={() => setQuery("")} activeOpacity={0.7}>
              <MaterialCommunityIcons name="close-circle" size={rs(16)} color="#9CA3AF" />
            </TouchableOpacity>
          )}
        </View>

        {/* User list */}
        {loading ? (
          <View style={M.loadingWrap}>
            <ActivityIndicator size="large" color={INDIGO} />
            <Text style={M.loadingTxt}>Loading…</Text>
          </View>
        ) : filtered.length === 0 ? (
          <View style={M.emptyWrap}>
            <MaterialCommunityIcons name="account-search-outline" size={rs(52)} color="#D1D5DB" />
            <Text style={M.emptyTxt}>
              {query ? "No results for that search" : isHostUser ? "No clients yet" : "No hosts yet"}
            </Text>
          </View>
        ) : (
          <FlatList
            data={filtered}
            keyExtractor={u => u.id}
            renderItem={({ item }) => renderUser(item)}
            contentContainerStyle={M.list}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          />
        )}
      </View>
    </Modal>
  );
}

// ── Styles ────────────────────────────────────────────────────────────────────
const M = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: BG,
  },

  // Header
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: wp(5),
    paddingTop: hp(1.5),
    paddingBottom: hp(0.5),
  },
  headerLeft:    { flex: 1 },
  headerPill:    { flexDirection: "row", alignItems: "center", gap: 6, alignSelf: "flex-start", paddingHorizontal: 12, paddingVertical: 6, borderRadius: 20 },
  headerPillTxt: { fontSize: rs(13), fontWeight: "700", color: "#fff" },
  closeBtn:      { width: rs(36), height: rs(36), borderRadius: rs(18), backgroundColor: "#F3F4F6", alignItems: "center", justifyContent: "center" },
  headerTitle:   { fontSize: rs(22), fontWeight: "800", color: "#1F2937", paddingHorizontal: wp(5), marginBottom: hp(1.5) },

  // Search
  searchBar: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#fff",
    borderRadius: rs(14),
    marginHorizontal: wp(4),
    paddingHorizontal: wp(4),
    paddingVertical: hp(1.2),
    gap: wp(2),
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 6,
    elevation: 3,
    marginBottom: hp(1.5),
  },
  searchInput: {
    flex: 1,
    fontSize: rs(14),
    color: "#1F2937",
    fontWeight: "500",
  },

  // List
  list: { paddingHorizontal: wp(4), paddingBottom: hp(4), gap: hp(1) },

  // User card
  userCard: {
    backgroundColor: "#fff",
    borderRadius: rs(16),
    overflow: "hidden",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 8,
    elevation: 3,
  },
  userRow: {
    flexDirection: "row",
    alignItems: "center",
    padding: wp(4),
    gap: wp(3),
  },
  avatar: {
    width: rs(48),
    height: rs(48),
    borderRadius: rs(24),
    alignItems: "center",
    justifyContent: "center",
  },
  avatarTxt: { fontSize: rs(17), fontWeight: "800", color: "#fff" },
  userInfo:  { flex: 1 },
  userName:  { fontSize: rs(15), fontWeight: "700", color: "#1F2937" },
  userSub:   { fontSize: rs(12), color: "#9CA3AF", fontWeight: "500", marginTop: 2 },

  // Expanded
  expandedWrap: {
    paddingHorizontal: wp(4),
    paddingBottom: wp(4),
    gap: hp(1),
    borderTopWidth: 1,
    borderTopColor: "#F3F4F6",
  },
  contactRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: "#EEF2FF",
    borderRadius: rs(10),
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  contactTxt: { fontSize: rs(13), color: INDIGO, fontWeight: "600" },

  // Listings
  noListings:    { fontSize: rs(12), color: "#9CA3AF", fontStyle: "italic", textAlign: "center", paddingVertical: hp(0.5) },
  listingsScroll: { marginVertical: hp(0.5) },
  listingCard: {
    width: rs(110),
    backgroundColor: "#F9FAFB",
    borderRadius: rs(12),
    overflow: "hidden",
  },
  listingImg: {
    width: "100%",
    height: rs(72),
    backgroundColor: "#E5E7EB",
    alignItems: "center",
    justifyContent: "center",
  },
  listingImgFallback: {},
  listingTitle: { fontSize: rs(11), fontWeight: "700", color: "#1F2937", padding: 6, paddingBottom: 2 },
  listingPrice: { fontSize: rs(10), color: "#6B7280", fontWeight: "600", paddingHorizontal: 6, paddingBottom: 6 },

  // Message button
  msgBtn:     { marginTop: hp(0.5) },
  msgBtnGrad: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, paddingVertical: hp(1.5), borderRadius: rs(14) },
  msgBtnTxt:  { fontSize: rs(14), fontWeight: "800", color: "#fff" },

  // States
  loadingWrap: { flex: 1, alignItems: "center", justifyContent: "center", gap: hp(1.5) },
  loadingTxt:  { fontSize: rs(14), color: "#9CA3AF", fontWeight: "600" },
  emptyWrap:   { flex: 1, alignItems: "center", justifyContent: "center", gap: hp(1.5), paddingHorizontal: wp(10) },
  emptyTxt:    { fontSize: rs(14), color: "#9CA3AF", fontWeight: "600", textAlign: "center" },
});

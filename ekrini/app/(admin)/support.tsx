import { useEffect, useState, useCallback, useRef } from "react";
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
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator,
  Image,
  BackHandler,
  useWindowDimensions,
  Animated,
  Modal,
  Pressable,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { LinearGradient } from "expo-linear-gradient";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useNavigation } from "expo-router";
import { supabase } from "@/src/services/supabase";
import { useAuth } from "@/src/features/auth/AuthContext";
import * as ImagePicker from "expo-image-picker";
import AppLogo from "@/src/components/AppLogo";

const { width: W } = Dimensions.get("window");
const wp = (p: number) => (W * p) / 100;
const hp = (p: number) => (Dimensions.get("window").height * p) / 100;
const rs = (n: number) => Math.round(n * Math.min(W / 375, 1.4));

const INDIGO     = "#4F46E5";
const GRAD_START = "#38BDF8";
const GRAD_END   = "#6366F1";
const BG         = "#F5F6FA";

const AVATAR_COLORS: [string, string][] = [
  ["#38BDF8", "#6366F1"], ["#34D399", "#059669"],
  ["#F472B6", "#EC4899"], ["#FB923C", "#F59E0B"],
  ["#818CF8", "#4F46E5"],
];

const QUICK_EMOJIS = [
  "\u{1F44D}", "\u{2764}\u{FE0F}", "\u{1F602}", "\u{1F60D}", "\u{1F64F}",
  "\u{1F525}", "\u{1F44F}", "\u{1F622}", "\u{1F60A}", "\u{1F389}",
  "\u{1F914}", "\u{1F4AF}", "\u{2705}", "\u{274C}", "\u{1F4AA}",
  "\u{1F680}", "\u{1F31F}", "\u{1F44B}", "\u{1F60E}", "\u{1F917}",
  "\u{1F61E}", "\u{1F648}", "\u{1F4AC}", "\u{1F4F7}", "\u{1F3E0}",
  "\u{1F4B0}", "\u{23F0}", "\u{1F512}", "\u{2B50}", "\u{1F381}",
];

type Conv = {
  id: string;
  host_id: string;
  client_id: string;
  last_message: string | null;
  last_message_at: string | null;
  unread_host_count: number;
  unread_client_count: number;
  client_name: string;
  host_name: string;
  property_title: string | null;
  is_support: boolean;
};

type Message = {
  id: string;
  conversation_id: string;
  sender_id: string;
  content: string;
  created_at: string;
  image_url?: string | null;
};

type Ticket = {
  id: string;
  user_id: string;
  user_name: string | null;
  user_role: string | null;
  type: string | null;
  subject: string | null;
  message: string;
  screenshot_url: string | null;
  status: string;
  admin_reply: string | null;
  created_at: string;
};

function fmtTime(iso: string) {
  const d = new Date(iso);
  const now = new Date();
  const diffMs = now.getTime() - d.getTime();
  const diffH = diffMs / 3_600_000;
  if (diffH < 1) return `${Math.max(1, Math.round(diffMs / 60_000))}m`;
  if (diffH < 24) return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  return d.toLocaleDateString([], { month: "short", day: "numeric" });
}

function fmtBubbleTime(iso: string) {
  return new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

function fmtGroupLabel(iso: string) {
  const d = new Date(iso);
  const now = new Date();
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (d.toDateString() === now.toDateString()) return "Today";
  if (d.toDateString() === yesterday.toDateString()) return "Yesterday";
  const diffDays = (now.getTime() - d.getTime()) / 86_400_000;
  if (diffDays < 7) return d.toLocaleDateString([], { weekday: "long" });
  return d.toLocaleDateString([], { month: "short", day: "numeric" });
}

function initials(name: string) {
  return name.split(" ").map(w => w[0]).join("").toUpperCase().slice(0, 2);
}

function avatarGrad(name: string): [string, string] {
  return AVATAR_COLORS[(name.charCodeAt(0) || 0) % AVATAR_COLORS.length];
}

const STATUS_META: Record<string, { color: string; bg: string; icon: string; label: string }> = {
  open:        { color: INDIGO,    bg: "#EEF2FF", icon: "clock-outline",        label: "Open" },
  in_progress: { color: "#F59E0B", bg: "#FFFBEB", icon: "progress-clock",       label: "In Progress" },
  resolved:    { color: "#059669", bg: "#ECFDF5", icon: "check-circle-outline", label: "Resolved" },
};

// Image preview modal
function ImagePreviewModal({ uri, visible, onClose }: { uri: string; visible: boolean; onClose: () => void }) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={S.imgModalBg} onPress={onClose}>
        <View style={S.imgModalWrap}>
          <Image source={{ uri }} style={S.imgModalImg} resizeMode="contain" />
          <TouchableOpacity style={S.imgModalClose} onPress={onClose} activeOpacity={0.7}>
            <MaterialCommunityIcons name="close" size={rs(22)} color="#fff" />
          </TouchableOpacity>
        </View>
      </Pressable>
    </Modal>
  );
}

export default function SupportScreen() {
  const { user }    = useAuth();
  const navigation  = useNavigation();
  const { width: winW } = useWindowDimensions();
  const isTablet = winW >= 768;
  const insets = useSafeAreaInsets();

  const [tab, setTab] = useState<"conversations" | "tickets">("conversations");

  const [convs, setConvs]           = useState<Conv[]>([]);
  const [filtered, setFiltered]     = useState<Conv[]>([]);
  const [search, setSearch]         = useState("");
  const [loading, setLoading]       = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [selected, setSelected]         = useState<Conv | null>(null);
  const [messages, setMessages]         = useState<Message[]>([]);
  const [msgsLoading, setMsgsLoading]   = useState(false);
  const [showChat, setShowChat]         = useState(false);
  const scrollRef = useRef<FlatList<Message>>(null);

  const [input, setInput]     = useState("");
  const [sending, setSending] = useState(false);
  const [showEmoji, setShowEmoji] = useState(false);
  const [uploadingImg, setUploadingImg] = useState(false);
  const [previewImg, setPreviewImg] = useState<string | null>(null);

  const sendScaleAnim = useRef(new Animated.Value(1)).current;

  const [tickets,         setTickets]         = useState<Ticket[]>([]);
  const [filteredTickets, setFilteredTickets] = useState<Ticket[]>([]);
  const [ticketsLoading,  setTicketsLoading]  = useState(false);
  const [selectedTicket,  setSelectedTicket]  = useState<Ticket | null>(null);
  const [adminReply,      setAdminReply]      = useState("");
  const [replying,        setReplying]        = useState(false);

  // ── Fetch conversations ───────────────────────────────────────────────────
  const fetchConvs = useCallback(async () => {
    try {
      const { data: convData, error } = await supabase
        .from("conversations")
        .select("id, host_id, client_id, property_id, last_message, last_message_at, unread_host_count, unread_client_count, properties(title)")
        .order("last_message_at", { ascending: false })
        .limit(50);
      if (error) throw error;

      const rows = (convData ?? []) as any[];
      const allIds = [...new Set([...rows.map(r => r.host_id), ...rows.map(r => r.client_id)].filter(Boolean))];
      let profileMap: Record<string, string> = {};
      if (allIds.length > 0) {
        const { data: profs } = await supabase.from("profiles").select("id, full_name, email, phone").in("id", allIds);
        profileMap = Object.fromEntries((profs ?? []).map((p: any) => [
          p.id,
          p.full_name || p.email?.split("@")[0] || p.phone || null,
        ]));
      }
      // Fill admin's own name from auth metadata if missing
      if (user) {
        if (!profileMap[user.id] || profileMap[user.id] === null) {
          profileMap[user.id] = user.user_metadata?.full_name || user.email?.split("@")[0] || "Admin";
        }
      }

      const mapped: Conv[] = rows.map(r => {
        const isSupport = !r.property_id;
        return {
          id:                  r.id,
          host_id:             r.host_id,
          client_id:           r.client_id,
          last_message:        r.last_message,
          last_message_at:     r.last_message_at,
          unread_host_count:   r.unread_host_count ?? 0,
          unread_client_count: r.unread_client_count ?? 0,
          client_name:         profileMap[r.client_id] ?? "User",
          host_name:           profileMap[r.host_id] ?? "Host",
          property_title:      r.properties?.title ?? null,
          is_support:          isSupport,
        };
      });

      setConvs(mapped);
      setFiltered(mapped);
    } catch (err: any) {
      Alert.alert("Error", err.message || "Failed to load conversations.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => { fetchConvs(); }, [fetchConvs]);

  useEffect(() => {
    const q = search.toLowerCase().trim();
    if (!q) { setFiltered(convs); return; }
    setFiltered(convs.filter(c =>
      c.client_name.toLowerCase().includes(q) ||
      c.host_name.toLowerCase().includes(q) ||
      (c.property_title ?? "").toLowerCase().includes(q) ||
      (c.last_message ?? "").toLowerCase().includes(q)
    ));
  }, [search, convs]);

  const onRefresh = () => { setRefreshing(true); fetchConvs(); };

  // ── Fetch tickets ─────────────────────────────────────────────────────────
  const fetchTickets = useCallback(async () => {
    setTicketsLoading(true);
    try {
      const { data, error } = await supabase
        .from("support_tickets")
        .select("*")
        .order("created_at", { ascending: false });
      if (error) throw error;
      setTickets((data as Ticket[]) ?? []);
      setFilteredTickets((data as Ticket[]) ?? []);
    } catch (err: any) {
      Alert.alert("Error", err.message || "Failed to load tickets.");
    } finally {
      setTicketsLoading(false);
    }
  }, []);

  useEffect(() => { if (tab === "tickets") fetchTickets(); }, [tab, fetchTickets]);

  useEffect(() => {
    const q = search.toLowerCase().trim();
    if (!q) { setFilteredTickets(tickets); return; }
    setFilteredTickets(tickets.filter(t =>
      (t.user_name ?? "").toLowerCase().includes(q) ||
      (t.subject ?? "").toLowerCase().includes(q) ||
      t.message.toLowerCase().includes(q)
    ));
  }, [search, tickets]);

  // ── Admin reply to ticket ─────────────────────────────────────────────────
  const handleAdminReply = async () => {
    if (!adminReply.trim() || !selectedTicket || !user) return;
    setReplying(true);
    try {
      const replyText = adminReply.trim();

      const { error } = await supabase
        .from("support_tickets")
        .update({ admin_reply: replyText, status: "in_progress" })
        .eq("id", selectedTicket.id);
      if (error) throw error;

      const { data: existing } = await supabase
        .from("conversations")
        .select("id")
        .eq("host_id", user.id)
        .eq("client_id", selectedTicket.user_id)
        .is("property_id", null)
        .maybeSingle();

      let convId: string;
      if (existing) {
        convId = existing.id;
        await supabase.from("conversations").update({
          last_message:        replyText,
          last_message_at:     new Date().toISOString(),
          unread_client_count: 1,
        }).eq("id", convId);
      } else {
        const { data: newConv, error: convErr } = await supabase
          .from("conversations")
          .insert({
            host_id:             user.id,
            client_id:           selectedTicket.user_id,
            property_id:         null,
            last_message:        replyText,
            last_message_at:     new Date().toISOString(),
            unread_client_count: 1,
            unread_host_count:   0,
          })
          .select("id")
          .single();
        if (convErr) throw convErr;
        convId = newConv.id;
      }

      await supabase.from("messages").insert({
        conversation_id: convId,
        sender_id:       user.id,
        receiver_id:     selectedTicket.user_id,
        content:         replyText,
      });

      await supabase.from("notifications").insert({
        user_id: selectedTicket.user_id,
        type:    "support",
        title:   "Support",
        body:    replyText,
        is_read: false,
      });

      const updated = { ...selectedTicket, admin_reply: replyText, status: "in_progress" };
      setSelectedTicket(updated);
      setTickets(prev => prev.map(t => t.id === selectedTicket.id ? updated : t));
      setAdminReply("");
    } catch (err: any) {
      Alert.alert("Error", err.message || "Failed to send reply.");
    } finally {
      setReplying(false);
    }
  };

  // ── Cycle status ──────────────────────────────────────────────────────────
  const cycleStatus = async (ticket: Ticket) => {
    const next = ticket.status === "open" ? "in_progress" : ticket.status === "in_progress" ? "resolved" : "open";
    try {
      await supabase.from("support_tickets").update({ status: next }).eq("id", ticket.id);
      const updated = { ...ticket, status: next };
      setTickets(prev => prev.map(t => t.id === ticket.id ? updated : t));
      if (selectedTicket?.id === ticket.id) setSelectedTicket(updated);
    } catch {}
  };

  // ── Upload image to Supabase storage ───────────────────────────────────────
  const uploadImage = async (uri: string): Promise<string | null> => {
    try {
      const ext = uri.split(".").pop()?.toLowerCase() || "jpg";
      const fileName = `chat_${Date.now()}_${Math.random().toString(36).slice(2, 8)}.${ext}`;
      const filePath = `chat-images/${fileName}`;

      const response = await fetch(uri);
      const blob = await response.blob();
      const arrayBuffer = await new Response(blob).arrayBuffer();

      const { error: uploadError } = await supabase.storage
        .from("chat-images")
        .upload(filePath, arrayBuffer, {
          contentType: `image/${ext === "png" ? "png" : "jpeg"}`,
          upsert: false,
        });

      if (uploadError) {
        // If bucket doesn't exist, try "public" bucket
        const { error: uploadError2 } = await supabase.storage
          .from("public")
          .upload(filePath, arrayBuffer, {
            contentType: `image/${ext === "png" ? "png" : "jpeg"}`,
            upsert: false,
          });
        if (uploadError2) throw uploadError2;
        const { data: urlData } = supabase.storage.from("public").getPublicUrl(filePath);
        return urlData.publicUrl;
      }

      const { data: urlData } = supabase.storage.from("chat-images").getPublicUrl(filePath);
      return urlData.publicUrl;
    } catch (err: any) {
      Alert.alert("Upload Failed", err.message || "Could not upload image.");
      return null;
    }
  };

  // ── Pick image ─────────────────────────────────────────────────────────────
  const pickImage = async () => {
    if (!selected || !user) return;
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== "granted") {
      Alert.alert("Permission needed", "Please allow access to your photos.");
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      quality: 0.7,
      allowsEditing: true,
    });
    if (result.canceled || !result.assets?.[0]?.uri) return;

    setUploadingImg(true);
    const imageUrl = await uploadImage(result.assets[0].uri);
    if (imageUrl) {
      await sendMessageWithImage(imageUrl);
    }
    setUploadingImg(false);
  };

  // ── Take photo ─────────────────────────────────────────────────────────────
  const takePhoto = async () => {
    if (!selected || !user) return;
    const { status } = await ImagePicker.requestCameraPermissionsAsync();
    if (status !== "granted") {
      Alert.alert("Permission needed", "Please allow camera access.");
      return;
    }
    const result = await ImagePicker.launchCameraAsync({
      quality: 0.7,
      allowsEditing: true,
    });
    if (result.canceled || !result.assets?.[0]?.uri) return;

    setUploadingImg(true);
    const imageUrl = await uploadImage(result.assets[0].uri);
    if (imageUrl) {
      await sendMessageWithImage(imageUrl);
    }
    setUploadingImg(false);
  };

  // ── Show attachment options ────────────────────────────────────────────────
  const showAttachOptions = () => {
    Alert.alert("Send Photo", "Choose a source", [
      { text: "Photo Library", onPress: pickImage },
      { text: "Camera", onPress: takePhoto },
      { text: "Cancel", style: "cancel" },
    ]);
  };

  // ── Send message with image ────────────────────────────────────────────────
  const sendMessageWithImage = async (imageUrl: string) => {
    if (!selected || !user) return;
    try {
      const receiverId = selected.host_id !== user.id ? selected.host_id : selected.client_id;
      const msgPayload: any = {
        conversation_id: selected.id,
        sender_id: user.id,
        receiver_id: receiverId,
        content: "\u{1F4F7} Photo",
      };
      // Only include image_url if column exists (try with it, fallback without)
      const { error: imgErr } = await supabase.from("messages").insert({ ...msgPayload, image_url: imageUrl });
      if (imgErr) {
        await supabase.from("messages").insert(msgPayload);
      }
      await supabase.from("conversations").update({
        last_message: "\u{1F4F7} Photo",
        last_message_at: new Date().toISOString(),
      }).eq("id", selected.id);
      await openConv(selected);
    } catch (err: any) {
      Alert.alert("Error", err.message || "Failed to send image.");
    }
  };

  // ── Admin send message ────────────────────────────────────────────────────
  const handleAdminSend = async () => {
    if (!input.trim() || !selected || !user) return;
    setSending(true);
    setShowEmoji(false);
    Animated.sequence([
      Animated.timing(sendScaleAnim, { toValue: 0.82, duration: 80, useNativeDriver: true }),
      Animated.spring(sendScaleAnim, { toValue: 1, tension: 220, friction: 5, useNativeDriver: true }),
    ]).start();
    try {
      const receiverId = selected.host_id !== user.id ? selected.host_id : selected.client_id;
      await supabase.from("messages").insert({
        conversation_id: selected.id,
        sender_id: user.id,
        receiver_id: receiverId,
        content: input.trim(),
      });
      await supabase.from("conversations").update({
        last_message: input.trim(),
        last_message_at: new Date().toISOString(),
      }).eq("id", selected.id);
      await supabase.from("notifications").insert({
        user_id: receiverId,
        type: "support",
        title: "Message from Platform Admin",
        body: input.trim(),
        is_read: false,
      });
      setInput("");
      await openConv(selected);
    } catch (err: any) {
      Alert.alert("Error", err.message || "Failed to send.");
    } finally {
      setSending(false);
    }
  };

  const openConv = async (conv: Conv) => {
    setSelected(conv);
    setShowChat(true);
    setShowEmoji(false);
    setMsgsLoading(true);
    try {
      // Try with image_url first, fallback without it if column doesn't exist
      let msgData: any[] = [];
      const { data, error } = await supabase
        .from("messages")
        .select("id, conversation_id, sender_id, content, created_at, image_url")
        .eq("conversation_id", conv.id)
        .order("created_at", { ascending: true });
      if (error) {
        // image_url column might not exist yet — retry without it
        const { data: fallback, error: err2 } = await supabase
          .from("messages")
          .select("id, conversation_id, sender_id, content, created_at")
          .eq("conversation_id", conv.id)
          .order("created_at", { ascending: true });
        if (err2) throw err2;
        msgData = fallback ?? [];
      } else {
        msgData = data ?? [];
      }
      setMessages(msgData as Message[]);
      setTimeout(() => scrollRef.current?.scrollToEnd({ animated: false }), 100);

      if (conv.unread_host_count > 0 || conv.unread_client_count > 0) {
        await supabase
          .from("conversations")
          .update({ unread_host_count: 0, unread_client_count: 0 })
          .eq("id", conv.id);
        await supabase
          .from("messages")
          .update({ is_read: true })
          .eq("conversation_id", conv.id)
          .eq("is_read", false);
        const updatedConv = { ...conv, unread_host_count: 0, unread_client_count: 0 };
        setSelected(updatedConv);
        setConvs(prev => prev.map(c => c.id === conv.id ? updatedConv : c));
      }
    } catch {
      setMessages([]);
    } finally {
      setMsgsLoading(false);
    }
  };

  const totalUnread = convs.reduce((s, c) => s + c.unread_host_count + c.unread_client_count, 0);
  const openTickets = tickets.filter(t => t.status === "open").length;

  useEffect(() => {
    const count = totalUnread + openTickets;
    navigation.setOptions({ tabBarBadge: count > 0 ? count : undefined });
  }, [totalUnread, openTickets, navigation]);

  useEffect(() => {
    const detailOpen = (showChat && selected) || !!selectedTicket;
    navigation.setOptions({
      tabBarStyle: (!isTablet && detailOpen) ? { display: "none" } : undefined,
    } as any);
  }, [showChat, selected, selectedTicket, isTablet, navigation]);

  useEffect(() => {
    if (isTablet) return;
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      if (selectedTicket) { setSelectedTicket(null); setAdminReply(""); return true; }
      if (showChat) { setShowChat(false); setInput(""); setShowEmoji(false); return true; }
      return false;
    });
    return () => sub.remove();
  }, [showChat, selectedTicket, isTablet]);

  // ── Render conversation item ──────────────────────────────────────────────
  const renderConvItem = ({ item }: { item: Conv }) => {
    const unread = item.unread_host_count + item.unread_client_count;
    const isActive = selected?.id === item.id;
    // Show the OTHER person's name (not the admin's own name)
    const isAdminHost = item.host_id === user?.id;
    const isAdminClient = item.client_id === user?.id;
    const otherName = isAdminHost
      ? item.client_name
      : isAdminClient
      ? item.host_name
      : `${item.client_name} \u00B7 ${item.host_name}`;
    const [c1, c2] = avatarGrad(otherName);
    return (
      <TouchableOpacity
        style={[S.card, isActive && S.cardActive]}
        onPress={() => openConv(item)}
        activeOpacity={0.75}
      >
        {isActive && <LinearGradient colors={["#EEF2FF", "#F0F9FF"]} style={StyleSheet.absoluteFill} />}
        <View style={S.cardAvatarWrap}>
          <LinearGradient colors={[c1, c2]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={S.cardAvatar}>
            <Text style={S.cardAvatarTxt}>{initials(otherName)}</Text>
          </LinearGradient>
          {item.is_support && <View style={S.cardOnlineDot} />}
        </View>
        <View style={S.cardBody}>
          <View style={S.cardTopRow}>
            <Text style={S.cardTitle} numberOfLines={1}>
              {otherName}
            </Text>
            {item.last_message_at && <Text style={S.cardTime}>{fmtTime(item.last_message_at)}</Text>}
          </View>
          {item.is_support ? (
            <View style={S.propRow}>
              <MaterialCommunityIcons name="headset" size={rs(11)} color={INDIGO} />
              <Text style={S.propTxt}>Support</Text>
            </View>
          ) : item.property_title ? (
            <View style={S.propRow}>
              <MaterialCommunityIcons name="home-outline" size={rs(11)} color={INDIGO} />
              <Text style={S.propTxt} numberOfLines={1}>{item.property_title}</Text>
            </View>
          ) : null}
          <View style={S.cardBottomRow}>
            <Text style={[S.cardPreview, unread > 0 && S.cardPreviewBold]} numberOfLines={1}>
              {item.last_message ?? "No messages"}
            </Text>
            {unread > 0 && (
              <LinearGradient colors={[GRAD_START, GRAD_END]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={S.badge}>
                <Text style={S.badgeTxt}>{unread > 9 ? "9+" : unread}</Text>
              </LinearGradient>
            )}
          </View>
        </View>
      </TouchableOpacity>
    );
  };

  // ── Render ticket item ────────────────────────────────────────────────────
  const renderTicketItem = ({ item }: { item: Ticket }) => {
    const sm = STATUS_META[item.status] ?? STATUS_META.open;
    const isReport = item.type === "report";
    return (
      <TouchableOpacity
        style={S.card}
        onPress={() => { setSelectedTicket(item); setAdminReply(item.admin_reply || ""); }}
        activeOpacity={0.75}
      >
        <View style={S.cardAvatarWrap}>
          <View style={[S.cardAvatarIcon, { backgroundColor: isReport ? "#FEF9EC" : "#EEF2FF" }]}>
            <MaterialCommunityIcons
              name={isReport ? "flag-outline" : "headset"}
              size={rs(20)} color={isReport ? "#F59E0B" : INDIGO}
            />
          </View>
        </View>
        <View style={S.cardBody}>
          <View style={S.cardTopRow}>
            <Text style={S.cardTitle} numberOfLines={1}>{item.user_name || "Unknown"}</Text>
            <Text style={S.cardTime}>{fmtTime(item.created_at)}</Text>
          </View>
          <View style={S.chipRow}>
            <View style={[S.chip, { backgroundColor: item.user_role === "host" ? "#F0FDF4" : "#EEF2FF" }]}>
              <Text style={[S.chipTxt, { color: item.user_role === "host" ? "#059669" : INDIGO }]}>
                {item.user_role}
              </Text>
            </View>
            <View style={[S.chip, { backgroundColor: sm.bg }]}>
              <MaterialCommunityIcons name={sm.icon as any} size={rs(10)} color={sm.color} />
              <Text style={[S.chipTxt, { color: sm.color }]}>{sm.label}</Text>
            </View>
          </View>
          <Text style={S.cardPreview} numberOfLines={1}>{item.subject || item.message}</Text>
        </View>
      </TouchableOpacity>
    );
  };

  // ── Render message bubble ─────────────────────────────────────────────────
  const renderBubble = ({ item: msg, index: idx }: { item: Message; index: number }) => {
    const isMe = msg.sender_id === user?.id;
    const isClient = msg.sender_id === selected?.client_id;
    const senderName = isMe ? "Admin" : isClient ? (selected?.client_name ?? "User") : (selected?.host_name ?? "Host");

    const showTimeSep = idx === 0 ||
      (new Date(msg.created_at).getTime() - new Date(messages[idx - 1].created_at).getTime()) > 300_000;

    const isGrouped = idx > 0 && !showTimeSep &&
      messages[idx - 1].sender_id === msg.sender_id &&
      (new Date(msg.created_at).getTime() - new Date(messages[idx - 1].created_at).getTime()) < 90_000;

    const avatarPlaceholderW = rs(30) + wp(2);
    const hasImage = !!msg.image_url;

    return (
      <View>
        {showTimeSep && (
          <View style={S.timeSepWrap}>
            <View style={S.timeSepLine} />
            <View style={S.timeSepChip}>
              <Text style={S.timeSepTxt}>{fmtGroupLabel(msg.created_at)}</Text>
            </View>
            <View style={S.timeSepLine} />
          </View>
        )}
        <View style={[
          S.bubbleRow,
          isMe ? S.bubbleRowMe : S.bubbleRowOther,
          { marginTop: isGrouped ? hp(0.15) : hp(0.7) },
        ]}>
          {!isMe && (
            isGrouped
              ? <View style={{ width: avatarPlaceholderW }} />
              : <View style={S.bubbleAvatarWrap}>
                  <LinearGradient
                    colors={avatarGrad(senderName)}
                    start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}
                    style={S.bubbleAvatarSmall}
                  >
                    <Text style={S.bubbleAvatarSmallTxt}>{initials(senderName)}</Text>
                  </LinearGradient>
                </View>
          )}
          <View style={{ maxWidth: wp(72) }}>
            {!isMe && !isGrouped && (
              <Text style={[S.bubbleSender, isClient ? {} : { color: "#F59E0B" }]}>{senderName}</Text>
            )}

            {hasImage ? (
              <Pressable onPress={() => setPreviewImg(msg.image_url!)}>
                {isMe ? (
                  <LinearGradient
                    colors={[GRAD_START, GRAD_END]}
                    start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}
                    style={[S.bubbleImg, isGrouped ? {} : S.bubbleImgMe]}
                  >
                    <Image source={{ uri: msg.image_url! }} style={S.bubbleImgInner} resizeMode="cover" />
                    {msg.content && msg.content !== "\u{1F4F7} Photo" && (
                      <Text style={S.bubbleMeTxt}>{msg.content}</Text>
                    )}
                  </LinearGradient>
                ) : (
                  <View style={[S.bubbleImg, S.bubbleImgOther, isGrouped ? {} : { borderBottomLeftRadius: 5 }]}>
                    <Image source={{ uri: msg.image_url! }} style={S.bubbleImgInner} resizeMode="cover" />
                    {msg.content && msg.content !== "\u{1F4F7} Photo" && (
                      <Text style={S.bubbleOtherTxt}>{msg.content}</Text>
                    )}
                  </View>
                )}
              </Pressable>
            ) : (
              isMe ? (
                <LinearGradient
                  colors={[GRAD_START, GRAD_END]}
                  start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}
                  style={[S.bubble, S.bubbleMe, isGrouped && S.bubbleMeGrouped]}
                >
                  <Text style={S.bubbleMeTxt}>{msg.content}</Text>
                </LinearGradient>
              ) : (
                <View style={[S.bubble, S.bubbleOther, isGrouped && S.bubbleOtherGrouped]}>
                  <Text style={S.bubbleOtherTxt}>{msg.content}</Text>
                </View>
              )
            )}

            <View style={[S.bubbleFooter, isMe ? S.bubbleFooterMe : S.bubbleFooterOther]}>
              <Text style={S.bubbleTimeTxt}>{fmtBubbleTime(msg.created_at)}</Text>
              {isMe && (
                <MaterialCommunityIcons name="check-all" size={rs(13)} color="#38BDF8" />
              )}
            </View>
          </View>
        </View>
      </View>
    );
  };

  // ════════════════════════════════════════════════════════════════════════════
  // CHAT PANEL
  // ════════════════════════════════════════════════════════════════════════════
  const ChatPanel = () => {
    if (!selected) return (
      <View style={[S.detailEmpty, { paddingTop: insets.top }]}>
        <LinearGradient colors={["#EEF2FF", "#F0F9FF"]} style={S.emptyChatIcon}>
          <MaterialCommunityIcons name="message-text-outline" size={rs(52)} color="#818CF8" />
        </LinearGradient>
        <Text style={S.emptyTitle}>Select a conversation</Text>
        <Text style={S.emptyTxt}>Choose a conversation from the list to view messages</Text>
      </View>
    );
    return (
      <KeyboardAvoidingView
        style={S.detailFlex}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        keyboardVerticalOffset={Platform.OS === "ios" ? hp(9) : 0}
      >
        {/* ── Messenger-style header ── */}
        <View style={[S.chatTopBar, { paddingTop: isTablet ? hp(2) : (insets.top || 0) + hp(1) }]}>
          <View style={S.chatHeaderLeft}>
            {!isTablet && (
              <TouchableOpacity
                onPress={() => { setShowChat(false); setInput(""); setShowEmoji(false); }}
                style={S.chatBackBtn}
                activeOpacity={0.7}
              >
                <MaterialCommunityIcons name="arrow-left" size={rs(20)} color={INDIGO} />
              </TouchableOpacity>
            )}
            <View style={S.chatAvatarWrap}>
              {(() => {
                const chatOtherName = selected.host_id === user?.id
                  ? selected.client_name
                  : selected.client_id === user?.id
                  ? selected.host_name
                  : `${selected.client_name} \u00B7 ${selected.host_name}`;
                return (
                  <>
                    <LinearGradient
                      colors={avatarGrad(chatOtherName)}
                      start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}
                      style={S.chatAvatar}
                    >
                      <Text style={S.chatAvatarTxt}>{initials(chatOtherName)}</Text>
                    </LinearGradient>
                    <View style={S.chatOnlineDot} />
                  </>
                );
              })()}
            </View>
            <View style={S.chatTopInfo}>
              <Text style={S.chatTopName} numberOfLines={1}>
                {selected.host_id === user?.id
                  ? selected.client_name
                  : selected.client_id === user?.id
                  ? selected.host_name
                  : `${selected.client_name} \u00B7 ${selected.host_name}`}
              </Text>
              <Text style={S.chatTopStatus}>
                {selected.is_support ? "Support" : selected.property_title || "Conversation"}
              </Text>
            </View>
          </View>
          <View style={S.chatHeaderRight}>
            <LinearGradient colors={[GRAD_START, GRAD_END]} style={S.adminPill}>
              <MaterialCommunityIcons name="shield-account" size={rs(11)} color="#fff" />
              <Text style={S.adminPillTxt}>Admin</Text>
            </LinearGradient>
            <TouchableOpacity style={S.chatIconBtn} activeOpacity={0.7}>
              <MaterialCommunityIcons name="phone-outline" size={rs(20)} color={INDIGO} />
            </TouchableOpacity>
            <TouchableOpacity style={S.chatIconBtn} activeOpacity={0.7}>
              <MaterialCommunityIcons name="dots-vertical" size={rs(20)} color="#6B7280" />
            </TouchableOpacity>
          </View>
        </View>

        {/* ── Messages area ── */}
        {msgsLoading ? (
          <View style={S.msgAreaLoading}>
            <ActivityIndicator size="large" color={INDIGO} />
          </View>
        ) : (
          <FlatList
            ref={scrollRef}
            data={messages}
            keyExtractor={(m) => m.id}
            renderItem={renderBubble}
            style={S.msgArea}
            contentContainerStyle={[
              S.msgContent,
              { flexGrow: 1 },
              messages.length === 0
                ? { justifyContent: "center", alignItems: "center" }
                : { justifyContent: "flex-end" },
            ]}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="none"
            onContentSizeChange={() => scrollRef.current?.scrollToEnd({ animated: false })}
            ListEmptyComponent={
              <View style={{ alignItems: "center", gap: hp(1.5) }}>
                <LinearGradient colors={["#EEF2FF", "#F0F9FF"]} style={S.emptyChatIcon}>
                  <MaterialCommunityIcons name="chat-outline" size={rs(52)} color="#818CF8" />
                </LinearGradient>
                <Text style={S.emptyTitle}>No messages yet</Text>
                <Text style={[S.emptyTxt, { textAlign: "center" }]}>Send a message to start the conversation</Text>
              </View>
            }
          />
        )}

        {/* ── Emoji quick panel ── */}
        {showEmoji && (
          <View style={S.emojiPanel}>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={S.emojiScroll}>
              {QUICK_EMOJIS.map((emoji, i) => (
                <TouchableOpacity
                  key={i}
                  style={S.emojiBtn}
                  onPress={() => setInput(prev => prev + emoji)}
                  activeOpacity={0.6}
                >
                  <Text style={S.emojiTxt}>{emoji}</Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
          </View>
        )}

        {/* ── Input bar ── */}
        <View style={[S.chatInputBar, { paddingBottom: Math.max(insets.bottom || 0, hp(1.2)) }]}>
          <TouchableOpacity
            style={S.chatInputAction}
            onPress={() => setShowEmoji(!showEmoji)}
            activeOpacity={0.7}
          >
            <MaterialCommunityIcons
              name={showEmoji ? "keyboard-outline" : "emoticon-outline"}
              size={rs(24)}
              color={showEmoji ? INDIGO : "#9CA3AF"}
            />
          </TouchableOpacity>

          <TextInput
            style={S.chatInput}
            placeholder="Reply as admin..."
            placeholderTextColor="#9CA3AF"
            value={input}
            onChangeText={setInput}
            multiline
            maxLength={500}
            onFocus={() => setShowEmoji(false)}
          />

          {!input.trim() && (
            <>
              <TouchableOpacity style={S.chatInputAction} onPress={showAttachOptions} activeOpacity={0.7}>
                {uploadingImg ? (
                  <ActivityIndicator size="small" color={INDIGO} />
                ) : (
                  <MaterialCommunityIcons name="camera-outline" size={rs(22)} color="#9CA3AF" />
                )}
              </TouchableOpacity>
              <TouchableOpacity style={S.chatInputAction} onPress={pickImage} activeOpacity={0.7}>
                <MaterialCommunityIcons name="image-outline" size={rs(22)} color="#9CA3AF" />
              </TouchableOpacity>
            </>
          )}

          <TouchableOpacity onPress={handleAdminSend} disabled={sending || !input.trim()} activeOpacity={0.85}>
            <Animated.View style={{ transform: [{ scale: sendScaleAnim }] }}>
              <LinearGradient
                colors={input.trim() ? [GRAD_START, GRAD_END] : ["#E5E7EB", "#E5E7EB"]}
                start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}
                style={[S.chatSendBtn, input.trim() && S.chatSendBtnActive]}
              >
                {sending
                  ? <ActivityIndicator size="small" color="#fff" />
                  : <MaterialCommunityIcons name="send" size={rs(18)} color={input.trim() ? "#fff" : "#9CA3AF"} />
                }
              </LinearGradient>
            </Animated.View>
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>
    );
  };

  // ════════════════════════════════════════════════════════════════════════════
  // TICKET DETAIL PANEL
  // ════════════════════════════════════════════════════════════════════════════
  const TicketPanel = () => {
    if (!selectedTicket) return (
      <View style={[S.detailEmpty, { paddingTop: insets.top }]}>
        <View style={S.emptyIcon}>
          <MaterialCommunityIcons name="ticket-outline" size={rs(40)} color="#818CF8" />
        </View>
        <Text style={S.emptyTitle}>Select a ticket</Text>
        <Text style={S.emptyTxt}>Choose a ticket from the list to view details</Text>
      </View>
    );
    const sm = STATUS_META[selectedTicket.status] ?? STATUS_META.open;
    const isReport = selectedTicket.type === "report";
    return (
      <KeyboardAvoidingView
        style={S.detailFlex}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        keyboardVerticalOffset={Platform.OS === "ios" ? hp(9) : 0}
      >
        <View style={[S.detailBar, { paddingTop: isTablet ? hp(2) : (insets.top || 0) + hp(1) }]}>
          {!isTablet && (
            <TouchableOpacity
              onPress={() => { setSelectedTicket(null); setAdminReply(""); }}
              style={S.backBtn}
              activeOpacity={0.8}
            >
              <MaterialCommunityIcons name="arrow-left" size={rs(19)} color={INDIGO} />
            </TouchableOpacity>
          )}
          <View style={S.detailBarInfo}>
            <Text style={S.detailBarTitle} numberOfLines={1}>
              {selectedTicket.subject || "Support Ticket"}
            </Text>
            <Text style={S.detailBarSub}>{selectedTicket.user_name} \u00B7 {selectedTicket.user_role}</Text>
          </View>
          <TouchableOpacity onPress={() => cycleStatus(selectedTicket)} activeOpacity={0.75}>
            <View style={[S.statusPill, { backgroundColor: sm.bg }]}>
              <MaterialCommunityIcons name={sm.icon as any} size={rs(11)} color={sm.color} />
              <Text style={[S.statusPillTxt, { color: sm.color }]}>{sm.label}</Text>
            </View>
          </TouchableOpacity>
        </View>

        <ScrollView
          contentContainerStyle={S.ticketScroll}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          <View style={S.userInfoCard}>
            <View style={[S.userInfoAvatar, { backgroundColor: isReport ? "#FEF9EC" : "#EEF2FF" }]}>
              <MaterialCommunityIcons
                name={isReport ? "flag-outline" : "headset"}
                size={rs(22)} color={isReport ? "#F59E0B" : INDIGO}
              />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={S.userInfoName}>{selectedTicket.user_name || "Unknown"}</Text>
              <View style={S.chipRow}>
                <View style={[S.chip, { backgroundColor: selectedTicket.user_role === "host" ? "#F0FDF4" : "#EEF2FF" }]}>
                  <Text style={[S.chipTxt, { color: selectedTicket.user_role === "host" ? "#059669" : INDIGO }]}>
                    {selectedTicket.user_role}
                  </Text>
                </View>
                <View style={[S.chip, { backgroundColor: isReport ? "#FEF9EC" : "#EEF2FF" }]}>
                  <Text style={[S.chipTxt, { color: isReport ? "#F59E0B" : INDIGO }]}>
                    {isReport ? "Problem Report" : "Contact Support"}
                  </Text>
                </View>
              </View>
            </View>
            <Text style={S.ticketDateTxt}>{fmtTime(selectedTicket.created_at)}</Text>
          </View>

          <View style={S.sectionLabel}>
            <MaterialCommunityIcons name="message-text-outline" size={rs(13)} color="#9CA3AF" />
            <Text style={S.sectionLabelTxt}>User Message</Text>
          </View>
          <View style={S.msgCard}>
            <Text style={S.msgCardTxt}>{selectedTicket.message}</Text>
          </View>

          {selectedTicket.screenshot_url && (
            <>
              <View style={S.sectionLabel}>
                <MaterialCommunityIcons name="image-outline" size={rs(13)} color="#9CA3AF" />
                <Text style={S.sectionLabelTxt}>Attached Screenshot</Text>
              </View>
              <View style={S.msgCard}>
                <Image
                  source={{ uri: selectedTicket.screenshot_url }}
                  style={S.screenshotImg}
                  resizeMode="contain"
                />
              </View>
            </>
          )}

          {selectedTicket.admin_reply && (
            <>
              <View style={S.sectionLabel}>
                <MaterialCommunityIcons name="shield-account" size={rs(13)} color={INDIGO} />
                <Text style={[S.sectionLabelTxt, { color: INDIGO }]}>Your Reply</Text>
              </View>
              <LinearGradient colors={["#EEF2FF", "#E0E7FF"]} style={S.adminReplyCard}>
                <Text style={S.adminReplyTxt}>{selectedTicket.admin_reply}</Text>
              </LinearGradient>
            </>
          )}

          <View style={{ height: hp(2) }} />
        </ScrollView>

        <View style={[S.inputBar, { paddingBottom: Math.max(insets.bottom || 0, hp(1.2)) }]}>
          <TextInput
            style={S.inputField}
            placeholder="Reply to this ticket..."
            placeholderTextColor="#9CA3AF"
            value={adminReply}
            onChangeText={setAdminReply}
            multiline
            maxLength={1000}
          />
          <TouchableOpacity onPress={handleAdminReply} disabled={replying || !adminReply.trim()} activeOpacity={0.85}>
            <LinearGradient
              colors={adminReply.trim() ? [GRAD_START, GRAD_END] : ["#E5E7EB", "#E5E7EB"]}
              start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }}
              style={S.sendBtn}
            >
              {replying
                ? <ActivityIndicator size="small" color="#fff" />
                : <MaterialCommunityIcons name="send" size={rs(17)} color={adminReply.trim() ? "#fff" : "#9CA3AF"} />
              }
            </LinearGradient>
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>
    );
  };

  // ════════════════════════════════════════════════════════════════════════════
  // SIDEBAR
  // ════════════════════════════════════════════════════════════════════════════
  const SidebarContent = () => (
    <View style={[S.sidebar, isTablet && S.sidebarTablet]}>
      <LinearGradient colors={["#fff", "#F8F9FF"]} style={[S.header, { paddingTop: (insets.top || 0) + hp(1.5) }]}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: rs(10) }}>
          <AppLogo size={rs(46)} />
          <View>
            <Text style={S.title}>Support</Text>
            <Text style={S.subtitle}>
              {tab === "conversations" ? "All platform conversations" : "Support tickets & reports"}
            </Text>
          </View>
        </View>
        {tab === "conversations" && totalUnread > 0 && (
          <LinearGradient colors={[GRAD_START, GRAD_END]} style={S.headerBadge}>
            <Text style={S.headerBadgeTxt}>{totalUnread} unread</Text>
          </LinearGradient>
        )}
        {tab === "tickets" && (
          <View style={[S.headerBadge, { backgroundColor: "#EEF2FF" }]}>
            <Text style={[S.headerBadgeTxt, { color: INDIGO }]}>{tickets.filter(t => t.status === "open").length} open</Text>
          </View>
        )}
      </LinearGradient>

      <View style={S.tabToggle}>
        <TouchableOpacity
          style={[S.tabBtn, tab === "conversations" && S.tabBtnActive]}
          onPress={() => { setTab("conversations"); setSearch(""); }}
          activeOpacity={0.8}
        >
          {tab === "conversations" ? (
            <LinearGradient colors={[GRAD_START, GRAD_END]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={S.tabBtnGrad}>
              <MaterialCommunityIcons name="message-text-outline" size={rs(14)} color="#fff" />
              <Text style={S.tabBtnTxtActive}>Conversations</Text>
            </LinearGradient>
          ) : (
            <View style={S.tabBtnInner}>
              <MaterialCommunityIcons name="message-text-outline" size={rs(14)} color="#9CA3AF" />
              <Text style={S.tabBtnTxt}>Conversations</Text>
            </View>
          )}
        </TouchableOpacity>
        <TouchableOpacity
          style={[S.tabBtn, tab === "tickets" && S.tabBtnActive]}
          onPress={() => { setTab("tickets"); setSearch(""); }}
          activeOpacity={0.8}
        >
          {tab === "tickets" ? (
            <LinearGradient colors={[GRAD_START, GRAD_END]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={S.tabBtnGrad}>
              <MaterialCommunityIcons name="ticket-outline" size={rs(14)} color="#fff" />
              <Text style={S.tabBtnTxtActive}>Tickets</Text>
            </LinearGradient>
          ) : (
            <View style={S.tabBtnInner}>
              <MaterialCommunityIcons name="ticket-outline" size={rs(14)} color="#9CA3AF" />
              <Text style={S.tabBtnTxt}>Tickets</Text>
            </View>
          )}
        </TouchableOpacity>
      </View>

      <View style={S.searchWrap}>
        <MaterialCommunityIcons name="magnify" size={rs(18)} color="#9CA3AF" />
        <TextInput
          style={S.searchInput}
          placeholder={tab === "conversations" ? "Search name, property..." : "Search tickets..."}
          placeholderTextColor="#9CA3AF"
          value={search}
          onChangeText={setSearch}
          autoCapitalize="none"
        />
        {search.length > 0 && (
          <TouchableOpacity onPress={() => setSearch("")}>
            <MaterialCommunityIcons name="close-circle" size={rs(16)} color="#C4C4D4" />
          </TouchableOpacity>
        )}
      </View>

      {tab === "conversations" ? (
        loading ? (
          <View style={S.center}>
            <ActivityIndicator size="large" color={INDIGO} />
            <Text style={S.loadingTxt}>Loading conversations...</Text>
          </View>
        ) : filtered.length === 0 ? (
          <View style={S.center}>
            <View style={S.emptyIcon}>
              <MaterialCommunityIcons name="message-outline" size={rs(32)} color={INDIGO} />
            </View>
            <Text style={S.emptyTitle}>{search ? "No results found" : "No conversations yet"}</Text>
            <Text style={S.emptyTxt}>{search ? "Try a different search term" : "Platform conversations will appear here"}</Text>
          </View>
        ) : (
          <FlatList
            data={filtered}
            keyExtractor={i => i.id}
            renderItem={renderConvItem}
            contentContainerStyle={S.list}
            showsVerticalScrollIndicator={false}
            refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={INDIGO} />}
          />
        )
      ) : (
        ticketsLoading ? (
          <View style={S.center}>
            <ActivityIndicator size="large" color={INDIGO} />
            <Text style={S.loadingTxt}>Loading tickets...</Text>
          </View>
        ) : filteredTickets.length === 0 ? (
          <View style={S.center}>
            <View style={S.emptyIcon}>
              <MaterialCommunityIcons name="ticket-outline" size={rs(32)} color={INDIGO} />
            </View>
            <Text style={S.emptyTitle}>{search ? "No results found" : "No tickets yet"}</Text>
            <Text style={S.emptyTxt}>{search ? "Try a different search term" : "Support tickets will appear here"}</Text>
          </View>
        ) : (
          <FlatList
            data={filteredTickets}
            keyExtractor={i => i.id}
            renderItem={renderTicketItem}
            contentContainerStyle={S.list}
            showsVerticalScrollIndicator={false}
            refreshControl={<RefreshControl refreshing={ticketsLoading} onRefresh={fetchTickets} tintColor={INDIGO} />}
          />
        )
      )}
    </View>
  );

  // ════════════════════════════════════════════════════════════════════════════
  // LAYOUT
  // ════════════════════════════════════════════════════════════════════════════
  if (isTablet) {
    return (
      <View style={S.desktopLayout}>
        {SidebarContent()}
        <View style={S.detailPanel}>
          {tab === "conversations" ? ChatPanel() : TicketPanel()}
        </View>
        {previewImg && <ImagePreviewModal uri={previewImg} visible onClose={() => setPreviewImg(null)} />}
      </View>
    );
  }

  if (showChat && selected) return (
    <View style={S.screen}>
      {ChatPanel()}
      {previewImg && <ImagePreviewModal uri={previewImg} visible onClose={() => setPreviewImg(null)} />}
    </View>
  );
  if (selectedTicket) return TicketPanel();
  return <View style={S.screen}>{SidebarContent()}</View>;
}

const S = StyleSheet.create({
  screen: { flex: 1, backgroundColor: BG },

  // ── Layout ─────────────────────────────────────────────────────────────────
  desktopLayout:  { flex: 1, flexDirection: "row", backgroundColor: BG },
  sidebar:        { flex: 1, backgroundColor: "#fff" },
  sidebarTablet:  { width: wp(36), flex: undefined as any, borderRightWidth: 1, borderRightColor: "#F1F5F9" },
  detailPanel:    { flex: 1 },
  detailFlex:     { flex: 1, backgroundColor: BG },
  detailEmpty:    { flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: BG, gap: hp(1.5) },

  // ── Header ──────────────────────────────────────────────────────────────────
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: wp(5),
    paddingTop: hp(6),
    paddingBottom: hp(2),
    borderBottomWidth: 1,
    borderBottomColor: "#EEF2FF",
  },
  title:    { fontSize: rs(22), fontWeight: "800", color: "#1F2937" },
  subtitle: { fontSize: rs(12), color: "#9CA3AF", marginTop: hp(0.2) },
  headerBadge: {
    paddingHorizontal: wp(3),
    paddingVertical: hp(0.5),
    borderRadius: 50,
  },
  headerBadgeTxt: { fontSize: rs(11), fontWeight: "700", color: "#fff" },

  // ── Tab toggle ──────────────────────────────────────────────────────────────
  tabToggle: {
    flexDirection: "row",
    marginHorizontal: wp(4.5),
    marginTop: hp(1.8),
    backgroundColor: "#F1F5F9",
    borderRadius: 14,
    padding: 4,
    gap: 4,
  },
  tabBtn:       { flex: 1, borderRadius: 11, overflow: "hidden" },
  tabBtnActive: {},
  tabBtnGrad:   { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: wp(1.5), paddingVertical: hp(1.1) },
  tabBtnInner:  { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: wp(1.5), paddingVertical: hp(1.1) },
  tabBtnTxt:       { fontSize: rs(12.5), fontWeight: "600", color: "#9CA3AF" },
  tabBtnTxtActive: { fontSize: rs(12.5), fontWeight: "700", color: "#fff" },

  // ── Search ──────────────────────────────────────────────────────────────────
  searchWrap: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#F3F4F6",
    marginHorizontal: wp(4.5),
    marginVertical: hp(1.5),
    paddingHorizontal: wp(4),
    paddingVertical: hp(1),
    borderRadius: 50,
    gap: wp(2),
  },
  searchInput: { flex: 1, fontSize: rs(13.5), color: "#1F2937", padding: 0 },

  // ── List ────────────────────────────────────────────────────────────────────
  list: { paddingHorizontal: wp(3.5), paddingBottom: hp(4) },

  // ── Card ────────────────────────────────────────────────────────────────────
  card: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#fff",
    paddingHorizontal: wp(3.5),
    paddingVertical: hp(1.5),
    borderRadius: 16,
    gap: wp(3),
    marginTop: hp(0.8),
    overflow: "hidden",
    shadowColor: "#4F46E5",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2,
  },
  cardActive: {},
  cardAvatarWrap: { position: "relative", flexShrink: 0 },
  cardAvatar: {
    width: rs(46), height: rs(46), borderRadius: rs(23),
    alignItems: "center", justifyContent: "center",
  },
  cardAvatarTxt: { fontSize: rs(15), fontWeight: "800", color: "#fff" },
  cardAvatarIcon: {
    width: rs(46), height: rs(46), borderRadius: rs(23),
    alignItems: "center", justifyContent: "center",
  },
  cardOnlineDot: {
    position: "absolute", bottom: 1, right: 1,
    width: rs(12), height: rs(12), borderRadius: rs(6),
    backgroundColor: "#10B981", borderWidth: 2.5, borderColor: "#fff",
  },
  cardBody:      { flex: 1 },
  cardTopRow:    { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  cardTitle:     { fontSize: rs(14), fontWeight: "700", color: "#1F2937", flex: 1, marginRight: wp(2) },
  cardTime:      { fontSize: rs(10.5), color: "#C4C4D4", fontWeight: "500" },
  propRow:       { flexDirection: "row", alignItems: "center", gap: 4, marginTop: hp(0.3) },
  propTxt:       { fontSize: rs(11), color: INDIGO, fontWeight: "600" },
  cardBottomRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: hp(0.4) },
  cardPreview:   { fontSize: rs(12), color: "#9CA3AF", flex: 1 },
  cardPreviewBold: { color: "#374151", fontWeight: "600" },
  badge:    { minWidth: rs(20), height: rs(20), borderRadius: rs(10), alignItems: "center", justifyContent: "center", paddingHorizontal: 5 },
  badgeTxt: { fontSize: rs(9.5), fontWeight: "800", color: "#fff" },
  chipRow:  { flexDirection: "row", gap: wp(1.5), marginTop: hp(0.4), flexWrap: "wrap" },
  chip:     { borderRadius: 50, paddingHorizontal: wp(2.5), paddingVertical: 3, flexDirection: "row", alignItems: "center", gap: 4 },
  chipTxt:  { fontSize: rs(10), fontWeight: "700" },

  // ── Chat top bar (Messenger style) ──────────────────────────────────────────
  chatTopBar:      { flexDirection: "row", alignItems: "center", justifyContent: "space-between", backgroundColor: "#fff", paddingHorizontal: wp(3), paddingBottom: hp(1.5), borderBottomWidth: 1, borderBottomColor: "#F1F5F9", shadowColor: "#000", shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.06, shadowRadius: 8, elevation: 4 },
  chatHeaderLeft:  { flexDirection: "row", alignItems: "center", gap: wp(2), flex: 1 },
  chatHeaderRight: { flexDirection: "row", alignItems: "center", gap: wp(0.5) },
  chatBackBtn:     { width: rs(36), height: rs(36), borderRadius: rs(18), backgroundColor: "#EEF2FF", alignItems: "center", justifyContent: "center" },
  chatAvatarWrap:  { position: "relative" },
  chatAvatar:      { width: rs(42), height: rs(42), borderRadius: rs(21), alignItems: "center", justifyContent: "center" },
  chatAvatarTxt:   { fontSize: rs(15), fontWeight: "800", color: "#fff" },
  chatOnlineDot:   { position: "absolute", bottom: 1, right: 1, width: rs(12), height: rs(12), borderRadius: rs(6), backgroundColor: "#10B981", borderWidth: 2.5, borderColor: "#fff" },
  chatTopInfo:     { flex: 1 },
  chatTopName:     { fontSize: rs(15), fontWeight: "800", color: "#1F2937" },
  chatTopStatus:   { fontSize: rs(11), fontWeight: "600", color: "#9CA3AF", marginTop: 1 },
  chatIconBtn:     { width: rs(36), height: rs(36), borderRadius: rs(18), alignItems: "center", justifyContent: "center" },

  // ── Detail bar (ticket top bar) ────────────────────────────────────────────
  detailBar: {
    flexDirection: "row",
    alignItems: "center",
    gap: wp(3),
    paddingHorizontal: wp(4),
    paddingTop: hp(6),
    paddingBottom: hp(1.8),
    backgroundColor: "#fff",
    borderBottomWidth: 1,
    borderBottomColor: "#EEF2FF",
    shadowColor: "#000", shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.06, shadowRadius: 8, elevation: 4,
  },
  backBtn: {
    width: rs(36), height: rs(36), borderRadius: rs(18),
    backgroundColor: "#EEF2FF", alignItems: "center", justifyContent: "center",
  },
  detailBarInfo:  { flex: 1 },
  detailBarTitle: { fontSize: rs(14.5), fontWeight: "700", color: "#1F2937" },
  detailBarSub:   { fontSize: rs(11.5), color: "#9CA3AF", marginTop: 2 },
  adminPill: {
    flexDirection: "row", alignItems: "center", gap: 4,
    paddingHorizontal: wp(2.5), paddingVertical: hp(0.5), borderRadius: 50,
  },
  adminPillTxt: { fontSize: rs(10.5), color: "#fff", fontWeight: "700" },
  statusPill: {
    flexDirection: "row", alignItems: "center", gap: 4,
    paddingHorizontal: wp(2.5), paddingVertical: hp(0.5), borderRadius: 50,
  },
  statusPillTxt: { fontSize: rs(10.5), fontWeight: "700" },

  // ── Chat messages ───────────────────────────────────────────────────────────
  msgArea:        { flex: 1 },
  msgAreaLoading: { flex: 1, alignItems: "center", justifyContent: "center" },
  msgContent:     { paddingHorizontal: wp(3.5), paddingTop: hp(1.5), paddingBottom: hp(3) },
  emptyChatIcon:  { width: rs(96), height: rs(96), borderRadius: rs(28), alignItems: "center", justifyContent: "center", marginBottom: hp(1) },

  // Time separator
  timeSepWrap: { flexDirection: "row", alignItems: "center", marginVertical: hp(1.8), gap: wp(2.5) },
  timeSepLine: { flex: 1, height: StyleSheet.hairlineWidth, backgroundColor: "#E5E7EB" },
  timeSepChip: { backgroundColor: "#F3F4F6", borderRadius: 20, paddingHorizontal: wp(3), paddingVertical: hp(0.4) },
  timeSepTxt:  { fontSize: rs(10.5), color: "#9CA3AF", fontWeight: "600" },

  // Bubble rows
  bubbleRow:       { flexDirection: "row", alignItems: "flex-end", gap: wp(1.5) },
  bubbleRowMe:     { flexDirection: "row-reverse" },
  bubbleRowOther:  { flexDirection: "row" },

  bubbleAvatarWrap: { marginBottom: rs(18) + hp(0.5) },
  bubbleAvatarSmall: {
    width: rs(30), height: rs(30), borderRadius: rs(15),
    alignItems: "center", justifyContent: "center",
  },
  bubbleAvatarSmallTxt: { fontSize: rs(10), fontWeight: "800", color: "#fff" },

  bubbleSender: { fontSize: rs(10.5), fontWeight: "700", color: INDIGO, marginBottom: hp(0.2), marginLeft: wp(1) },

  bubble: {
    borderRadius: 20,
    paddingHorizontal: wp(4),
    paddingVertical: hp(1.1),
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.07,
    shadowRadius: 6,
    elevation: 2,
  },
  bubbleMe:           { borderBottomRightRadius: 5, backgroundColor: "transparent" },
  bubbleMeGrouped:    { borderBottomRightRadius: 20 },
  bubbleOther:        { borderBottomLeftRadius: 5, backgroundColor: "#fff" },
  bubbleOtherGrouped: { borderBottomLeftRadius: 20 },
  bubbleMeTxt:        { fontSize: rs(14), color: "#fff", lineHeight: rs(14) * 1.5 },
  bubbleOtherTxt:     { fontSize: rs(14), color: "#1F2937", lineHeight: rs(14) * 1.5 },

  // Image bubbles
  bubbleImg: {
    borderRadius: 16,
    overflow: "hidden",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 3,
  },
  bubbleImgMe:    { borderBottomRightRadius: 5 },
  bubbleImgOther: { backgroundColor: "#fff", borderBottomLeftRadius: 5 },
  bubbleImgInner: { width: wp(55), height: wp(40), borderRadius: 12 },

  // Bubble footer
  bubbleFooter:       { flexDirection: "row", alignItems: "center", gap: 3, marginTop: hp(0.3) },
  bubbleFooterMe:     { justifyContent: "flex-end", paddingRight: 2 },
  bubbleFooterOther:  { justifyContent: "flex-start", paddingLeft: 2 },
  bubbleTimeTxt:      { fontSize: rs(10), color: "#9CA3AF", fontWeight: "500" },

  // ── Emoji panel ─────────────────────────────────────────────────────────────
  emojiPanel: {
    backgroundColor: "#fff",
    borderTopWidth: 1,
    borderTopColor: "#F1F5F9",
    paddingVertical: hp(1),
  },
  emojiScroll: {
    paddingHorizontal: wp(3),
    gap: wp(1),
  },
  emojiBtn: {
    width: rs(42), height: rs(42),
    borderRadius: rs(12),
    backgroundColor: "#F9FAFB",
    alignItems: "center", justifyContent: "center",
  },
  emojiTxt: { fontSize: rs(22) },

  // ── Image preview modal ────────────────────────────────────────────────────
  imgModalBg: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.9)",
    alignItems: "center",
    justifyContent: "center",
  },
  imgModalWrap: { width: "90%", height: "70%", position: "relative" },
  imgModalImg:  { width: "100%", height: "100%", borderRadius: 12 },
  imgModalClose: {
    position: "absolute", top: -rs(20), right: 0,
    width: rs(40), height: rs(40), borderRadius: rs(20),
    backgroundColor: "rgba(255,255,255,0.2)",
    alignItems: "center", justifyContent: "center",
  },

  // ── Ticket detail scroll ────────────────────────────────────────────────────
  ticketScroll: { padding: wp(4.5), paddingBottom: hp(2) },

  userInfoCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: wp(3),
    backgroundColor: "#fff",
    borderRadius: 18,
    padding: wp(4),
    marginBottom: hp(2),
    shadowColor: "#4F46E5",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 8,
    elevation: 2,
  },
  userInfoAvatar: {
    width: rs(48), height: rs(48), borderRadius: rs(15),
    alignItems: "center", justifyContent: "center",
  },
  userInfoName: { fontSize: rs(14), fontWeight: "700", color: "#1F2937", marginBottom: hp(0.4) },
  ticketDateTxt: { fontSize: rs(11), color: "#C4C4D4" },

  sectionLabel: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginBottom: hp(0.8),
    marginLeft: wp(1),
  },
  sectionLabelTxt: { fontSize: rs(11), fontWeight: "700", color: "#9CA3AF", textTransform: "uppercase", letterSpacing: 0.5 },

  msgCard: {
    backgroundColor: "#fff",
    borderRadius: 16,
    padding: wp(4),
    marginBottom: hp(1.8),
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 4,
    elevation: 1,
  },
  msgCardTxt: { fontSize: rs(14), color: "#1F2937", lineHeight: rs(14) * 1.65 },

  adminReplyCard: {
    borderRadius: 16,
    padding: wp(4),
    marginBottom: hp(1.8),
  },
  adminReplyTxt: { fontSize: rs(14), color: INDIGO, lineHeight: rs(14) * 1.65, fontWeight: "500" },

  screenshotImg: { width: "100%", height: hp(22), borderRadius: 12 },

  // ── Chat input bar (WhatsApp style) ─────────────────────────────────────────
  chatInputBar:     { flexDirection: "row", alignItems: "flex-end", gap: wp(1.5), backgroundColor: "#fff", paddingHorizontal: wp(3), paddingTop: hp(1), borderTopWidth: 1, borderTopColor: "#F1F5F9", shadowColor: "#000", shadowOffset: { width: 0, height: -3 }, shadowOpacity: 0.05, shadowRadius: 8, elevation: 5 },
  chatInputAction:  { width: rs(38), height: rs(38), alignItems: "center", justifyContent: "center", marginBottom: hp(0.3) },
  chatInput:        { flex: 1, backgroundColor: "#F3F4F6", borderRadius: 22, paddingHorizontal: wp(4), paddingTop: hp(1), paddingBottom: hp(1), fontSize: rs(14), color: "#1F2937", maxHeight: hp(13), lineHeight: rs(14) * 1.45 },
  chatSendBtn:      { width: rs(42), height: rs(42), borderRadius: rs(21), alignItems: "center", justifyContent: "center", marginBottom: hp(0.3) },
  chatSendBtnActive:{ shadowColor: GRAD_END, shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.35, shadowRadius: 10, elevation: 6 },

  // ── Ticket input bar ───────────────────────────────────────────────────────
  inputBar: {
    flexDirection: "row",
    alignItems: "flex-end",
    gap: wp(2),
    paddingHorizontal: wp(4),
    paddingVertical: hp(1.2),
    backgroundColor: "#fff",
    borderTopWidth: 1,
    borderTopColor: "#EEF2FF",
  },
  inputField: {
    flex: 1,
    backgroundColor: "#F9FAFB",
    borderWidth: 1,
    borderColor: "#E5E7EB",
    borderRadius: 14,
    paddingHorizontal: wp(4),
    paddingVertical: hp(1.1),
    fontSize: rs(14),
    color: "#1F2937",
    maxHeight: hp(12),
  },
  sendBtn: {
    width: rs(44), height: rs(44),
    borderRadius: rs(14),
    alignItems: "center", justifyContent: "center",
  },

  // ── States ──────────────────────────────────────────────────────────────────
  center:     { flex: 1, alignItems: "center", justifyContent: "center", gap: wp(2.5), paddingTop: hp(8) },
  emptyIcon:  { width: rs(68), height: rs(68), borderRadius: rs(20), backgroundColor: "#EEF2FF", alignItems: "center", justifyContent: "center", marginBottom: hp(0.5) },
  emptyTitle: { fontSize: rs(15), fontWeight: "700", color: "#374151" },
  emptyTxt:   { fontSize: rs(13), color: "#9CA3AF", textAlign: "center", paddingHorizontal: wp(8) },
  loadingTxt: { fontSize: rs(13.5), color: "#9CA3AF" },
});

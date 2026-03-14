import { useEffect, useRef, useState, useCallback, useMemo } from "react";
import { useLocalSearchParams, useNavigation } from "expo-router";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  FlatList,
  TouchableOpacity,
  TextInput,
  KeyboardAvoidingView,
  Keyboard,
  Platform,
  Animated,
  Dimensions,
  ActivityIndicator,
  Image,
  BackHandler,
  Alert,
  Pressable,
  Modal,
  StatusBar,
  useWindowDimensions,
} from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useAuth } from "@/src/features/auth/AuthContext";
import { useLanguage } from "@/src/features/auth/LanguageContext";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import * as ImagePicker from "expo-image-picker";
import { useConversations, type Conversation } from "@/src/hooks/useConversations";
import { useMessages, type Message } from "@/src/hooks/useMessages";
import NewConversationModal, { type NewConversationResult } from "@/src/components/NewConversationModal";

// ── Responsive (static fallback for StyleSheet) ──────────────────────────────
const { width: W_INIT } = Dimensions.get("window");
const wp  = (p: number) => (W_INIT * p) / 100;
const hp  = (p: number) => (Dimensions.get("window").height * p) / 100;
const rs  = (n: number) => Math.round(n * Math.min(W_INIT / 375, 1.4));

// Dynamic helpers — called inside the component with live width
const dwp = (p: number, w: number) => (w * p) / 100;
const drs = (n: number, w: number) => Math.round(n * Math.min(w / 375, 1.4));

// ── Theme ─────────────────────────────────────────────────────────────────────
const INDIGO     = "#4F46E5";
const GRAD_START = "#38BDF8";
const GRAD_END   = "#6366F1";
const BG         = "#EDF0F8";

// Types are imported from hooks (useConversations, useMessages)


// ── Helpers ───────────────────────────────────────────────────────────────────
function getInitials(name: string) {
  return name.split(" ").map(p => p[0]?.toUpperCase()).slice(0, 2).join("");
}

const AVATAR_COLORS: [string, string][] = [
  ["#38BDF8", "#6366F1"], ["#34D399", "#059669"],
  ["#F472B6", "#EC4899"], ["#FB923C", "#F59E0B"],
  ["#818CF8", "#4F46E5"],
];
function avatarGrad(name: string): [string, string] {
  return AVATAR_COLORS[(name.charCodeAt(0) || 0) % AVATAR_COLORS.length];
}

function fmtTime(iso: string) {
  const d = new Date(iso);
  const now = new Date();
  const diffMs = now.getTime() - d.getTime();
  const diffH  = diffMs / 3_600_000;
  if (diffH < 1)  return `${Math.max(1, Math.round(diffMs / 60_000))}m`;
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

// ── Sub-components ────────────────────────────────────────────────────────────
function AvatarView({ name, size = 48, uri }: { name: string; size?: number; uri?: string | null }) {
  if (uri) return <Image source={{ uri }} style={{ width: rs(size), height: rs(size), borderRadius: rs(size / 2) }} />;
  const [c1, c2] = avatarGrad(name || "U");
  return (
    <LinearGradient colors={[c1, c2]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}
      style={{ width: rs(size), height: rs(size), borderRadius: rs(size / 2), alignItems: "center", justifyContent: "center" }}>
      <Text style={{ fontSize: rs(size * 0.33), fontWeight: "800", color: "#fff" }}>{getInitials(name || "U")}</Text>
    </LinearGradient>
  );
}

function SkeletonRow({ pulse }: { pulse: Animated.Value }) {
  const bg = pulse.interpolate({ inputRange: [0, 1], outputRange: ["#F1F5F9", "#E2E8F0"] });
  return (
    <View style={SK.row}>
      <Animated.View style={[SK.avatar, { backgroundColor: bg }]} />
      <View style={SK.lines}>
        <Animated.View style={[SK.lineA, { backgroundColor: bg }]} />
        <Animated.View style={[SK.lineB, { backgroundColor: bg }]} />
      </View>
    </View>
  );
}
const SK = StyleSheet.create({
  row:    { flexDirection: "row", alignItems: "center", padding: wp(4), gap: wp(3) },
  avatar: { width: rs(48), height: rs(48), borderRadius: rs(24) },
  lines:  { flex: 1, gap: hp(0.8) },
  lineA:  { height: rs(12), borderRadius: 6, width: "55%" },
  lineB:  { height: rs(10), borderRadius: 6, width: "75%" },
});

function TypingDots() {
  const dots = useMemo(() => [
    new Animated.Value(0),
    new Animated.Value(0),
    new Animated.Value(0),
  ], []);
  useEffect(() => {
    dots.forEach((a, i) =>
      Animated.loop(Animated.sequence([
        Animated.delay(i * 180),
        Animated.timing(a, { toValue: 1, duration: 280, useNativeDriver: true }),
        Animated.timing(a, { toValue: 0, duration: 280, useNativeDriver: true }),
        Animated.delay(560),
      ])).start()
    );
  }, [dots]);
  return (
    <View style={TY.wrap}>
      {dots.map((a, i) => (
        <Animated.View key={i} style={[TY.dot, {
          opacity: a,
          transform: [{ translateY: a.interpolate({ inputRange: [0, 1], outputRange: [0, -5] }) }],
        }]} />
      ))}
    </View>
  );
}
const TY = StyleSheet.create({
  wrap: { flexDirection: "row", gap: 5, alignItems: "center", paddingHorizontal: wp(4), paddingVertical: hp(1.2), backgroundColor: "#fff", borderRadius: 20, borderBottomLeftRadius: 4, alignSelf: "flex-start", shadowColor: "#000", shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.06, shadowRadius: 6, elevation: 2 },
  dot:  { width: rs(7), height: rs(7), borderRadius: rs(3.5), backgroundColor: "#9CA3AF" },
});

// Fade + slide-up animation wrapper for message bubbles
function AnimatedBubble({ children }: { children: React.ReactNode }) {
  const opacity    = useRef(new Animated.Value(0)).current;
  const translateY = useRef(new Animated.Value(10)).current;
  useEffect(() => {
    Animated.parallel([
      Animated.timing(opacity,    { toValue: 1, duration: 220, useNativeDriver: true }),
      Animated.spring(translateY, { toValue: 0, tension: 130, friction: 9, useNativeDriver: true }),
    ]).start();
  }, []);
  return (
    <Animated.View style={{ opacity, transform: [{ translateY }] }}>
      {children}
    </Animated.View>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
export default function MessagesScreen() {
  const router   = useRouter();
  const { user } = useAuth();
  const { t, isRTL } = useLanguage();
  const insets = useSafeAreaInsets();
  const navigation = useNavigation();
  const { width: winW } = useWindowDimensions();
  const isTablet = winW >= 768;

  const role       = user?.user_metadata?.role || "client";
  const isHostUser = role === "host";

  const { conversationId: paramConvId, initialMessage } = useLocalSearchParams<{ conversationId?: string; initialMessage?: string }>();

  const [activeConv,  setActiveConv]  = useState<Conversation | null>(null);
  const [input,       setInput]       = useState("");
  const [showTyping,  setShowTyping]  = useState(false);
  const [showChat,    setShowChat]    = useState(false);
  const [searchText,  setSearchText]  = useState("");
  const [showNewConv, setShowNewConv] = useState(false);
  const [previewImg,  setPreviewImg]  = useState<string | null>(null);
  const [kbHeight,    setKbHeight]    = useState(0);

  // Hide the host tab bar when a chat is open (no tab bar inside conversation)
  useEffect(() => {
    navigation.setOptions({
      tabBarStyle: showChat ? { display: "none" } : undefined,
    } as any);
  }, [showChat, navigation]);

  const scrollRef       = useRef<FlatList<Message>>(null);
  const fadeAnim        = useRef(new Animated.Value(1)).current;
  const slideAnim       = useRef(new Animated.Value(0)).current;
  const pulseAnim       = useRef(new Animated.Value(0)).current;
  const sendScaleAnim   = useRef(new Animated.Value(1)).current;
  // Guard: auto-open each paramConvId only once even when `conversations` array re-renders
  const paramConvOpenedRef = useRef<string | null>(null);

  // ── Data hooks ─────────────────────────────────────────────────────────────
  const {
    conversations,
    isLoading: loadingConvs,
    totalUnread,
    resetUnread,
  } = useConversations(user?.id, isHostUser);

  const onNewMessage = useCallback(() => {
    setShowTyping(false);
    setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 80);
  }, []);

  const {
    messages,
    isLoading: loadingMsgs,
    sendMessage,
    sendImageMessage,
    isSending: sending,
    deleteMessage,
  } = useMessages(activeConv?.id, isHostUser, user?.id, onNewMessage);

  // Android hardware back
  useEffect(() => {
    if (isTablet) return;
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      if (showChat) { setShowChat(false); return true; }
      return false;
    });
    return () => sub.remove();
  }, [showChat]);

  useEffect(() => {
    Animated.loop(Animated.sequence([
      Animated.timing(pulseAnim, { toValue: 1, duration: 700, useNativeDriver: false }),
      Animated.timing(pulseAnim, { toValue: 0, duration: 700, useNativeDriver: false }),
    ])).start();
  }, [pulseAnim]);

  useEffect(() => {
    Animated.parallel([
      Animated.timing(fadeAnim,  { toValue: 1, duration: 400, useNativeDriver: true }),
      Animated.timing(slideAnim, { toValue: 0, duration: 400, useNativeDriver: true }),
    ]).start();
  }, [fadeAnim, slideAnim]);

  // Android: track keyboard height manually (edge-to-edge KAV is unreliable)
  useEffect(() => {
    if (Platform.OS !== "android") return;
    const show = Keyboard.addListener("keyboardDidShow", e => setKbHeight(e.endCoordinates.height));
    const hide = Keyboard.addListener("keyboardDidHide", () => setKbHeight(0));
    return () => { show.remove(); hide.remove(); };
  }, []);

  // ── Auto-open conversation from URL param ─────────────────────────────────
  // Guard via ref: only open once per unique paramConvId even when the
  // conversations array re-renders (e.g. after realtime invalidation).
  useEffect(() => {
    if (!paramConvId || loadingConvs || conversations.length === 0) return;
    if (paramConvOpenedRef.current === paramConvId) return;
    const target = conversations.find(c => c.id === paramConvId);
    if (target) {
      paramConvOpenedRef.current = paramConvId;
      openConversation(target);
      // Pre-fill input with message from property detail (e.g. booking request)
      if (initialMessage) setInput(initialMessage as string);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [paramConvId, loadingConvs, conversations]);

  // Scroll to bottom when a new conversation is opened
  useEffect(() => {
    if (!activeConv || loadingMsgs) return;
    setTimeout(() => scrollRef.current?.scrollToEnd({ animated: false }), 120);
  }, [activeConv?.id, loadingMsgs]);

  // ── Actions ───────────────────────────────────────────────────────────────
  const openConversation = useCallback((conv: Conversation) => {
    setActiveConv(conv);
    setInput("");
    resetUnread(conv.id);          // DB update + cache patch — no refetch loop
    if (!isTablet) setShowChat(true);
  }, [resetUnread, isTablet]);

  function handleNewConvStart({ convId, otherUser }: NewConversationResult) {
    setShowNewConv(false);
    const hostId   = isHostUser ? user!.id    : otherUser.id;
    const clientId = isHostUser ? otherUser.id : user!.id;
    const minimalConv: Conversation = {
      id: convId,
      host_id: hostId,
      client_id: clientId,
      property_id: null,
      last_message: null,
      last_message_at: new Date().toISOString(),
      unread_count: 0,
      client_name: otherUser.full_name,
      client_avatar: otherUser.avatar_url ?? null,
      property_title: null,
      is_online: false,
    };
    openConversation(minimalConv);
  }

  const handleSend = useCallback(() => {
    if (!input.trim() || !activeConv || !user) return;
    const text  = input.trim();
    const recvId = isHostUser ? activeConv.client_id : activeConv.host_id;
    setInput("");
    Animated.sequence([
      Animated.timing(sendScaleAnim, { toValue: 0.82, duration: 80, useNativeDriver: true }),
      Animated.spring(sendScaleAnim, { toValue: 1, tension: 220, friction: 5, useNativeDriver: true }),
    ]).start();
    sendMessage(text, recvId);
    setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 80);
  }, [input, activeConv, user, isHostUser, sendMessage, sendScaleAnim]);

  // ── Pick & send image ─────────────────────────────────────────────────────
  const handlePickImage = useCallback(async () => {
    if (!activeConv || !user) return;
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== "granted") {
      Alert.alert("Permission required", "Please allow access to your photos.");
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      quality: 0.8,
      allowsEditing: false,
    });
    if (result.canceled || !result.assets[0]) return;
    const uri = result.assets[0].uri;
    const recvId = isHostUser ? activeConv.client_id : activeConv.host_id;
    sendImageMessage(uri, recvId);
    setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 80);
  }, [activeConv, user, isHostUser, sendImageMessage]);

  // ── Long-press message options ────────────────────────────────────────────
  const handleMsgLongPress = useCallback((msg: Message, isMyMessage: boolean) => {
    const buttons: any[] = [
      { text: "Copy Text", onPress: () => {} },
      { text: "Forward",   onPress: () => {} },
    ];
    if (isMyMessage && !msg.id.startsWith("opt_")) {
      buttons.push({ text: "Delete", style: "destructive", onPress: () => deleteMessage(msg.id) });
    }
    buttons.push({ text: "Cancel", style: "cancel" });
    Alert.alert("Message", undefined, buttons);
  }, [deleteMessage]);

  // ── Filtered conversations ────────────────────────────────────────────────
  const filtered = useMemo(() =>
    searchText.trim()
      ? conversations.filter(c =>
          c.client_name.toLowerCase().includes(searchText.toLowerCase()) ||
          (c.property_title ?? "").toLowerCase().includes(searchText.toLowerCase()))
      : conversations,
  [searchText, conversations]);

  // ── Conversation item ─────────────────────────────────────────────────────
  const renderConvItem = (conv: Conversation) => {
    const isActive = activeConv?.id === conv.id;
    return (
      <TouchableOpacity
        key={conv.id}
        style={[S.convItem, isActive && S.convItemActive, isRTL && S.convItemRTL]}
        onPress={() => openConversation(conv)}
        activeOpacity={0.75}
      >
        {isActive && <LinearGradient colors={["#EEF2FF", "#F0F9FF"]} style={StyleSheet.absoluteFill} />}
        <View style={S.convAvatarWrap}>
          <AvatarView name={conv.client_name} size={46} uri={conv.client_avatar} />
          {conv.is_online && <View style={[S.onlineDot, isRTL && S.onlineDotRTL]} />}
        </View>
        <View style={[S.convBody, isRTL && S.convBodyRTL]}>
          <View style={[S.convTopRow, isRTL && S.rowReverse]}>
            <Text style={[S.convName, isRTL && S.textRight]} numberOfLines={1}>{conv.client_name}</Text>
            <Text style={S.convTime}>{conv.last_message_at ? fmtTime(conv.last_message_at) : ""}</Text>
          </View>
          {conv.property_title && (
            <Text style={[S.convProp, isRTL && S.textRight]} numberOfLines={1}>{conv.property_title}</Text>
          )}
          <View style={[S.convBottomRow, isRTL && S.rowReverse]}>
            <Text style={[S.convPreview, conv.unread_count > 0 && S.convPreviewUnread, isRTL && S.textRight]} numberOfLines={1}>
              {conv.last_message ?? t("msg_no_messages")}
            </Text>
            {conv.unread_count > 0 && (
              <LinearGradient colors={[GRAD_START, GRAD_END]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={S.unreadBadge}>
                <Text style={S.unreadTxt}>{conv.unread_count > 9 ? "9+" : conv.unread_count}</Text>
              </LinearGradient>
            )}
          </View>
        </View>
      </TouchableOpacity>
    );
  };

  // ── Message bubble ────────────────────────────────────────────────────────
  const renderBubble = (msg: Message, idx: number) => {
    const isMe  = msg.sender_id === user?.id || msg.sender_id === "HOST";
    const isOpt = msg.id.startsWith("opt_");

    // Time separator: show when >5 min gap or first message
    const showTimeSep = idx === 0 ||
      (new Date(msg.created_at).getTime() - new Date(messages[idx - 1].created_at).getTime()) > 300_000;

    // Group consecutive messages from same sender (<90 sec apart, no time sep)
    const isGrouped = idx > 0 && !showTimeSep &&
      messages[idx - 1].sender_id === msg.sender_id &&
      (new Date(msg.created_at).getTime() - new Date(messages[idx - 1].created_at).getTime()) < 90_000;

    // Read receipt icon
    const receiptIcon  = isOpt ? "check" : "check-all";
    const receiptColor = isOpt ? "#9CA3AF" : msg.is_read ? "#38BDF8" : "#9CA3AF";

    // RTL bubble alignment (flip for RTL)
    const rowStyle = isRTL
      ? isMe ? S.bubbleRow : S.bubbleRowMe
      : isMe ? S.bubbleRowMe : S.bubbleRow;

    const avatarPlaceholderW = rs(28) + wp(2);

    return (
      <AnimatedBubble key={msg.id}>
        {showTimeSep && (
          <View style={S.timeSepWrap}>
            <View style={S.timeSepLine} />
            <View style={S.timeSepChip}>
              <Text style={S.timeSepTxt}>{fmtGroupLabel(msg.created_at)}</Text>
            </View>
            <View style={S.timeSepLine} />
          </View>
        )}

        <View style={[S.bubbleRow, rowStyle, { marginTop: isGrouped ? hp(0.15) : hp(0.7) }]}>
          {/* Incoming: show avatar or spacer */}
          {!isMe && (
            isGrouped
              ? <View style={{ width: avatarPlaceholderW }} />
              : <View style={S.bubbleAvatarWrap}>
                  <AvatarView name={activeConv?.client_name ?? "G"} size={28} uri={activeConv?.client_avatar} />
                </View>
          )}

          <View style={{ maxWidth: wp(72) }}>
            <Pressable
              onPress={() => msg.image_url ? setPreviewImg(msg.image_url) : undefined}
              onLongPress={() => handleMsgLongPress(msg, isMe)}
              delayLongPress={350}
            >
              {msg.image_url ? (
                <View style={[
                  S.imgBubble,
                  isMe ? S.imgBubbleMe : S.imgBubbleOther,
                  isOpt && { opacity: 0.65 },
                ]}>
                  <Image
                    source={{ uri: msg.image_url }}
                    style={S.msgImage}
                    resizeMode="cover"
                  />
                  <View style={S.imgTapHint}>
                    <MaterialCommunityIcons name="magnify-plus-outline" size={rs(16)} color="rgba(255,255,255,0.85)" />
                  </View>
                </View>
              ) : isMe ? (
                <LinearGradient
                  colors={[GRAD_START, GRAD_END]}
                  start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}
                  style={[
                    S.bubble, S.bubbleMe,
                    isGrouped && S.bubbleMeGrouped,
                    isOpt && { opacity: 0.65 },
                  ]}
                >
                  <Text style={[S.bubbleMeTxt, isRTL && S.textRight]}>{msg.content}</Text>
                </LinearGradient>
              ) : (
                <View style={[S.bubble, S.bubbleOther, isGrouped && S.bubbleOtherGrouped]}>
                  <Text style={[S.bubbleOtherTxt, isRTL && S.textRight]}>{msg.content}</Text>
                </View>
              )}
            </Pressable>

            {/* Bubble footer: time + read receipt */}
            <View style={[S.bubbleFooter, isMe ? S.bubbleFooterMe : S.bubbleFooterOther]}>
              <Text style={S.bubbleTime}>{fmtBubbleTime(msg.created_at)}</Text>
              {isMe && (
                <MaterialCommunityIcons name={receiptIcon} size={rs(13)} color={receiptColor} />
              )}
            </View>
          </View>
        </View>
      </AnimatedBubble>
    );
  };

  // ── Sidebar ───────────────────────────────────────────────────────────────
  const SidebarContent = () => (
    <View style={[S.sidebar, isTablet ? S.sidebarTablet : S.sidebarPhone]}>
      {/* Header */}
      <View style={[S.sidebarHeader, isRTL && S.rowReverse, { paddingTop: (insets.top || 0) + hp(1.5) }]}>
        <View style={isRTL && S.alignEnd}>
          <Text style={[S.sidebarTitle, isRTL && S.textRight]}>{t("msg_page_title")}</Text>
          {totalUnread > 0 && (
            <Text style={[S.sidebarSub, isRTL && S.textRight]}>{totalUnread} {t("msg_unread_label")}</Text>
          )}
        </View>
        <View style={{ flexDirection: "row", alignItems: "center", gap: wp(2) }}>
          <TouchableOpacity
            style={S.sidebarIconBtn}
            onPress={() => isHostUser
              ? router.navigate("/(host)/dashboard" as any)
              : router.back()}
            activeOpacity={0.8}
          >
            <MaterialCommunityIcons
              name={isHostUser ? "home-outline" : (isRTL ? "arrow-right" : "arrow-left")}
              size={rs(18)}
              color={INDIGO}
            />
          </TouchableOpacity>
          <TouchableOpacity style={S.composeBtn} activeOpacity={0.8} onPress={() => setShowNewConv(true)}>
            <LinearGradient colors={[GRAD_START, GRAD_END]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={S.composeBtnGrad}>
              <MaterialCommunityIcons name="pencil-plus-outline" size={rs(16)} color="#fff" />
            </LinearGradient>
          </TouchableOpacity>
        </View>
      </View>

      {/* Search */}
      <View style={[S.searchBar, isRTL && S.rowReverse]}>
        <MaterialCommunityIcons name="magnify" size={rs(16)} color="#9CA3AF" />
        <TextInput
          style={[S.searchInput, isRTL && S.textRight]}
          placeholder={t("msg_search_ph")}
          placeholderTextColor="#9CA3AF"
          value={searchText}
          onChangeText={setSearchText}
          textAlign={isRTL ? "right" : "left"}
        />
        {searchText.length > 0 && (
          <TouchableOpacity onPress={() => setSearchText("")} activeOpacity={0.7}>
            <MaterialCommunityIcons name="close-circle" size={rs(14)} color="#9CA3AF" />
          </TouchableOpacity>
        )}
      </View>

      <ScrollView showsVerticalScrollIndicator={false} style={S.convList}>
        {loadingConvs
          ? [0, 1, 2, 3, 4].map(i => <SkeletonRow key={i} pulse={pulseAnim} />)
          : filtered.length === 0
          ? (
            <View style={S.emptyConvs}>
              <MaterialCommunityIcons name="message-outline" size={rs(40)} color="#C4C4D4" />
              <Text style={[S.emptyConvsTxt, isRTL && S.textCenter]}>{t("msg_no_convs")}</Text>
              <Text style={[S.emptyConvsSub, S.textCenter]}>{t("msg_no_convs_sub")}</Text>
            </View>
          )
          : filtered.map(c => renderConvItem(c))
        }
      </ScrollView>
    </View>
  );

  // ── Chat Panel ────────────────────────────────────────────────────────────
  const ChatPanelContent = () => (
    <KeyboardAvoidingView
      style={[S.chatPanel, Platform.OS === "android" && { paddingBottom: kbHeight }]}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
      keyboardVerticalOffset={Platform.OS === "ios" ? hp(9) : 0}
    >
      {/* ── Chat header (Messenger style) ── */}
      {activeConv && (
        <View style={[S.chatTopBar, isRTL && S.rowReverse, { paddingTop: (insets.top || 0) + hp(1) }]}>
          {/* Left: back + avatar */}
          <View style={[S.chatHeaderLeft, isRTL && S.rowReverse]}>
            {!isTablet && (
              <TouchableOpacity style={S.chatBackBtn} onPress={() => setShowChat(false)} activeOpacity={0.7}>
                <MaterialCommunityIcons name={isRTL ? "arrow-right" : "arrow-left"} size={rs(20)} color={INDIGO} />
              </TouchableOpacity>
            )}
            <View style={S.chatAvatarWrap}>
              <AvatarView name={activeConv.client_name} size={40} uri={activeConv.client_avatar} />
              <View style={[S.chatOnlineDot, { backgroundColor: activeConv.is_online ? "#10B981" : "#D1D5DB" }]} />
            </View>
            <View style={[S.chatTopInfo, isRTL && { alignItems: "flex-end" }]}>
              <Text style={[S.chatTopName, isRTL && S.textRight]} numberOfLines={1}>
                {activeConv.client_name}
              </Text>
              <Text style={[S.chatTopStatus, { color: activeConv.is_online ? "#10B981" : "#9CA3AF" }]}>
                {activeConv.is_online ? t("msg_online") : t("msg_offline")}
              </Text>
            </View>
          </View>

          {/* Right: report, more */}
          <View style={[S.chatHeaderRight, isRTL && S.rowReverse]}>
            <TouchableOpacity
              style={S.chatIconBtn}
              activeOpacity={0.7}
              onPress={() =>
                Alert.alert(
                  "Report User",
                  "Are you sure you want to report this user?",
                  [
                    { text: "Cancel", style: "cancel" },
                    { text: "Report", style: "destructive", onPress: () => {} },
                  ]
                )
              }
            >
              <MaterialCommunityIcons name="account-alert-outline" size={rs(22)} color="#1F2937" />
            </TouchableOpacity>
            <TouchableOpacity style={S.chatIconBtn} activeOpacity={0.7}>
              <MaterialCommunityIcons name="dots-vertical" size={rs(20)} color="#6B7280" />
            </TouchableOpacity>
          </View>
        </View>
      )}

      {/* ── Messages area ── */}
      {loadingMsgs ? (
        <View style={[S.messagesArea, S.loadingCenter]}>
          <ActivityIndicator size="large" color={INDIGO} />
        </View>
      ) : !activeConv ? (
        <View style={[S.messagesArea, S.emptyChat]}>
          <LinearGradient colors={["#EEF2FF", "#F0F9FF"]} style={S.emptyChatIcon}>
            <MaterialCommunityIcons name="message-text-outline" size={rs(52)} color="#818CF8" />
          </LinearGradient>
          <Text style={[S.emptyChatTitle, isRTL && S.textCenter]}>{t("msg_select_conv")}</Text>
          <Text style={[S.emptyChatSub, S.textCenter]}>{t("msg_select_conv_sub")}</Text>
        </View>
      ) : (
        <FlatList
          ref={scrollRef}
          data={messages}
          keyExtractor={(item) => item.id}
          renderItem={({ item, index }) => renderBubble(item, index)}
          style={S.messagesArea}
          contentContainerStyle={[
            S.messagesContent,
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
              <Text style={[S.emptyChatTitle, isRTL && S.textCenter]}>{t("msg_no_messages")}</Text>
              <Text style={[S.emptyChatSub, S.textCenter]}>{t("msg_no_messages_sub")}</Text>
            </View>
          }
          ListFooterComponent={showTyping ? (
            <View style={[S.bubbleRow, { marginTop: hp(0.7) }]}>
              <View style={S.bubbleAvatarWrap}>
                <AvatarView name={activeConv?.client_name ?? "G"} size={28} uri={activeConv?.client_avatar} />
              </View>
              <TypingDots />
            </View>
          ) : null}
        />
      )}

      {/* ── Input bar (WhatsApp style) ── */}
      {activeConv && (
        <View style={{ backgroundColor: "#fff" }}>
          <View style={[S.inputBar, isRTL && S.rowReverse]}>
            <TouchableOpacity style={S.inputAction} activeOpacity={0.7}>
              <MaterialCommunityIcons name="emoticon-outline" size={rs(24)} color="#9CA3AF" />
            </TouchableOpacity>

            <TextInput
              style={[S.input, isRTL && S.textRight]}
              placeholder={t("msg_type_ph")}
              placeholderTextColor="#9CA3AF"
              value={input}
              onChangeText={setInput}
              multiline
              maxLength={500}
              textAlign={isRTL ? "right" : "left"}
            />

            {!input.trim() && (
              <TouchableOpacity style={S.inputAction} activeOpacity={0.7} onPress={handlePickImage}>
                <MaterialCommunityIcons name="image-outline" size={rs(22)} color="#9CA3AF" />
              </TouchableOpacity>
            )}

            <TouchableOpacity onPress={handleSend} disabled={!input.trim() || sending} activeOpacity={0.85}>
              <Animated.View style={{ transform: [{ scale: sendScaleAnim }] }}>
                <LinearGradient
                  colors={input.trim() ? [GRAD_START, GRAD_END] : ["#E5E7EB", "#E5E7EB"]}
                  start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}
                  style={[S.sendBtn, input.trim() && S.sendBtnActive]}
                >
                  {sending
                    ? <ActivityIndicator size="small" color="#fff" />
                    : <MaterialCommunityIcons name={isRTL ? "send-outline" : "send"} size={rs(18)} color={input.trim() ? "#fff" : "#9CA3AF"} />
                  }
                </LinearGradient>
              </Animated.View>
            </TouchableOpacity>
          </View>
          <View style={{ height: Math.max(insets.bottom, kbHeight > 0 ? 0 : hp(1.2)) }} />
        </View>
      )}
    </KeyboardAvoidingView>
  );

  // ── Tablet layout ──────────────────────────────────────────────────────────
  if (isTablet) {
    return (
      <Animated.View style={[S.screen, { opacity: fadeAnim, transform: [{ translateY: slideAnim }] }]}>
        <View style={[S.desktopLayout, isRTL && S.rowReverse]}>
          {SidebarContent()}
          <View style={S.chatPanelDesktop}>{ChatPanelContent()}</View>
        </View>
        <ImageViewerModal uri={previewImg} onClose={() => setPreviewImg(null)} />
      </Animated.View>
    );
  }

  // ── Mobile layout ──────────────────────────────────────────────────────────
  return (
    <Animated.View style={[S.screen, { opacity: fadeAnim }]}>
      {showChat && activeConv ? (
        ChatPanelContent()
      ) : (
        <View style={S.screen}>
          {SidebarContent()}
        </View>
      )}

      <NewConversationModal
        visible={showNewConv}
        onClose={() => setShowNewConv(false)}
        currentUserId={user?.id ?? ""}
        isHostUser={isHostUser}
        onConversationStart={handleNewConvStart}
      />

      {/* ── Full-screen image viewer ── */}
      <ImageViewerModal uri={previewImg} onClose={() => setPreviewImg(null)} />
    </Animated.View>
  );
}

// ── Image Viewer Modal ────────────────────────────────────────────────────────
function ImageViewerModal({ uri, onClose }: { uri: string | null; onClose: () => void }) {
  const { width: SW, height: SH } = Dimensions.get("window");
  const scaleAnim  = useRef(new Animated.Value(0.88)).current;
  const opacAnim   = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (uri) {
      Animated.parallel([
        Animated.spring(scaleAnim, { toValue: 1, useNativeDriver: true, speed: 300, bounciness: 6 }),
        Animated.timing(opacAnim,  { toValue: 1, duration: 220, useNativeDriver: true }),
      ]).start();
    } else {
      scaleAnim.setValue(0.88);
      opacAnim.setValue(0);
    }
  }, [uri, scaleAnim, opacAnim]);

  return (
    <Modal
      visible={!!uri}
      transparent
      animationType="none"
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <StatusBar hidden />
      <Pressable style={IV.bg} onPress={onClose}>
        <Animated.View style={[IV.imgWrap, { opacity: opacAnim, transform: [{ scale: scaleAnim }] }]}>
          <ScrollView
            maximumZoomScale={4}
            minimumZoomScale={1}
            showsHorizontalScrollIndicator={false}
            showsVerticalScrollIndicator={false}
            centerContent
            style={{ width: SW, height: SH }}
            contentContainerStyle={{ alignItems: "center", justifyContent: "center", flex: 1 }}
          >
            <Pressable onPress={() => {}}>
              {/* inner Pressable stops tap-to-close when touching the image itself */}
              <Image
                source={{ uri: uri ?? "" }}
                style={{ width: SW, height: SH * 0.82 }}
                resizeMode="contain"
              />
            </Pressable>
          </ScrollView>
        </Animated.View>

        {/* Close button */}
        <TouchableOpacity style={IV.closeBtn} onPress={onClose} activeOpacity={0.8}>
          <View style={IV.closeBtnInner}>
            <MaterialCommunityIcons name="close" size={22} color="#fff" />
          </View>
        </TouchableOpacity>
      </Pressable>
    </Modal>
  );
}

const IV = StyleSheet.create({
  bg: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.96)",
    alignItems: "center",
    justifyContent: "center",
  },
  imgWrap: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    width: "100%",
  },
  closeBtn: {
    position: "absolute",
    top: 52,
    right: 18,
  },
  closeBtnInner: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: "rgba(255,255,255,0.18)",
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.25)",
  },
});

// ── Styles ────────────────────────────────────────────────────────────────────
const S = StyleSheet.create({
  screen: { flex: 1, backgroundColor: BG },

  // ── RTL helpers
  rowReverse: { flexDirection: "row-reverse" as const },
  textRight:  { textAlign: "right"  as const },
  textCenter: { textAlign: "center" as const },
  alignEnd:   { alignItems: "flex-end" as const },

  desktopLayout:    { flex: 1, flexDirection: "row" },
  chatPanelDesktop: { flex: 1 },

  // ── Sidebar ───────────────────────────────────────────────────────────────
  sidebar:        { backgroundColor: "#fff", borderRightColor: "#F1F5F9", flex: 1 },
  sidebarPhone:   { width: "100%" as const },
  sidebarTablet:  { width: wp(32), borderRightWidth: 1, flex: undefined as any },
  sidebarHeader:  { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: wp(4), paddingBottom: hp(1.5) },
  sidebarTitle:   { fontSize: rs(22), fontWeight: "800", color: "#1F2937" },
  sidebarSub:     { fontSize: rs(11), color: "#9CA3AF", marginTop: 2 },
  sidebarIconBtn: { width: rs(34), height: rs(34), borderRadius: rs(10), backgroundColor: "#EEF2FF", alignItems: "center", justifyContent: "center" },
  composeBtn:     {},
  composeBtnGrad: { width: rs(34), height: rs(34), borderRadius: rs(10), alignItems: "center", justifyContent: "center" },

  searchBar:   { flexDirection: "row", alignItems: "center", gap: wp(2), backgroundColor: "#F3F4F6", marginHorizontal: wp(4), borderRadius: 50, paddingHorizontal: wp(3.5), paddingVertical: hp(0.95), marginBottom: hp(1) },
  searchInput: { flex: 1, fontSize: rs(13), color: "#374151" },

  convList:     { flex: 1 },
  convItem:     { flexDirection: "row", alignItems: "center", paddingHorizontal: wp(4), paddingVertical: hp(1.5), gap: wp(3), position: "relative", overflow: "hidden" },
  convItemActive: {},
  convItemRTL:  { flexDirection: "row-reverse" },
  convAvatarWrap: { position: "relative", flexShrink: 0 },
  onlineDot:    { position: "absolute", bottom: 1, right: 1, width: rs(11), height: rs(11), borderRadius: rs(5.5), backgroundColor: "#10B981", borderWidth: 2, borderColor: "#fff" },
  onlineDotRTL: { right: undefined, left: 1 },
  convBody:     { flex: 1 },
  convBodyRTL:  { alignItems: "flex-end" },
  convTopRow:   { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  convName:     { fontSize: rs(14), fontWeight: "700", color: "#1F2937", flex: 1 },
  convTime:     { fontSize: rs(10.5), color: "#9CA3AF", fontWeight: "500" },
  convProp:     { fontSize: rs(10.5), color: INDIGO, fontWeight: "600", marginTop: hp(0.2) },
  convBottomRow:{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: hp(0.25) },
  convPreview:  { fontSize: rs(12), color: "#9CA3AF", flex: 1 },
  convPreviewUnread: { color: "#374151", fontWeight: "600" },
  unreadBadge:  { minWidth: rs(18), height: rs(18), borderRadius: rs(9), alignItems: "center", justifyContent: "center", paddingHorizontal: 5 },
  unreadTxt:    { fontSize: rs(9.5), fontWeight: "800", color: "#fff" },

  emptyConvs:    { alignItems: "center", justifyContent: "center", paddingTop: hp(8), gap: hp(1) },
  emptyConvsTxt: { fontSize: rs(15), fontWeight: "700", color: "#374151" },
  emptyConvsSub: { fontSize: rs(12), color: "#9CA3AF", paddingHorizontal: wp(6) },

  // ── Chat panel ────────────────────────────────────────────────────────────
  chatPanel: { flex: 1, backgroundColor: BG },

  // Header
  chatTopBar:     { flexDirection: "row", alignItems: "center", justifyContent: "space-between", backgroundColor: "#fff", paddingHorizontal: wp(3), paddingBottom: hp(1.5), borderBottomWidth: 1, borderBottomColor: "#F1F5F9", shadowColor: "#000", shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.06, shadowRadius: 8, elevation: 4 },
  chatHeaderLeft: { flexDirection: "row", alignItems: "center", gap: wp(2), flex: 1 },
  chatHeaderRight:{ flexDirection: "row", alignItems: "center", gap: wp(0.5) },
  chatBackBtn:    { width: rs(36), height: rs(36), borderRadius: rs(18), backgroundColor: "#EEF2FF", alignItems: "center", justifyContent: "center" },
  chatAvatarWrap: { position: "relative" },
  chatOnlineDot:  { position: "absolute", bottom: 1, right: 1, width: rs(11), height: rs(11), borderRadius: rs(5.5), borderWidth: 2, borderColor: "#fff" },
  chatTopInfo:    { flex: 1 },
  chatTopName:    { fontSize: rs(15), fontWeight: "800", color: "#1F2937" },
  chatTopStatus:  { fontSize: rs(11), fontWeight: "600", marginTop: 1 },
  chatIconBtn:    { width: rs(36), height: rs(36), borderRadius: rs(18), alignItems: "center", justifyContent: "center" },

  // Messages
  messagesArea:    { flex: 1 },
  messagesContent: { paddingHorizontal: wp(3.5), paddingTop: hp(1.5), paddingBottom: hp(3) },

  // Time separator
  timeSepWrap: { flexDirection: "row", alignItems: "center", marginVertical: hp(1.8), gap: wp(2.5) },
  timeSepLine: { flex: 1, height: 1, backgroundColor: "#E5E7EB" },
  timeSepChip: { backgroundColor: "#E5E7EB", borderRadius: 20, paddingHorizontal: wp(2.5), paddingVertical: hp(0.35) },
  timeSepTxt:  { fontSize: rs(10.5), color: "#9CA3AF", fontWeight: "600" },

  // Bubbles
  bubbleRow:          { flexDirection: "row", alignItems: "flex-end", gap: wp(1.5) },
  bubbleRowMe:        { flexDirection: "row-reverse" },
  bubbleAvatarWrap:   { marginBottom: rs(18) + hp(0.5) }, // aligns avatar to bubble bottom (accounting for footer)
  bubble:             { borderRadius: 20, paddingHorizontal: wp(4), paddingVertical: hp(1.1), shadowColor: "#000", shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.07, shadowRadius: 6, elevation: 2 },
  bubbleMe:           { borderBottomRightRadius: 5, backgroundColor: "transparent" },
  bubbleMeGrouped:    { borderBottomRightRadius: 20 },
  bubbleOther:        { borderBottomLeftRadius: 5, backgroundColor: "#fff" },
  bubbleOtherGrouped: { borderBottomLeftRadius: 20 },
  bubbleMeTxt:        { fontSize: rs(14), color: "#fff", lineHeight: rs(14) * 1.5 },
  bubbleOtherTxt:     { fontSize: rs(14), color: "#1F2937", lineHeight: rs(14) * 1.5 },

  // Image bubbles
  imgBubble:          { borderRadius: 16, overflow: "hidden", shadowColor: "#000", shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.1, shadowRadius: 6, elevation: 3 },
  imgBubbleMe:        { borderBottomRightRadius: 4 },
  imgBubbleOther:     { borderBottomLeftRadius: 4 },
  msgImage:           { width: wp(58), height: wp(42) },
  imgTapHint:         { position: "absolute", bottom: 6, right: 8, backgroundColor: "rgba(0,0,0,0.35)", borderRadius: 12, padding: 4 },

  // Bubble footer (timestamp + receipt)
  bubbleFooter:       { flexDirection: "row", alignItems: "center", gap: 3, marginTop: hp(0.3) },
  bubbleFooterMe:     { justifyContent: "flex-end", paddingRight: 2 },
  bubbleFooterOther:  { justifyContent: "flex-start", paddingLeft: 2 },
  bubbleTime:         { fontSize: rs(10), color: "#9CA3AF", fontWeight: "500" },

  loadingCenter: { flex: 1, alignItems: "center", justifyContent: "center", paddingTop: hp(15) },
  emptyChat:     { flex: 1, alignItems: "center", justifyContent: "center", paddingTop: hp(12), gap: hp(1.5) },
  emptyChatIcon: { width: rs(96), height: rs(96), borderRadius: rs(28), alignItems: "center", justifyContent: "center", marginBottom: hp(1) },
  emptyChatTitle:{ fontSize: rs(18), fontWeight: "800", color: "#1F2937" },
  emptyChatSub:  { fontSize: rs(13), color: "#9CA3AF", paddingHorizontal: wp(8) },

  // Input bar
  inputBar:     { flexDirection: "row", alignItems: "flex-end", gap: wp(2), backgroundColor: "#fff", paddingHorizontal: wp(3), paddingTop: hp(1.2), borderTopWidth: 1, borderTopColor: "#F1F5F9", shadowColor: "#000", shadowOffset: { width: 0, height: -3 }, shadowOpacity: 0.06, shadowRadius: 8, elevation: 5 },
  inputAction:  { width: rs(36), height: rs(36), alignItems: "center", justifyContent: "center", marginBottom: hp(0.4) },
  input:        { flex: 1, backgroundColor: "#F3F4F6", borderRadius: 22, paddingHorizontal: wp(4), paddingTop: hp(1), paddingBottom: hp(1), fontSize: rs(14), color: "#1F2937", maxHeight: hp(13), lineHeight: rs(14) * 1.45 },
  sendBtn:      { width: rs(42), height: rs(42), borderRadius: rs(21), alignItems: "center", justifyContent: "center", marginBottom: hp(0.4) },
  sendBtnActive:{ shadowColor: GRAD_END, shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.35, shadowRadius: 10, elevation: 6 },
});

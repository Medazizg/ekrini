import { useEffect, useRef, useState, useCallback } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Animated,
  Dimensions,
  RefreshControl,
} from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { MaterialCommunityIcons } from "@expo/vector-icons";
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

// ── Theme ─────────────────────────────────────────────────────────────────────
const INDIGO     = "#4F46E5";
const GRAD_START = "#38BDF8";
const GRAD_END   = "#6366F1";
const BG         = "#F5F6FA";

// ── Types ─────────────────────────────────────────────────────────────────────
type NotifType =
  | "booking_request" | "booking_accepted" | "booking_rejected"
  | "booking_completed" | "reminder"
  | "new_message"
  | "new_review" | "system" | "property_update"
  | "support";

type FilterTab = "all" | "unread" | "messages" | "bookings" | "support" | "system";

type Notification = {
  id: string;
  user_id: string;
  type: NotifType;
  title: string;
  body: string;
  is_read: boolean;
  created_at: string;
  action_url: string | null;
};

// ── Notification config ───────────────────────────────────────────────────────
const NOTIF_CFG: Record<NotifType, {
  icon: string;
  iconColor: string;
  iconBg: string;
  gradColors: [string, string];
  category: FilterTab;
}> = {
  booking_request:  { icon: "calendar-plus",         iconColor: "#2D6CDF", iconBg: "#EFF6FF", gradColors: ["#EFF6FF", "#EEF2FF"], category: "bookings" },
  booking_accepted: { icon: "check-circle-outline",  iconColor: "#059669", iconBg: "#D1FAE5", gradColors: ["#ECFDF5", "#F0FFF4"], category: "bookings" },
  booking_rejected: { icon: "close-circle-outline",  iconColor: "#DC2626", iconBg: "#FEE2E2", gradColors: ["#FFF5F5", "#FEF2F2"], category: "bookings" },
  booking_completed:{ icon: "flag-checkered",        iconColor: "#4F46E5", iconBg: "#EEF2FF", gradColors: ["#EEF2FF", "#F0F9FF"], category: "bookings" },
  reminder:         { icon: "clock-alert-outline",   iconColor: "#F97316", iconBg: "#FFF7ED", gradColors: ["#FFF7ED", "#FFFBEB"], category: "bookings" },
  new_message:      { icon: "message-text-outline",  iconColor: "#38BDF8", iconBg: "#F0F9FF", gradColors: ["#F0F9FF", "#EFF6FF"], category: "messages" },
  new_review:       { icon: "star-outline",          iconColor: "#F59E0B", iconBg: "#FFFBEB", gradColors: ["#FFFBEB", "#FEF3C7"], category: "system"   },
  system:           { icon: "bell-ring-outline",     iconColor: "#6366F1", iconBg: "#EEF2FF", gradColors: ["#EEF2FF", "#F5F3FF"], category: "system"   },
  property_update:  { icon: "home-edit-outline",     iconColor: "#10B981", iconBg: "#D1FAE5", gradColors: ["#ECFDF5", "#F0FFF4"], category: "system"   },
  support:          { icon: "headset",               iconColor: "#8B5CF6", iconBg: "#F5F3FF", gradColors: ["#F5F3FF", "#EDE9FE"], category: "support"  },
};

// ── Type label (inline chip on card) ─────────────────────────────────────────
const TYPE_LABEL: Record<NotifType, Record<string, string>> = {
  booking_request:  { en: "Booking",  fr: "Réservation", ar: "حجز"    },
  booking_accepted: { en: "Booking",  fr: "Réservation", ar: "حجز"    },
  booking_rejected: { en: "Booking",  fr: "Réservation", ar: "حجز"    },
  booking_completed:{ en: "Booking",  fr: "Réservation", ar: "حجز"    },
  reminder:         { en: "Reminder", fr: "Rappel",       ar: "تذكير"  },
  new_message:      { en: "Message",  fr: "Message",      ar: "رسالة"  },
  new_review:       { en: "Review",   fr: "Avis",         ar: "تقييم" },
  system:           { en: "System",   fr: "Système",      ar: "نظام"   },
  property_update:  { en: "Update",   fr: "Mise à jour",  ar: "تحديث" },
  support:          { en: "Support",  fr: "Support",      ar: "دعم"    },
};

// ── Filter tab config ─────────────────────────────────────────────────────────
const FILTER_TABS: { key: FilterTab; icon: string; color: string }[] = [
  { key: "all",      icon: "view-grid-outline",      color: INDIGO    },
  { key: "unread",   icon: "circle-small",           color: "#EF4444" },
  { key: "messages", icon: "message-text-outline",   color: "#38BDF8" },
  { key: "bookings", icon: "calendar-check-outline", color: "#2D6CDF" },
  { key: "support",  icon: "headset",                color: "#8B5CF6" },
  { key: "system",   icon: "bell-ring-outline",      color: "#6366F1" },
];

const TAB_LABEL: Record<FilterTab, Record<string, string>> = {
  all:      { en: "All",      fr: "Tout",        ar: "الكل"     },
  unread:   { en: "Unread",   fr: "Non lus",     ar: "غير مقروء"},
  messages: { en: "Messages", fr: "Messages",    ar: "الرسائل"  },
  bookings: { en: "Bookings", fr: "Réservations",ar: "الحجوزات" },
  support:  { en: "Support",  fr: "Support",     ar: "الدعم"    },
  system:   { en: "System",   fr: "Système",     ar: "النظام"   },
};

// ── Helpers ───────────────────────────────────────────────────────────────────
function fmtTime(iso: string, t: (k: string) => string) {
  const d    = new Date(iso);
  const now  = new Date();
  const diff = now.getTime() - d.getTime();
  const mins = Math.round(diff / 60_000);
  const hrs  = Math.round(diff / 3_600_000);
  const days = Math.round(diff / 86_400_000);
  if (mins < 1)   return "now";
  if (mins < 60)  return `${mins}m`;
  if (hrs  < 24)  return `${hrs}h`;
  if (days === 1) return t("notif_yesterday");
  if (days < 7)   return `${days}d`;
  return d.toLocaleDateString([], { month: "short", day: "numeric" });
}

function groupByDate(
  notifications: Notification[],
  t: (k: string) => string,
): { label: string; items: Notification[] }[] {
  const map = new Map<string, Notification[]>();
  for (const n of notifications) {
    const d        = new Date(n.created_at);
    const now      = new Date();
    const diffDays = Math.floor((now.getTime() - d.getTime()) / 86_400_000);
    const label =
      diffDays === 0 ? t("notif_today") :
      diffDays === 1 ? t("notif_yesterday") :
      diffDays < 7   ? t("notif_this_week") :
                       t("notif_earlier");
    if (!map.has(label)) map.set(label, []);
    map.get(label)!.push(n);
  }
  return Array.from(map.entries()).map(([label, items]) => ({ label, items }));
}

// ── Mock data ─────────────────────────────────────────────────────────────────
const MOCK: Notification[] = [
  { id: "1",  user_id: "", type: "new_message",      is_read: false, created_at: new Date(Date.now() - 3   * 60_000   ).toISOString(), action_url: null, title: "", body: "" },
  { id: "2",  user_id: "", type: "booking_request",  is_read: false, created_at: new Date(Date.now() - 18  * 60_000   ).toISOString(), action_url: null, title: "", body: "" },
  { id: "3",  user_id: "", type: "support",          is_read: false, created_at: new Date(Date.now() - 42  * 60_000   ).toISOString(), action_url: null, title: "", body: "" },
  { id: "4",  user_id: "", type: "reminder",         is_read: false, created_at: new Date(Date.now() - 2   * 3_600_000).toISOString(), action_url: null, title: "", body: "" },
  { id: "5",  user_id: "", type: "property_update",  is_read: false, created_at: new Date(Date.now() - 3.5 * 3_600_000).toISOString(), action_url: null, title: "", body: "" },
  { id: "6",  user_id: "", type: "booking_accepted", is_read: true,  created_at: new Date(Date.now() - 5   * 3_600_000).toISOString(), action_url: null, title: "", body: "" },
  { id: "7",  user_id: "", type: "new_message",      is_read: true,  created_at: new Date(Date.now() - 7   * 3_600_000).toISOString(), action_url: null, title: "", body: "" },
  { id: "8",  user_id: "", type: "new_review",       is_read: true,  created_at: new Date(Date.now() - 26  * 3_600_000).toISOString(), action_url: null, title: "", body: "" },
  { id: "9",  user_id: "", type: "booking_completed",is_read: true,  created_at: new Date(Date.now() - 27  * 3_600_000).toISOString(), action_url: null, title: "", body: "" },
  { id: "10", user_id: "", type: "support",          is_read: true,  created_at: new Date(Date.now() - 49  * 3_600_000).toISOString(), action_url: null, title: "", body: "" },
  { id: "11", user_id: "", type: "booking_rejected", is_read: true,  created_at: new Date(Date.now() - 6   * 86_400_000).toISOString(), action_url: null, title: "", body: "" },
  { id: "12", user_id: "", type: "system",           is_read: true,  created_at: new Date(Date.now() - 9   * 86_400_000).toISOString(), action_url: null, title: "", body: "" },
];

const MOCK_STRINGS: Record<string, Record<NotifType, [string, string]>> = {
  en: {
    booking_request:  ["New Booking Request",       "Ahmed Ben Ali wants to book your Tunis Apartment for 3 nights (Jun 14–17)."],
    booking_accepted: ["Booking Confirmed ✓",       "Your Beach House in Hammamet booking has been confirmed. Check-in Jun 20."],
    booking_rejected: ["Booking Declined",          "Your booking request for the Sousse Villa was not accepted by the host."],
    booking_completed:["Stay Completed",            "Ahmed's stay is complete. Don't forget to leave a review for your guest!"],
    reminder:         ["Check-in Tomorrow",         "Ahmed Ben Ali checks in to Tunis Apartment tomorrow at 14:00. Get ready!"],
    new_message:      ["Message from Sarah M.",     "\"Hi! Is the apartment still available for next weekend? We're a group of 4.\""],
    new_review:       ["New 5-Star Review ⭐",       "Karim Mansouri rated your property 5 stars — \"Absolutely fantastic stay!\""],
    system:           ["Profile Verified",          "Your host profile has been verified. You now have a trusted host badge."],
    property_update:  ["Property Approved 🎉",      "Your listing \"Modern Apartment in Tunis\" is now live and visible to guests."],
    support:          ["Support Team Reply",        "Hi! We reviewed your request. Your account has been approved. Welcome aboard!"],
  },
  fr: {
    booking_request:  ["Nouvelle demande de réservation", "Ahmed Ben Ali souhaite réserver votre Appartement Tunis pour 3 nuits (14–17 juin)."],
    booking_accepted: ["Réservation confirmée ✓",         "Votre réservation Beach House Hammamet est confirmée. Arrivée le 20 juin."],
    booking_rejected: ["Réservation refusée",             "Votre demande pour la Villa de Sousse n'a pas été acceptée par l'hôte."],
    booking_completed:["Séjour terminé",                  "Le séjour d'Ahmed est terminé. N'oubliez pas de laisser un avis !"],
    reminder:         ["Arrivée demain",                  "Ahmed Ben Ali arrive à l'Appartement Tunis demain à 14h00. Préparez-vous !"],
    new_message:      ["Message de Sarah M.",             "\"Bonjour ! L'appartement est-il disponible le week-end prochain ? Groupe de 4.\""],
    new_review:       ["Nouvel avis 5 étoiles ⭐",        "Karim Mansouri a mis 5 étoiles — \"Séjour absolument fantastique !\""],
    system:           ["Profil vérifié",                  "Votre profil hôte est vérifié. Vous avez maintenant le badge hôte de confiance."],
    property_update:  ["Propriété approuvée 🎉",          "Votre annonce \"Appartement moderne à Tunis\" est maintenant en ligne."],
    support:          ["Réponse du support",              "Bonjour ! Nous avons examiné votre demande. Votre compte est approuvé. Bienvenue !"],
  },
  ar: {
    booking_request:  ["طلب حجز جديد",             "أحمد بن علي يريد حجز شقتك في تونس لمدة 3 ليالٍ (14–17 يونيو)."],
    booking_accepted: ["تأكيد الحجز ✓",            "تم تأكيد حجزك لـ Beach House في الحمامات. تسجيل الوصول 20 يونيو."],
    booking_rejected: ["رُفض الحجز",               "لم يتم قبول طلب حجز فيلا سوسة من قِبَل المضيف."],
    booking_completed:["اكتملت الإقامة",           "انتهت إقامة أحمد. لا تنسَ كتابة تقييم لضيفك!"],
    reminder:         ["تسجيل وصول غداً",          "أحمد بن علي يصل للشقة في تونس غداً الساعة 14:00. استعد!"],
    new_message:      ["رسالة من سارة م.",          "\"مرحباً! هل الشقة متاحة نهاية الأسبوع القادم؟ نحن مجموعة من 4 أشخاص.\""],
    new_review:       ["تقييم 5 نجوم جديد ⭐",      "كريم منصوري أعطى عقارك 5 نجوم — \"إقامة رائعة للغاية!\""],
    system:           ["تم التحقق من الملف",       "تم التحقق من ملف المضيف. لديك الآن شارة المضيف الموثوق."],
    property_update:  ["تمت الموافقة على العقار 🎉","إعلانك \"شقة عصرية في تونس\" أصبح مرئياً للضيوف الآن."],
    support:          ["رد فريق الدعم",            "مرحباً! راجعنا طلبك. تمت الموافقة على حسابك. أهلاً بك!"],
  },
};

// ── Skeleton ──────────────────────────────────────────────────────────────────
function SkeletonRow({ pulse }: { pulse: Animated.Value }) {
  const bg = pulse.interpolate({ inputRange: [0, 1], outputRange: ["#F1F5F9", "#E2E8F0"] });
  return (
    <View style={SK.row}>
      <Animated.View style={[SK.icon, { backgroundColor: bg }]} />
      <View style={SK.lines}>
        <Animated.View style={[SK.lineA, { backgroundColor: bg }]} />
        <Animated.View style={[SK.lineB, { backgroundColor: bg }]} />
        <Animated.View style={[SK.lineC, { backgroundColor: bg }]} />
      </View>
    </View>
  );
}
const SK = StyleSheet.create({
  row:   { flexDirection: "row", alignItems: "center", padding: wp(3.5), gap: wp(3.5), backgroundColor: "#fff", borderRadius: 16, marginBottom: hp(1.2), shadowColor: "#000", shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.04, shadowRadius: 6, elevation: 2 },
  icon:  { width: rs(46), height: rs(46), borderRadius: rs(14), flexShrink: 0 },
  lines: { flex: 1, gap: hp(0.6) },
  lineA: { height: rs(10), borderRadius: 6, width: "30%" },
  lineB: { height: rs(13), borderRadius: 6, width: "75%" },
  lineC: { height: rs(11), borderRadius: 6, width: "55%" },
});

// ── Stat chip ─────────────────────────────────────────────────────────────────
// ─────────────────────────────────────────────────────────────────────────────
export default function NotificationsScreen() {
  const { user }            = useAuth();
  const { t, language, isRTL } = useLanguage();
  const insets = useSafeAreaInsets();

  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [loading,       setLoading]       = useState(true);
  const [refreshing,    setRefreshing]    = useState(false);
  const [filter,        setFilter]        = useState<FilterTab>("all");

  const pulseAnim = useRef(new Animated.Value(0)).current;
  const fadeAnim  = useRef(new Animated.Value(1)).current;  // start visible (mobile push transition)
  const slideAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.loop(Animated.sequence([
      Animated.timing(pulseAnim, { toValue: 1, duration: 700, useNativeDriver: false }),
      Animated.timing(pulseAnim, { toValue: 0, duration: 700, useNativeDriver: false }),
    ])).start();
  }, [pulseAnim]);

  useEffect(() => {
    Animated.parallel([
      Animated.timing(fadeAnim,  { toValue: 1, duration: 350, useNativeDriver: true }),
      Animated.timing(slideAnim, { toValue: 0, duration: 350, useNativeDriver: true }),
    ]).start();
  }, [fadeAnim, slideAnim]);

  // ── Fetch ──────────────────────────────────────────────────────────────────
  const fetchNotifications = useCallback(async () => {
    if (!user) {
      setNotifications(enrichMock(language));
      setLoading(false);
      setRefreshing(false);
      return;
    }
    try {
      const { data, error } = await supabase
        .from("notifications").select("*")
        .eq("user_id", user.id)
        .order("created_at", { ascending: false }).limit(50);
      if (error) throw error;
      setNotifications(data?.length ? (data as Notification[]) : enrichMock(language));
    } catch {
      setNotifications(enrichMock(language));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [user, language]);

  useEffect(() => { fetchNotifications(); }, [fetchNotifications]);
  const onRefresh = () => { setRefreshing(true); fetchNotifications(); };

  // Re-enrich mock strings when language changes
  useEffect(() => {
    setNotifications(prev => {
      const isMock = prev.length > 0 && prev[0].user_id === "";
      return isMock ? enrichMock(language) : prev;
    });
  }, [language]);

  // Realtime
  useEffect(() => {
    if (!user) return;
    const sub = supabase.channel("notifs_host")
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "notifications", filter: `user_id=eq.${user.id}` },
        (payload) => setNotifications(prev => [payload.new as Notification, ...prev]))
      .subscribe();
    return () => { supabase.removeChannel(sub); };
  }, [user]);

  // ── Mark read ──────────────────────────────────────────────────────────────
  const markAllRead = async () => {
    setNotifications(prev => prev.map(n => ({ ...n, is_read: true })));
    if (user) {
      await supabase.from("notifications").update({ is_read: true })
        .eq("user_id", user.id).eq("is_read", false);
    }
  };

  const markRead = async (id: string) => {
    setNotifications(prev => prev.map(n => n.id === id ? { ...n, is_read: true } : n));
    if (user) {
      await supabase.from("notifications").update({ is_read: true }).eq("id", id);
    }
  };

  // ── Derived ────────────────────────────────────────────────────────────────
  const displayed = notifications.filter(n => {
    if (filter === "unread")   return !n.is_read;
    if (filter === "all")      return true;
    return NOTIF_CFG[n.type]?.category === filter;
  });
  const grouped     = groupByDate(displayed, t);
  const unreadCount = notifications.filter(n => !n.is_read).length;

  // Count per category for tab badges
  const countFor = (tab: FilterTab): number => {
    if (tab === "all")    return notifications.filter(n => !n.is_read).length;
    if (tab === "unread") return notifications.filter(n => !n.is_read).length;
    return notifications.filter(n => !n.is_read && NOTIF_CFG[n.type]?.category === tab).length;
  };

  // ── Render card ────────────────────────────────────────────────────────────
  const renderNotif = (notif: Notification) => {
    const cfg      = NOTIF_CFG[notif.type] ?? NOTIF_CFG.system;
    const isUnread = !notif.is_read;
    const typeLabel= TYPE_LABEL[notif.type]?.[language] ?? TYPE_LABEL[notif.type]?.en ?? "";

    return (
      <TouchableOpacity
        key={notif.id}
        style={[S.card, isUnread && S.cardUnread]}
        onPress={() => markRead(notif.id)}
        activeOpacity={0.78}
      >
        {isUnread && (
          <LinearGradient
            colors={cfg.gradColors}
            start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}
            style={StyleSheet.absoluteFill}
          />
        )}

        {/* Left unread bar */}
        {isUnread && <View style={[S.unreadBar, { backgroundColor: cfg.iconColor }]} />}

        {/* Icon */}
        <View style={[S.iconWrap, { backgroundColor: cfg.iconBg }]}>
          <MaterialCommunityIcons name={cfg.icon as any} size={rs(22)} color={cfg.iconColor} />
        </View>

        {/* Content */}
        <View style={[S.cardContent, isRTL && S.cardContentRTL]}>
          {/* Type chip + time row */}
          <View style={[S.cardMeta, isRTL && S.rowReverse]}>
            <View style={[S.typeChip, { backgroundColor: cfg.iconColor + "18", borderColor: cfg.iconColor + "30" }]}>
              <Text style={[S.typeChipTxt, { color: cfg.iconColor }]}>{typeLabel}</Text>
            </View>
            <View style={[S.metaRight, isRTL && { flexDirection: "row-reverse" as const }]}>
              <Text style={S.cardTime}>{fmtTime(notif.created_at, t)}</Text>
              {isUnread && <View style={[S.unreadDot, { backgroundColor: cfg.iconColor }]} />}
            </View>
          </View>

          {/* Title */}
          <Text style={[S.cardTitle, isUnread && S.cardTitleUnread, isRTL && S.textRight]} numberOfLines={1}>
            {notif.title}
          </Text>

          {/* Body */}
          <Text style={[S.cardBody, isRTL && S.textRight]} numberOfLines={2}>
            {notif.body}
          </Text>
        </View>
      </TouchableOpacity>
    );
  };

  // ── Render ─────────────────────────────────────────────────────────────────
  return (
    <Animated.View style={[S.screen, { opacity: fadeAnim, transform: [{ translateY: slideAnim }] }]}>
      <ScrollView
        contentContainerStyle={S.scroll}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={INDIGO} />}
      >
        <View style={[S.inner, { paddingTop: insets.top + 16 }]}>

          {/* ── Gradient header card ────────────────────────────────────────── */}
          <LinearGradient
            colors={[GRAD_START, GRAD_END]}
            start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}
            style={S.headerCard}
          >
            <View style={[S.headerTop, isRTL && S.rowReverse]}>
              <View style={{ flexDirection: "row", alignItems: "flex-start", gap: rs(10) }}>
                <AppLogo size={rs(46)} />
                <View style={S.headerLeft}>
                <Text style={[S.tagLine, isRTL && S.textRight]}>{t("host_dashboard_tag")}</Text>
                <View style={[S.titleRow, isRTL && S.rowReverse]}>
                  <Text style={[S.pageTitle, isRTL && S.textRight]}>{t("notif_page_title")}</Text>
                  {unreadCount > 0 && (
                    <View style={S.unreadPill}>
                      <Text style={S.unreadPillTxt}>{unreadCount}</Text>
                    </View>
                  )}
                </View>
                <Text style={[S.pageSub, isRTL && S.textRight]}>{t("notif_page_sub")}</Text>
              </View>
              </View>
              <View style={S.headerIconWrap}>
                <MaterialCommunityIcons name="bell-ring-outline" size={rs(36)} color="rgba(255,255,255,0.35)" />
              </View>
            </View>

            {/* Stats inside header */}
            {!loading && notifications.length > 0 && (
              <View style={S.statsRow}>
                <View style={S.statItem}>
                  <Text style={S.statVal}>{notifications.length}</Text>
                  <Text style={S.statLbl}>{t("notif_total")}</Text>
                </View>
                <View style={S.statDivider} />
                <View style={S.statItem}>
                  <Text style={[S.statVal, { color: "#FEF9C3" }]}>{unreadCount}</Text>
                  <Text style={S.statLbl}>{t("notif_unread")}</Text>
                </View>
                <View style={S.statDivider} />
                <View style={S.statItem}>
                  <Text style={[S.statVal, { color: "#BBF7D0" }]}>{notifications.length - unreadCount}</Text>
                  <Text style={S.statLbl}>{t("notif_read")}</Text>
                </View>
              </View>
            )}
          </LinearGradient>

          {/* ── Category filter tabs ─────────────────────────────────────────── */}
          {!loading && notifications.length > 0 && (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              style={S.tabsScroll}
              contentContainerStyle={[S.tabsRow, isRTL && { flexDirection: "row-reverse" as const }]}
            >
              {FILTER_TABS.map(tab => {
                const isActive = filter === tab.key;
                const badge    = countFor(tab.key);
                const label    = TAB_LABEL[tab.key][language] ?? TAB_LABEL[tab.key].en;
                return (
                  <TouchableOpacity
                    key={tab.key}
                    style={[S.tabPill, isActive && S.tabPillOn, isActive && { borderColor: tab.color + "60" }]}
                    onPress={() => setFilter(tab.key)}
                    activeOpacity={0.8}
                  >
                    {isActive && (
                      <View style={[S.tabActiveBg, { backgroundColor: tab.color + "18" }]} />
                    )}
                    <MaterialCommunityIcons
                      name={tab.icon as any}
                      size={rs(13)}
                      color={isActive ? tab.color : "#9CA3AF"}
                    />
                    <Text style={[S.tabTxt, isActive && { color: tab.color, fontWeight: "700" as const }]}>
                      {label}
                    </Text>
                    {badge > 0 && tab.key !== "all" && (
                      <View style={[S.tabBadge, { backgroundColor: tab.color }]}>
                        <Text style={S.tabBadgeTxt}>{badge > 9 ? "9+" : badge}</Text>
                      </View>
                    )}
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          )}

          {/* Mark all + count row */}
          {!loading && notifications.length > 0 && (
            <View style={[S.toolbar, isRTL && S.rowReverse]}>
              <Text style={[S.resultsCount, isRTL && S.textRight]}>
                {displayed.length} {filter === "all" ? t("notif_total").toLowerCase() : (TAB_LABEL[filter][language] ?? "").toLowerCase()}
              </Text>
              {unreadCount > 0 && (
                <TouchableOpacity
                  style={[S.markAllBtn, isRTL && S.rowReverse]}
                  onPress={markAllRead}
                  activeOpacity={0.8}
                >
                  <MaterialCommunityIcons name="check-all" size={rs(14)} color={INDIGO} />
                  <Text style={S.markAllTxt}>{t("notif_mark_all")}</Text>
                </TouchableOpacity>
              )}
            </View>
          )}

          {/* ── Skeleton ────────────────────────────────────────────────────── */}
          {loading && (
            <View style={S.listWrap}>
              {[0, 1, 2, 3, 4].map(i => <SkeletonRow key={i} pulse={pulseAnim} />)}
            </View>
          )}

          {/* ── Empty state ──────────────────────────────────────────────────── */}
          {!loading && displayed.length === 0 && (
            <View style={S.emptyCard}>
              <LinearGradient colors={["#EEF2FF", "#F0F9FF"]} style={S.emptyIconWrap}>
                <MaterialCommunityIcons
                  name={filter === "unread" ? "bell-check-outline" : "bell-sleep-outline"}
                  size={rs(52)} color="#818CF8"
                />
              </LinearGradient>
              <Text style={S.emptyTitle}>
                {filter === "unread" ? t("notif_caught_up") : t("notif_none")}
              </Text>
              <Text style={[S.emptySub, S.textCenter]}>
                {filter === "unread" ? t("notif_caught_up_sub") : t("notif_none_sub")}
              </Text>
              {filter !== "all" && (
                <TouchableOpacity onPress={() => setFilter("all")} activeOpacity={0.85}>
                  <LinearGradient
                    colors={[GRAD_START, GRAD_END]}
                    start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }}
                    style={S.emptyBtn}
                  >
                    <Text style={S.emptyBtnTxt}>{t("notif_view_all")}</Text>
                  </LinearGradient>
                </TouchableOpacity>
              )}
            </View>
          )}

          {/* ── Grouped list ─────────────────────────────────────────────────── */}
          {!loading && grouped.map(({ label, items }) => (
            <View key={label} style={S.group}>
              <Text style={[S.groupLabel, isRTL && S.textRight]}>{label}</Text>
              <View style={S.listWrap}>
                {items.map(n => renderNotif(n))}
              </View>
            </View>
          ))}

          <View style={{ height: hp(4) }} />
        </View>
      </ScrollView>
    </Animated.View>
  );
}

// ── Enrich mock ───────────────────────────────────────────────────────────────
function enrichMock(lang: string): Notification[] {
  const strings = MOCK_STRINGS[lang] ?? MOCK_STRINGS.en;
  return MOCK.map(n => {
    const [title, body] = strings[n.type];
    return { ...n, title, body };
  });
}

// ── Styles ────────────────────────────────────────────────────────────────────
const S = StyleSheet.create({
  screen: { flex: 1, backgroundColor: BG },
  scroll: { flexGrow: 1 },
  inner:  { paddingHorizontal: wp(4.5), paddingTop: hp(5), maxWidth: 900, alignSelf: "center", width: "100%" },

  rowReverse: { flexDirection: "row-reverse" as const },
  textRight:  { textAlign: "right"  as const },
  textCenter: { textAlign: "center" as const },

  backRow:  { flexDirection: "row", alignItems: "center", gap: wp(2), marginBottom: hp(2) },
  backIcon: { width: rs(30), height: rs(30), borderRadius: rs(10), backgroundColor: "#EEF2FF", alignItems: "center", justifyContent: "center" },
  backTxt:  { fontSize: rs(13), color: INDIGO, fontWeight: "600" },

  // ── Header gradient card
  headerCard: { borderRadius: 24, padding: wp(5), marginBottom: hp(2.5), overflow: "hidden" },
  headerTop:  { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start", marginBottom: hp(2) },
  headerLeft: { flex: 1 },
  headerIconWrap: { opacity: 0.8 },
  tagLine:    { fontSize: rs(10), fontWeight: "800", color: "rgba(255,255,255,0.7)", letterSpacing: 1.8, textTransform: "uppercase", marginBottom: hp(0.4) },
  titleRow:   { flexDirection: "row", alignItems: "center", gap: wp(2.5), marginBottom: hp(0.4) },
  pageTitle:  { fontSize: rs(26), fontWeight: "800", color: "#fff", letterSpacing: -0.4 },
  unreadPill:   { paddingHorizontal: wp(2.5), paddingVertical: hp(0.25), borderRadius: 50, backgroundColor: "rgba(255,255,255,0.25)" },
  unreadPillTxt:{ fontSize: rs(12), fontWeight: "800", color: "#fff" },
  pageSub:    { fontSize: rs(12), color: "rgba(255,255,255,0.7)" },

  // Stats inside header
  statsRow:   { flexDirection: "row", backgroundColor: "rgba(255,255,255,0.15)", borderRadius: 16, paddingVertical: hp(1.4) },
  statItem:   { flex: 1, alignItems: "center" },
  statVal:    { fontSize: rs(18), fontWeight: "800", color: "#fff" },
  statLbl:    { fontSize: rs(9.5), color: "rgba(255,255,255,0.65)", fontWeight: "600", marginTop: 1 },
  statDivider:{ width: 1, backgroundColor: "rgba(255,255,255,0.2)", marginVertical: hp(0.5) },

  // ── Filter tabs
  tabsScroll: { marginBottom: hp(1.5) },
  tabsRow:    { flexDirection: "row", gap: wp(2), paddingHorizontal: wp(0.5), paddingVertical: hp(0.5) },
  tabPill:    { flexDirection: "row", alignItems: "center", gap: wp(1.5), paddingHorizontal: wp(3.5), paddingVertical: hp(0.9), borderRadius: 50, backgroundColor: "#fff", borderWidth: 1, borderColor: "#E5E7EB", overflow: "hidden" },
  tabPillOn:  { shadowColor: "#000", shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.08, shadowRadius: 6, elevation: 3 },
  tabActiveBg:{ ...StyleSheet.absoluteFillObject },
  tabTxt:     { fontSize: rs(12), fontWeight: "600", color: "#9CA3AF" },
  tabBadge:   { minWidth: rs(16), height: rs(16), borderRadius: rs(8), alignItems: "center", justifyContent: "center", paddingHorizontal: 3 },
  tabBadgeTxt:{ fontSize: rs(8), fontWeight: "800", color: "#fff" },

  // ── Toolbar
  toolbar:     { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: hp(1.5) },
  resultsCount:{ fontSize: rs(11.5), color: "#9CA3AF", fontWeight: "600" },
  markAllBtn:  { flexDirection: "row", alignItems: "center", gap: wp(1), backgroundColor: "#EEF2FF", paddingHorizontal: wp(3), paddingVertical: hp(0.7), borderRadius: 50 },
  markAllTxt:  { fontSize: rs(11.5), fontWeight: "700", color: INDIGO },

  // ── Groups
  group:     { marginBottom: hp(1.5) },
  groupLabel:{ fontSize: rs(11), fontWeight: "800", color: "#9CA3AF", letterSpacing: 1.2, textTransform: "uppercase", marginBottom: hp(1.2), marginLeft: wp(1) },
  listWrap:  { gap: hp(1.2) },

  // ── Notification card
  card: {
    flexDirection: "row", alignItems: "flex-start",
    backgroundColor: "#fff", borderRadius: 18,
    padding: wp(3.5), gap: wp(3), overflow: "hidden",
    shadowColor: "#000", shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05, shadowRadius: 8, elevation: 2, position: "relative",
  },
  cardUnread:    { shadowOpacity: 0.1, shadowRadius: 14, elevation: 5 },
  unreadBar:     { position: "absolute", left: 0, top: 0, bottom: 0, width: rs(3.5), borderRadius: rs(2) },
  iconWrap:      { width: rs(46), height: rs(46), borderRadius: rs(14), alignItems: "center", justifyContent: "center", flexShrink: 0, marginTop: hp(0.3) },
  cardContent:   { flex: 1, gap: hp(0.5) },
  cardContentRTL:{ alignItems: "flex-end" },

  // Meta row: type chip + time
  cardMeta:   { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  typeChip:   { flexDirection: "row", alignItems: "center", paddingHorizontal: wp(2), paddingVertical: hp(0.2), borderRadius: 50, borderWidth: 1 },
  typeChipTxt:{ fontSize: rs(9.5), fontWeight: "800", letterSpacing: 0.3 },
  metaRight:  { flexDirection: "row", alignItems: "center", gap: wp(1.5) },
  cardTime:   { fontSize: rs(10.5), color: "#9CA3AF", fontWeight: "500" },
  unreadDot:  { width: rs(6), height: rs(6), borderRadius: rs(3) },

  cardTitle:      { fontSize: rs(13.5), fontWeight: "600", color: "#6B7280" },
  cardTitleUnread:{ fontWeight: "800", color: "#111827" },
  cardBody:       { fontSize: rs(12.5), color: "#6B7280", lineHeight: rs(12.5) * 1.55 },

  // ── Empty
  emptyCard:    { backgroundColor: "#fff", borderRadius: 28, padding: wp(8), alignItems: "center", shadowColor: INDIGO, shadowOffset: { width: 0, height: 8 }, shadowOpacity: 0.09, shadowRadius: 20, elevation: 8, marginTop: hp(2) },
  emptyIconWrap:{ width: rs(96), height: rs(96), borderRadius: rs(28), alignItems: "center", justifyContent: "center", marginBottom: hp(2) },
  emptyTitle:   { fontSize: rs(20), fontWeight: "800", color: "#1F2937", marginBottom: hp(0.8) },
  emptySub:     { fontSize: rs(13), color: "#9CA3AF", lineHeight: rs(13) * 1.6, marginBottom: hp(3) },
  emptyBtn:     { flexDirection: "row", alignItems: "center", paddingHorizontal: wp(6), paddingVertical: hp(1.6), borderRadius: 50 },
  emptyBtnTxt:  { color: "#fff", fontSize: rs(14), fontWeight: "700" },

  // ── Home button
  homeBtn:    { flexDirection: "row", alignItems: "center", gap: wp(2), marginBottom: hp(2) },
  homeIcon:   { width: rs(32), height: rs(32), borderRadius: rs(10), backgroundColor: "#EEF2FF", alignItems: "center", justifyContent: "center" },
  homeBtnTxt: { fontSize: rs(13), color: INDIGO, fontWeight: "600" },
});

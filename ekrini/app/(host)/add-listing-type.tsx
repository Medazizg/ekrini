import { useRef } from "react";
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Dimensions,
  ScrollView,
  Animated,
} from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useLanguage } from "@/src/features/auth/LanguageContext";

// ── Responsive ─────────────────────────────────────────────────────────────────
const { width: W, height: H } = Dimensions.get("window");
const wp = (p: number) => (W * p) / 100;
const hp = (p: number) => (H * p) / 100;
const rs = (n: number) => Math.round(n * Math.min(W / 375, 1.4));

// ── Theme — same as app ────────────────────────────────────────────────────────
const INDIGO     = "#4F46E5";
const GRAD_START = "#38BDF8";
const GRAD_END   = "#6366F1";
const BG         = "#F5F6FA";

// ── Category definitions ───────────────────────────────────────────────────────
const CATEGORIES = [
  {
    key: "housing",
    icon: "home-city-outline",
    gradColors: [INDIGO, "#7C3AED"] as [string, string],
    bg: "#EEF2FF",
    iconColor: INDIGO,
    route: "/(host)/add-property",
    soon: false,
  },
  {
    key: "car",
    icon: "car-outline",
    gradColors: [GRAD_START, GRAD_END] as [string, string],
    bg: "#F0F9FF",
    iconColor: "#6366F1",
    route: "/(host)/add-car",
    soon: false,
  },
  {
    key: "other",
    icon: "dots-grid",
    gradColors: ["#9CA3AF", "#6B7280"] as [string, string],
    bg: "#F9FAFB",
    iconColor: "#9CA3AF",
    route: null,
    soon: true,
  },
] as const;

// ── AnimatedCard ───────────────────────────────────────────────────────────────
function AnimatedCard({
  cat,
  onPress,
  t,
}: {
  cat: (typeof CATEGORIES)[number];
  onPress: () => void;
  t: (k: string) => string;
}) {
  const scale = useRef(new Animated.Value(1)).current;

  const pressIn  = () => Animated.spring(scale, { toValue: 0.95, useNativeDriver: true, speed: 50 }).start();
  const pressOut = () => Animated.spring(scale, { toValue: 1,    useNativeDriver: true, speed: 30 }).start();

  return (
    <Animated.View style={{ transform: [{ scale }] }}>
      <TouchableOpacity
        activeOpacity={1}
        onPressIn={pressIn}
        onPressOut={pressOut}
        onPress={onPress}
        disabled={cat.soon}
      >
        <View style={[S.card, { backgroundColor: cat.bg, opacity: cat.soon ? 0.5 : 1 }]}>
          {/* Icon gradient */}
          <LinearGradient
            colors={cat.gradColors}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={S.iconCircle}
          >
            <MaterialCommunityIcons name={cat.icon as any} size={rs(36)} color="#fff" />
          </LinearGradient>

          {/* Text */}
          <View style={S.cardText}>
            <View style={S.cardTitleRow}>
              <Text style={S.cardTitle}>{t(`listing_type_${cat.key}`)}</Text>
              {cat.soon && (
                <View style={S.soonBadge}>
                  <Text style={S.soonTxt}>Soon</Text>
                </View>
              )}
            </View>
            <Text style={S.cardDesc}>{t(`listing_type_${cat.key}_desc`)}</Text>
          </View>

          {/* Arrow */}
          {!cat.soon && (
            <View style={[S.arrowWrap, { backgroundColor: cat.iconColor + "18" }]}>
              <MaterialCommunityIcons name="chevron-right" size={rs(22)} color={cat.iconColor} />
            </View>
          )}
        </View>
      </TouchableOpacity>
    </Animated.View>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
export default function AddListingTypeScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { t }  = useLanguage();

  return (
    <View style={S.screen}>
      {/* ── Header — same gradient as app ── */}
      <LinearGradient
        colors={[GRAD_START, GRAD_END]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={[S.header, { paddingTop: insets.top + hp(1.5) }]}
      >
        <TouchableOpacity style={S.backBtn} onPress={() => router.back()} activeOpacity={0.8}>
          <MaterialCommunityIcons name="arrow-left" size={rs(22)} color="#fff" />
        </TouchableOpacity>
        <View style={S.headerContent}>
          <Text style={S.headerTitle}>{t("add_listing_title")}</Text>
          <Text style={S.headerSub}>{t("add_listing_sub")}</Text>
        </View>
      </LinearGradient>

      {/* ── Body ── */}
      <ScrollView
        contentContainerStyle={[S.body, { paddingBottom: insets.bottom + hp(4) }]}
        showsVerticalScrollIndicator={false}
      >
        <Text style={S.sectionLabel}>{t("select_category")}</Text>

        {CATEGORIES.map((cat) => (
          <AnimatedCard
            key={cat.key}
            cat={cat}
            onPress={() => { if (cat.route) router.push(cat.route as any); }}
            t={t}
          />
        ))}

        {/* Info footer */}
        <View style={S.infoBox}>
          <MaterialCommunityIcons name="information-outline" size={rs(16)} color={INDIGO} />
          <Text style={S.infoTxt}>{t("listing_type_info")}</Text>
        </View>
      </ScrollView>
    </View>
  );
}

// ── Styles ────────────────────────────────────────────────────────────────────
const S = StyleSheet.create({
  screen: { flex: 1, backgroundColor: BG },

  header: {
    paddingHorizontal: wp(5),
    paddingBottom: hp(3.5),
    gap: hp(1.5),
    borderBottomLeftRadius: 28,
    borderBottomRightRadius: 28,
    shadowColor: "#6366F1",
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.25,
    shadowRadius: 14,
    elevation: 12,
  },
  backBtn: {
    width: rs(40), height: rs(40),
    borderRadius: rs(12),
    backgroundColor: "rgba(255,255,255,0.22)",
    alignItems: "center", justifyContent: "center",
  },
  headerContent: { gap: hp(0.4) },
  headerTitle: { fontSize: rs(26), fontWeight: "800", color: "#fff" },
  headerSub:   { fontSize: rs(14), color: "rgba(255,255,255,0.82)", fontWeight: "500" },

  body: {
    paddingHorizontal: wp(5),
    paddingTop: hp(3),
    gap: hp(1.8),
  },
  sectionLabel: {
    fontSize: rs(11),
    fontWeight: "800",
    color: "#9CA3AF",
    letterSpacing: 1.5,
    textTransform: "uppercase",
    marginBottom: hp(0.2),
  },

  // ── Card
  card: {
    flexDirection: "row",
    alignItems: "center",
    borderRadius: 22,
    padding: wp(4),
    gap: wp(4),
    shadowColor: "#6366F1",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.07,
    shadowRadius: 12,
    elevation: 3,
  },
  iconCircle: {
    width: rs(72), height: rs(72),
    borderRadius: rs(22),
    alignItems: "center", justifyContent: "center",
  },
  cardText:     { flex: 1, gap: hp(0.4) },
  cardTitleRow: { flexDirection: "row", alignItems: "center", gap: wp(2) },
  cardTitle:    { fontSize: rs(17), fontWeight: "800", color: "#111827" },
  cardDesc:     { fontSize: rs(12.5), color: "#6B7280", fontWeight: "500", lineHeight: rs(18) },

  arrowWrap: {
    width: rs(36), height: rs(36),
    borderRadius: rs(12),
    alignItems: "center", justifyContent: "center",
  },

  // ── Soon badge
  soonBadge: {
    backgroundColor: "#F3F4F6",
    paddingHorizontal: wp(2), paddingVertical: 2,
    borderRadius: 50,
  },
  soonTxt: { fontSize: rs(9), fontWeight: "700", color: "#9CA3AF", textTransform: "uppercase" },

  // ── Info footer
  infoBox: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: wp(2.5),
    backgroundColor: "#EEF2FF",
    borderRadius: 16,
    padding: wp(4),
    marginTop: hp(0.5),
  },
  infoTxt: { flex: 1, fontSize: rs(12.5), color: INDIGO, fontWeight: "500", lineHeight: rs(18) },
});

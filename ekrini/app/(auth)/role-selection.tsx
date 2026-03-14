import { useRef } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Animated,
  Platform,
} from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { useRouter } from "expo-router";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useLanguage } from "@/src/features/auth/LanguageContext";
import { tabletContainer, rs, hp, wp } from "@/src/utils/responsive";

// ── Theme — matches login/register design system ──────────────────────────────
const BLUE       = "#3B82F6";
const INDIGO     = "#6366F1";
const DARK       = "#1F2937";
const GRAY       = "#6B7280";
const BG         = "#F5F6FA";
const GRAD_START = "#38BDF8";
const GRAD_END   = "#6366F1";

export default function RoleSelectionScreen() {
  const router = useRouter();
  const { t } = useLanguage();

  const clientScale = useRef(new Animated.Value(1)).current;
  const hostScale   = useRef(new Animated.Value(1)).current;

  const pressIn  = (anim: Animated.Value) =>
    Animated.spring(anim, { toValue: 0.97, useNativeDriver: Platform.OS !== "web", speed: 50, bounciness: 4 }).start();
  const pressOut = (anim: Animated.Value) =>
    Animated.spring(anim, { toValue: 1,    useNativeDriver: Platform.OS !== "web", speed: 25, bounciness: 4 }).start();

  const go = (role: "client" | "host") =>
    router.push(`/(auth)/login?role=${role}` as any);

  return (
    <View style={styles.screen}>
      <View style={styles.center}>
        <View style={[styles.card, tabletContainer]}>

          {/* ── Small top label ───────────────────────────────────── */}
          <Text style={styles.screenLabel}>{t("continue")}</Text>

          {/* ── Heading ──────────────────────────────────────────── */}
          <View style={styles.header}>
            <Text style={styles.title}>{t("role_title")}</Text>
            <Text style={styles.subtitle}>{t("role_subtitle")}</Text>
          </View>

          {/* ── Role Cards ───────────────────────────────────────── */}
          <View style={styles.roleCards}>

            {/* Client card — white / inactive */}
            <Animated.View style={{ transform: [{ scale: clientScale }] }}>
              <TouchableOpacity
                onPress={() => go("client")}
                onPressIn={() => pressIn(clientScale)}
                onPressOut={() => pressOut(clientScale)}
                activeOpacity={1}
                style={styles.cardClient}
              >
                <View style={styles.iconCircleClient}>
                  <MaterialCommunityIcons
                    name="account-search"
                    size={rs(28)}
                    color={BLUE}
                  />
                </View>

                <View style={styles.cardBody}>
                  <Text style={styles.cardTitleClient}>{t("client")}</Text>
                  <Text style={styles.cardDescClient}>{t("client_desc")}</Text>
                </View>

                <View style={styles.arrowClient}>
                  <MaterialCommunityIcons
                    name="chevron-right"
                    size={rs(17)}
                    color={BLUE}
                  />
                </View>
              </TouchableOpacity>
            </Animated.View>

            {/* Host card — gradient / active */}
            <Animated.View style={{ transform: [{ scale: hostScale }] }}>
              <LinearGradient
                colors={[GRAD_START, GRAD_END]}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 0 }}
                style={styles.cardHostGradient}
              >
                <TouchableOpacity
                  onPress={() => go("host")}
                  onPressIn={() => pressIn(hostScale)}
                  onPressOut={() => pressOut(hostScale)}
                  activeOpacity={1}
                  style={styles.cardHostInner}
                >
                  <View style={styles.iconCircleHost}>
                    <MaterialCommunityIcons
                      name="home-account"
                      size={rs(28)}
                      color="#ffffff"
                    />
                  </View>

                  <View style={styles.cardBody}>
                    <Text style={styles.cardTitleHost}>{t("host")}</Text>
                    <Text style={styles.cardDescHost}>{t("host_desc")}</Text>
                  </View>

                  <View style={styles.arrowHost}>
                    <MaterialCommunityIcons
                      name="chevron-right"
                      size={rs(17)}
                      color="rgba(255,255,255,0.9)"
                    />
                  </View>
                </TouchableOpacity>
              </LinearGradient>
            </Animated.View>
          </View>

          {/* ── Footer hint ──────────────────────────────────────── */}
          <Text style={styles.hint}>{t("switch_roles")}</Text>

          {/* ── Hidden admin link ────────────────────────────────── */}
          <TouchableOpacity
            onPress={() => router.push("/(auth)/login?role=admin" as any)}
            style={styles.adminLink}
            activeOpacity={0.6}
          >
            <MaterialCommunityIcons name="shield-key-outline" size={rs(12)} color="#C4C4C4" />
            <Text style={styles.adminLinkText}>Platform Admin</Text>
          </TouchableOpacity>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: BG,
  },
  center: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: wp(5),
  },

  // ── Outer card — same as login/register ──────────────────────────
  card: {
    backgroundColor: "#ffffff",
    borderRadius: 28,
    padding: wp(6),
    shadowColor: INDIGO,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.10,
    shadowRadius: 24,
    elevation: 8,
  },

  // ── Header ───────────────────────────────────────────────────────
  screenLabel: {
    fontSize: rs(12),
    fontWeight: "600",
    color: INDIGO,
    letterSpacing: 0.4,
    marginBottom: hp(1.5),
  },
  header: {
    marginBottom: hp(3),
  },
  title: {
    fontSize: rs(28),
    fontWeight: "800",
    color: DARK,
    letterSpacing: -0.4,
    marginBottom: hp(0.7),
  },
  subtitle: {
    fontSize: rs(13),
    color: GRAY,
    lineHeight: rs(13) * 1.6,
  },

  // ── Role cards container ──────────────────────────────────────────
  roleCards: {
    gap: hp(1.8),
    marginBottom: hp(0.5),
  },

  // Client card (white)
  cardClient: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#ffffff",
    borderRadius: 16,
    paddingVertical: hp(2),
    paddingHorizontal: wp(4),
    gap: wp(3.5),
    borderWidth: 1.5,
    borderColor: "#E9EBF0",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.06,
    shadowRadius: 10,
    elevation: 3,
  },
  iconCircleClient: {
    width: rs(52),
    height: rs(52),
    borderRadius: rs(26),
    backgroundColor: "#EFF6FF",
    alignItems: "center",
    justifyContent: "center",
  },
  arrowClient: {
    width: rs(30),
    height: rs(30),
    borderRadius: rs(15),
    backgroundColor: "#EFF6FF",
    alignItems: "center",
    justifyContent: "center",
  },

  // Host card (gradient)
  cardHostGradient: {
    borderRadius: 16,
    overflow: "hidden",
    shadowColor: INDIGO,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.30,
    shadowRadius: 18,
    elevation: 10,
  },
  cardHostInner: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: hp(2),
    paddingHorizontal: wp(4),
    gap: wp(3.5),
  },
  iconCircleHost: {
    width: rs(52),
    height: rs(52),
    borderRadius: rs(26),
    backgroundColor: "rgba(255,255,255,0.22)",
    alignItems: "center",
    justifyContent: "center",
  },
  arrowHost: {
    width: rs(30),
    height: rs(30),
    borderRadius: rs(15),
    backgroundColor: "rgba(255,255,255,0.18)",
    alignItems: "center",
    justifyContent: "center",
  },

  // Shared card body
  cardBody: {
    flex: 1,
  },
  cardTitleClient: {
    fontSize: rs(16),
    fontWeight: "700",
    color: DARK,
    marginBottom: hp(0.35),
  },
  cardDescClient: {
    fontSize: rs(12.5),
    color: GRAY,
    lineHeight: rs(12.5) * 1.5,
  },
  cardTitleHost: {
    fontSize: rs(16),
    fontWeight: "700",
    color: "#ffffff",
    marginBottom: hp(0.35),
  },
  cardDescHost: {
    fontSize: rs(12.5),
    color: "rgba(255,255,255,0.82)",
    lineHeight: rs(12.5) * 1.5,
  },

  // ── Footer ───────────────────────────────────────────────────────
  hint: {
    fontSize: rs(12),
    color: "#9CA3AF",
    textAlign: "center",
    marginTop: hp(3),
  },
  adminLink: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
    marginTop: hp(1.5),
  },
  adminLinkText: {
    fontSize: rs(10),
    color: "#C4C4C4",
    letterSpacing: 0.5,
  },
});

import { useState, useEffect, useRef } from "react";
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
} from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { useRouter, useLocalSearchParams } from "expo-router";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useAuth } from "@/src/features/auth/AuthContext";
import { useLanguage } from "@/src/features/auth/LanguageContext";
import LoadingOverlay from "@/src/components/LoadingOverlay";
import { tabletContainer, rs, hp, wp } from "@/src/utils/responsive";

// ── Theme ────────────────────────────────────────────────────────────────────
const INDIGO     = "#4F46E5";
const SKY        = "#0EA5E9";
const GRAD_START = "#0EA5E9";
const GRAD_END   = "#4F46E5";

export default function LoginScreen() {
  const router = useRouter();
  const { role } = useLocalSearchParams();
  const { signIn, user, session, loading: authLoading } = useAuth();
  const { t, isRTL } = useLanguage();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  // Track whether the user just attempted a login, so we don't navigate
  // on the initial mount if a stale session is already cached.
  const loginAttempted = useRef(false);

  const isHost = role === "host";

  // Navigate only after React has committed auth state to the tree.
  // This avoids the mobile race-condition where router.replace fires
  // before onAuthStateChange (SecureStore async write) updates user/session.
  useEffect(() => {
    if (loginAttempted.current && !authLoading && user && session) {
      const userRole = user.user_metadata?.role;
      if (userRole === "owner") {
        router.replace("/(admin)/dashboard" as any);
      } else if (userRole === "host") {
        router.replace("/(host)/dashboard" as any);
      } else {
        router.replace("/(client)/home" as any);
      }
    }
  }, [authLoading, user, session, router]);

  const handleLogin = async () => {
    if (!email.trim() || !password.trim()) { setError(t("fill_all_fields")); return; }
    if (!email.includes("@")) { setError(t("invalid_email")); return; }
    setError("");
    setLoading(true);
    try {
      const { error } = await signIn(email.trim(), password);
      if (error) {
        if ((error as any)?.status === 429 || error.message?.toLowerCase().includes("too many")) setError(t("rate_limit_exceeded"));
        else if (error.message?.includes("Email not confirmed")) setError(t("confirm_email_first"));
        else if (error.message?.includes("Invalid login credentials")) setError(t("invalid_credentials"));
        else setError(error.message || t("login_failed"));
      } else {
        // Flag that we expect navigation; the useEffect above will navigate
        // once user+session are confirmed in the React tree (no race condition).
        loginAttempted.current = true;
      }
    } catch {
      setError(t("unexpected_error"));
    } finally {
      setLoading(false);
    }
  };

  const handleRegister = () =>
    router.push(isHost ? "/(auth)/register-host" as any : "/(auth)/register-client" as any);

  const dir = isRTL ? "row-reverse" : "row";

  return (
    <View style={styles.screen}>
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : "height"} style={{ flex: 1 }}>
        <ScrollView
          contentContainerStyle={styles.scroll}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View style={[styles.card, tabletContainer]}>

            {/* Top row: "Sign In" label + language switcher */}
            <View style={styles.cardTopRow}>
              <Text style={[styles.screenLabel, isRTL && { textAlign: "right" }]}>{t("sign_in")}</Text>
            </View>

            {/* Heading */}
            <View style={[styles.header, isRTL && { alignItems: "flex-end" }]}>
              <Text style={[styles.title, isRTL && { textAlign: "right" }]}>
                {t("welcome_back")}
              </Text>
              <Text style={[styles.subtitle, isRTL && { textAlign: "right" }]}>
                {isHost ? t("sign_in_subtitle_host") : t("sign_in_subtitle_client")}
              </Text>
            </View>

            {/* Error */}
            {error ? (
              <View style={[styles.errorBox, { flexDirection: dir }]}>
                <MaterialCommunityIcons name="alert-circle" size={rs(18)} color="#DC2626" />
                <Text style={[styles.errorText, isRTL && { marginRight: wp(2), marginLeft: 0 }]}>{error}</Text>
              </View>
            ) : null}

            {/* Email */}
            <View style={styles.fieldGroup}>
              <Text style={[styles.label, isRTL && { textAlign: "right" }]}>{t("email_or_phone")}</Text>
              <View style={[styles.inputRow, { flexDirection: dir }]}>
                <MaterialCommunityIcons name="email-outline" size={rs(19)} color="#818CF8" />
                <TextInput
                  placeholder="example@mail.com"
                  placeholderTextColor="#94A3B8"
                  value={email}
                  onChangeText={setEmail}
                  keyboardType="email-address"
                  autoCapitalize="none"
                  style={[styles.input, isRTL && { marginRight: wp(2), marginLeft: 0, textAlign: "right" }]}
                />
              </View>
            </View>

            {/* Password */}
            <View style={styles.fieldGroup}>
              <View style={[styles.labelRow, { flexDirection: dir }]}>
                <Text style={styles.label}>{t("password")}</Text>
                <TouchableOpacity onPress={() => router.push("/(auth)/forgot-password" as any)}>
                  <Text style={styles.forgotText}>{t("forgot_password")}</Text>
                </TouchableOpacity>
              </View>
              <View style={[styles.inputRow, { flexDirection: dir }]}>
                <MaterialCommunityIcons name="lock-outline" size={rs(19)} color="#818CF8" />
                <TextInput
                  placeholder="Min. 8 characters"
                  placeholderTextColor="#94A3B8"
                  value={password}
                  onChangeText={setPassword}
                  secureTextEntry={!showPassword}
                  style={[styles.input, isRTL && { marginRight: wp(2), marginLeft: 0, textAlign: "right" }]}
                />
                <TouchableOpacity onPress={() => setShowPassword(!showPassword)}>
                  <MaterialCommunityIcons
                    name={showPassword ? "eye" : "eye-off"}
                    size={rs(19)}
                    color="#818CF8"
                  />
                </TouchableOpacity>
              </View>
            </View>

            {/* Sign In gradient button */}
            <LinearGradient
              colors={[GRAD_START, GRAD_END]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              style={styles.signInBtn}
            >
              <TouchableOpacity
                onPress={handleLogin}
                disabled={loading}
                style={styles.signInBtnInner}
                activeOpacity={0.85}
              >
                <Text style={styles.signInText}>{t("sign_in")}</Text>
              </TouchableOpacity>
            </LinearGradient>

            {/* Register link */}
            <View style={[styles.registerRow, { flexDirection: dir }]}>
              <Text style={styles.registerLabel}>{t("no_account")}</Text>
              <TouchableOpacity
                onPress={handleRegister}
                style={{ flexDirection: "row", alignItems: "center", gap: 2 }}
              >
                <Text style={styles.registerLink}>{t("sign_up")}</Text>
                <MaterialCommunityIcons name="chevron-right" size={rs(15)} color={INDIGO} />
              </TouchableOpacity>
            </View>

            {/* Secure */}
            <Text style={styles.secureText}>{t("secure_encryption")}</Text>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>

      <LoadingOverlay visible={loading} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: "#F8FAFC",
  },
  scroll: {
    flexGrow: 1,
    justifyContent: "center",
    alignItems: "center",
    paddingVertical: hp(10),
    paddingHorizontal: wp(5),
  },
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
  cardTopRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: hp(2),
    zIndex: 200,
  },
  screenLabel: {
    fontSize: rs(12),
    fontWeight: "600",
    color: INDIGO,
    letterSpacing: 0.4,
  },
  header: {
    marginBottom: hp(2.8),
  },
  title: {
    fontSize: rs(30),
    fontWeight: "800",
    color: INDIGO,
    marginBottom: hp(0.7),
    letterSpacing: -0.3,
  },
  subtitle: {
    fontSize: rs(13),
    color: "#9CA3AF",
    lineHeight: rs(13) * 1.6,
  },
  errorBox: {
    alignItems: "center",
    backgroundColor: "#FEF2F2",
    borderWidth: 1,
    borderColor: "#FECACA",
    borderRadius: 12,
    padding: wp(3),
    marginBottom: hp(2),
    gap: wp(2),
  },
  errorText: {
    color: "#DC2626",
    fontSize: rs(13),
    flex: 1,
    marginLeft: wp(2),
  },
  fieldGroup: {
    marginBottom: hp(2),
  },
  label: {
    fontSize: rs(13),
    fontWeight: "600",
    color: "#374151",
    marginBottom: hp(0.8),
  },
  labelRow: {
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: hp(0.8),
  },
  forgotText: {
    fontSize: rs(13),
    color: SKY,
    fontWeight: "600",
  },
  inputRow: {
    alignItems: "center",
    backgroundColor: "#ffffff",
    borderWidth: 1.5,
    borderColor: "#E5E7EB",
    borderRadius: 14,
    paddingHorizontal: wp(4),
    paddingVertical: hp(1.6),
    gap: wp(2.5),
  },
  input: {
    flex: 1,
    fontSize: rs(14),
    color: "#1F2937",
    marginLeft: wp(1.5),
    padding: 0,
  },
  signInBtn: {
    borderRadius: 50,
    marginBottom: hp(2.8),
    overflow: "hidden",
    shadowColor: GRAD_END,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.35,
    shadowRadius: 14,
    elevation: 8,
  },
  signInBtnInner: {
    paddingVertical: hp(1.9),
    alignItems: "center",
  },
  signInText: {
    color: "#ffffff",
    fontSize: rs(16),
    fontWeight: "700",
    letterSpacing: 0.5,
  },
  registerRow: {
    justifyContent: "center",
    alignItems: "center",
    marginBottom: hp(2.5),
  },
  registerLabel: {
    fontSize: rs(13.5),
    color: "#6B7280",
  },
  registerLink: {
    fontSize: rs(13.5),
    color: INDIGO,
    fontWeight: "700",
  },
  secureText: {
    fontSize: rs(9.5),
    color: "#C4C4C4",
    textAlign: "center",
    letterSpacing: 1.2,
    fontWeight: "600",
  },
});

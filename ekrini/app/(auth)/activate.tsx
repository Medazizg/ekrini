import { useState, useEffect } from "react";
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  ActivityIndicator,
} from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { useRouter } from "expo-router";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { supabase } from "@/src/services/supabase";
import { useLanguage } from "@/src/features/auth/LanguageContext";
import LoadingOverlay from "@/src/components/LoadingOverlay";
import { tabletContainer, rs, hp, wp } from "@/src/utils/responsive";

// ── Theme (same as login) ────────────────────────────────────────────────────
const INDIGO     = "#4F46E5";
const GRAD_START = "#0EA5E9";
const GRAD_END   = "#4F46E5";

type ScreenState = "loading" | "form" | "success" | "expired";

export default function ActivateScreen() {
  const router = useRouter();
  const { t, isRTL } = useLanguage();
  const [screenState, setScreenState] = useState<ScreenState>("loading");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    // On web: check if the URL hash contains an error (e.g. otp_expired)
    if (Platform.OS === "web" && typeof window !== "undefined") {
      const hash = window.location.hash.substring(1);
      const params = new URLSearchParams(hash);
      if (params.get("error_code")) {
        setScreenState("expired");
        return;
      }
    }

    // Check if there is already a valid session (e.g. detectSessionInUrl already set it)
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (session) {
        setScreenState("form");
      }
    });

    // Listen for PASSWORD_RECOVERY — fires when Supabase auto-parses the URL token
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "PASSWORD_RECOVERY" && session) {
        setScreenState("form");
      }
      if (event === "SIGNED_IN" && session) {
        setScreenState("form");
      }
    });

    // If nothing happens within 10 s, show "link expired" state
    const timer = setTimeout(() => {
      setScreenState((prev) => (prev === "loading" ? "expired" : prev));
    }, 10000);

    return () => {
      subscription.unsubscribe();
      clearTimeout(timer);
    };
  }, []);

  const handleSetPassword = async () => {
    if (!password.trim() || !confirmPassword.trim()) { setError(t("fill_all_fields")); return; }
    if (password.length < 6) { setError(t("password_min")); return; }
    if (password !== confirmPassword) { setError(t("passwords_no_match")); return; }
    setError("");
    setLoading(true);
    try {
      const { error } = await supabase.auth.updateUser({ password });
      if (error) {
        setError(error.message || t("password_update_failed"));
      } else {
        setScreenState("success");
      }
    } catch {
      setError(t("unexpected_error"));
    } finally {
      setLoading(false);
    }
  };

  const dir = isRTL ? "row-reverse" : "row";

  // ── Loading state ───────────────────────────────────────────────────────────
  if (screenState === "loading") {
    return (
      <View style={styles.screen}>        <View style={styles.centerFull}>
          <View style={[styles.card, tabletContainer, styles.centerCard]}>
            <View style={styles.iconCircle}>
              <ActivityIndicator size="large" color={INDIGO} />
            </View>
            <Text style={[styles.title, { textAlign: "center" }]}>
              {t("activate_title")}
            </Text>
            <Text style={[styles.subtitle, { textAlign: "center" }]}>
              {t("activate_verifying")}
            </Text>
          </View>
        </View>
      </View>
    );
  }

  // ── Expired / invalid link state ───────────────────────────────────────────
  if (screenState === "expired") {
    return (
      <View style={styles.screen}>        <View style={styles.centerFull}>
          <View style={[styles.card, tabletContainer, styles.centerCard]}>
            <View style={[styles.iconCircle, { backgroundColor: "#FEF2F2" }]}>
              <MaterialCommunityIcons name="link-off" size={rs(48)} color="#DC2626" />
            </View>
            <Text style={[styles.title, { color: "#DC2626", textAlign: "center" }]}>
              {t("activate_link_expired")}
            </Text>
            <Text style={[styles.subtitle, { textAlign: "center", marginBottom: hp(3) }]}>
              {t("activate_link_expired_desc")}
            </Text>
            <LinearGradient
              colors={[GRAD_START, GRAD_END]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              style={styles.actionBtn}
            >
              <TouchableOpacity
                onPress={() => router.replace("/(auth)/forgot-password" as any)}
                style={styles.actionBtnInner}
                activeOpacity={0.85}
              >
                <Text style={styles.actionBtnText}>{t("send_reset_link")}</Text>
              </TouchableOpacity>
            </LinearGradient>
            <TouchableOpacity
              onPress={() => router.replace("/(auth)/role-selection" as any)}
              style={{ marginTop: hp(1) }}
            >
              <Text style={styles.backText}>{t("back_to_login")}</Text>
            </TouchableOpacity>
            <Text style={styles.secureText}>{t("secure_encryption")}</Text>
          </View>
        </View>
      </View>
    );
  }

  // ── Success state ──────────────────────────────────────────────────────────
  if (screenState === "success") {
    return (
      <View style={styles.screen}>        <View style={styles.centerFull}>
          <View style={[styles.card, tabletContainer, styles.centerCard]}>
            <View style={[styles.iconCircle, { backgroundColor: "#ECFDF5" }]}>
              <MaterialCommunityIcons name="check-circle-outline" size={rs(56)} color="#10B981" />
            </View>
            <Text style={[styles.title, { color: "#10B981", textAlign: "center" }]}>
              {t("password_updated_title")}
            </Text>
            <Text style={[styles.subtitle, { textAlign: "center", marginBottom: hp(3) }]}>
              {t("password_updated_desc")}
            </Text>
            <LinearGradient
              colors={[GRAD_START, GRAD_END]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              style={styles.actionBtn}
            >
              <TouchableOpacity
                onPress={() => router.replace("/(auth)/role-selection" as any)}
                style={styles.actionBtnInner}
                activeOpacity={0.85}
              >
                <Text style={styles.actionBtnText}>{t("back_to_login")}</Text>
              </TouchableOpacity>
            </LinearGradient>
            <Text style={styles.secureText}>{t("secure_encryption")}</Text>
          </View>
        </View>
      </View>
    );
  }

  // ── Password form ──────────────────────────────────────────────────────────
  return (
    <View style={styles.screen}>
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : "height"} style={{ flex: 1 }}>
        <ScrollView
          contentContainerStyle={styles.scroll}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View style={[styles.card, tabletContainer]}>

            {/* Screen label */}
            <Text style={[styles.screenLabel, isRTL && { textAlign: "right" }]}>
              {t("activate_label")}
            </Text>

            {/* Heading */}
            <View style={[styles.header, isRTL && { alignItems: "flex-end" }]}>
              <Text style={[styles.title, isRTL && { textAlign: "right" }]}>
                {t("activate_title")}
              </Text>
              <Text style={[styles.subtitle, isRTL && { textAlign: "right" }]}>
                {t("activate_subtitle")}
              </Text>
            </View>

            {/* Error */}
            {error ? (
              <View style={[styles.errorBox, { flexDirection: dir }]}>
                <MaterialCommunityIcons name="alert-circle" size={rs(18)} color="#DC2626" />
                <Text style={[styles.errorText, isRTL && { marginRight: wp(2), marginLeft: 0 }]}>
                  {error}
                </Text>
              </View>
            ) : null}

            {/* New Password */}
            <View style={styles.fieldGroup}>
              <Text style={[styles.label, isRTL && { textAlign: "right" }]}>
                {t("new_password")}
              </Text>
              <View style={[styles.inputRow, { flexDirection: dir }]}>
                <MaterialCommunityIcons name="lock-outline" size={rs(19)} color="#818CF8" />
                <TextInput
                  placeholder="Min. 6 characters"
                  placeholderTextColor="#94A3B8"
                  value={password}
                  onChangeText={setPassword}
                  secureTextEntry={!showPassword}
                  style={[
                    styles.input,
                    isRTL && { marginRight: wp(2), marginLeft: 0, textAlign: "right" },
                  ]}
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

            {/* Confirm Password */}
            <View style={styles.fieldGroup}>
              <Text style={[styles.label, isRTL && { textAlign: "right" }]}>
                {t("confirm_new_password")}
              </Text>
              <View style={[styles.inputRow, { flexDirection: dir }]}>
                <MaterialCommunityIcons name="lock-check-outline" size={rs(19)} color="#818CF8" />
                <TextInput
                  placeholder="Confirm your new password"
                  placeholderTextColor="#94A3B8"
                  value={confirmPassword}
                  onChangeText={setConfirmPassword}
                  secureTextEntry={!showConfirm}
                  style={[
                    styles.input,
                    isRTL && { marginRight: wp(2), marginLeft: 0, textAlign: "right" },
                  ]}
                />
                <TouchableOpacity onPress={() => setShowConfirm(!showConfirm)}>
                  <MaterialCommunityIcons
                    name={showConfirm ? "eye" : "eye-off"}
                    size={rs(19)}
                    color="#818CF8"
                  />
                </TouchableOpacity>
              </View>
            </View>

            {/* Submit button */}
            <LinearGradient
              colors={[GRAD_START, GRAD_END]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              style={styles.actionBtn}
            >
              <TouchableOpacity
                onPress={handleSetPassword}
                disabled={loading}
                style={styles.actionBtnInner}
                activeOpacity={0.85}
              >
                <Text style={styles.actionBtnText}>{t("set_password_btn")}</Text>
              </TouchableOpacity>
            </LinearGradient>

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
  centerFull: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: wp(5),
  },
  centerCard: {
    alignItems: "center",
    paddingVertical: hp(5),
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
  screenLabel: {
    fontSize: rs(12),
    fontWeight: "600",
    color: INDIGO,
    letterSpacing: 0.4,
    marginBottom: hp(2),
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
  actionBtn: {
    borderRadius: 50,
    marginBottom: hp(2.8),
    overflow: "hidden",
    shadowColor: GRAD_END,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.35,
    shadowRadius: 14,
    elevation: 8,
  },
  actionBtnInner: {
    paddingVertical: hp(1.9),
    alignItems: "center",
  },
  actionBtnText: {
    color: "#ffffff",
    fontSize: rs(16),
    fontWeight: "700",
    letterSpacing: 0.5,
  },
  iconCircle: {
    backgroundColor: "#EEF2FF",
    borderRadius: 999,
    padding: wp(6),
    marginBottom: hp(3),
  },
  backText: {
    fontSize: rs(13),
    color: INDIGO,
    fontWeight: "600",
  },
  secureText: {
    fontSize: rs(9.5),
    color: "#C4C4C4",
    textAlign: "center",
    letterSpacing: 1.2,
    fontWeight: "600",
    marginTop: hp(1),
  },
});

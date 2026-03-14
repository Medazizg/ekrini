import { useState } from "react";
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
import { useRouter } from "expo-router";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useAuth } from "@/src/features/auth/AuthContext";
import { useLanguage } from "@/src/features/auth/LanguageContext";
import LoadingOverlay from "@/src/components/LoadingOverlay";
import PhoneInput from "@/src/components/PhoneInput";
import { tabletContainer, rs, hp, wp } from "@/src/utils/responsive";

const INDIGO     = "#4F46E5";
const GRAD_START = "#0EA5E9";
const GRAD_END   = "#4F46E5";

export default function RegisterHostScreen() {
  const router = useRouter();
  const { signUp } = useAuth();
  const { t, isRTL } = useLanguage();
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const handleRegister = async () => {
    if (!fullName.trim() || !email.trim() || !phone.trim() || !password.trim() || !confirmPassword.trim()) {
      setError(t("fill_all_fields")); return;
    }
    if (!email.includes("@")) { setError(t("invalid_email")); return; }
    if (password.length < 6) { setError(t("password_min")); return; }
    if (password !== confirmPassword) { setError(t("passwords_no_match")); return; }

    setError("");
    setLoading(true);
    try {
      const { error } = await signUp(email.trim(), password, fullName.trim(), phone.trim(), "host");
      if (error) {
        if (
          (error as any)?.status === 429 ||
          (error as any)?.code === "over_email_send_rate_limit" ||
          error.message?.toLowerCase().includes("too many") ||
          error.message?.toLowerCase().includes("rate limit")
        ) {
          setError(t("rate_limit_exceeded"));
        } else {
          setError(error.message || t("registration_failed"));
        }
      } else {
        router.replace("/(client)/home" as any);
      }
    } catch {
      setError(t("unexpected_error"));
    } finally {
      setLoading(false);
    }
  };

  const dir = isRTL ? "row-reverse" : "row";

  return (
    <View style={styles.screen}>
      {/* Back button */}
      <TouchableOpacity style={styles.backBtn} onPress={() => router.back()}>
        <MaterialCommunityIcons
          name={isRTL ? "arrow-right" : "arrow-left"}
          size={rs(24)}
          color="#374151"
        />
      </TouchableOpacity>

      {/* Language button */}
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : "height"} style={{ flex: 1 }}>
        <ScrollView
          contentContainerStyle={styles.scroll}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View style={[styles.card, tabletContainer]}>

            {/* Header */}
            <View style={[styles.header, isRTL && { alignItems: "flex-end" }]}>
              <Text style={[styles.title, isRTL && { textAlign: "right" }]}>
                {t("become_host")}
              </Text>
              <Text style={[styles.subtitle, isRTL && { textAlign: "right" }]}>
                {t("register_subtitle_host")}
              </Text>
            </View>

            {/* Info banner */}
            <View style={[styles.infoBanner, { flexDirection: dir }]}>
              <MaterialCommunityIcons name="information-outline" size={rs(18)} color={INDIGO} />
              <Text style={[styles.infoText, isRTL && { marginRight: wp(2), marginLeft: 0, textAlign: "right" }]}>
                {t("host_info")}
              </Text>
            </View>

            {/* Error */}
            {error ? (
              <View style={[styles.errorBox, { flexDirection: dir }]}>
                <MaterialCommunityIcons name="alert-circle" size={rs(20)} color="#DC2626" />
                <Text style={[styles.errorText, isRTL && { marginRight: wp(2), marginLeft: 0 }]}>{error}</Text>
              </View>
            ) : null}

            {/* Full Name */}
            <View style={styles.fieldGroup}>
              <Text style={[styles.label, isRTL && { textAlign: "right" }]}>{t("full_name")}</Text>
              <View style={[styles.inputRow, { flexDirection: dir }]}>
                <MaterialCommunityIcons name="account-outline" size={rs(20)} color="#818CF8" />
                <TextInput
                  placeholder="fullname"
                  placeholderTextColor="#94A3B8"
                  value={fullName}
                  onChangeText={setFullName}
                  style={[styles.input, isRTL && { marginRight: wp(2), marginLeft: 0, textAlign: "right" }]}
                />
              </View>
            </View>

            {/* Email */}
            <View style={styles.fieldGroup}>
              <Text style={[styles.label, isRTL && { textAlign: "right" }]}>{t("email")}</Text>
              <View style={[styles.inputRow, { flexDirection: dir }]}>
                <MaterialCommunityIcons name="email-outline" size={rs(20)} color="#818CF8" />
                <TextInput
                  placeholder="name@example.com"
                  placeholderTextColor="#94A3B8"
                  value={email}
                  onChangeText={setEmail}
                  keyboardType="email-address"
                  autoCapitalize="none"
                  style={[styles.input, isRTL && { marginRight: wp(2), marginLeft: 0, textAlign: "right" }]}
                />
              </View>
            </View>

            {/* Phone */}
            <View style={styles.fieldGroup}>
              <Text style={[styles.label, isRTL && { textAlign: "right" }]}>{t("phone")}</Text>
              <PhoneInput value={phone} onChangeText={setPhone} isRTL={isRTL} />
            </View>

            {/* Password */}
            <View style={styles.fieldGroup}>
              <Text style={[styles.label, isRTL && { textAlign: "right" }]}>{t("password")}</Text>
              <View style={[styles.inputRow, { flexDirection: dir }]}>
                <MaterialCommunityIcons name="lock-outline" size={rs(20)} color="#818CF8" />
                <TextInput
                  placeholder="Min. 8 characters"
                  placeholderTextColor="#94A3B8"
                  value={password}
                  onChangeText={setPassword}
                  secureTextEntry={!showPassword}
                  style={[styles.input, isRTL && { marginRight: wp(2), marginLeft: 0, textAlign: "right" }]}
                />
                <TouchableOpacity onPress={() => setShowPassword(!showPassword)}>
                  <MaterialCommunityIcons name={showPassword ? "eye" : "eye-off"} size={rs(20)} color="#818CF8" />
                </TouchableOpacity>
              </View>
            </View>

            {/* Confirm Password */}
            <View style={styles.fieldGroup}>
              <Text style={[styles.label, isRTL && { textAlign: "right" }]}>{t("confirm_password")}</Text>
              <View style={[styles.inputRow, { flexDirection: dir }]}>
                <MaterialCommunityIcons name="lock-check-outline" size={rs(20)} color="#818CF8" />
                <TextInput
                  placeholder="Repeat password"
                  placeholderTextColor="#94A3B8"
                  value={confirmPassword}
                  onChangeText={setConfirmPassword}
                  secureTextEntry={!showConfirmPassword}
                  style={[styles.input, isRTL && { marginRight: wp(2), marginLeft: 0, textAlign: "right" }]}
                />
                <TouchableOpacity onPress={() => setShowConfirmPassword(!showConfirmPassword)}>
                  <MaterialCommunityIcons name={showConfirmPassword ? "eye" : "eye-off"} size={rs(20)} color="#818CF8" />
                </TouchableOpacity>
              </View>
            </View>

            {/* Terms */}
            <Text style={[styles.terms, isRTL && { textAlign: "right" }]}>
              {t("by_creating_account")}{" "}
              <Text style={styles.termsLink}>{t("terms_of_service")}</Text>
              {" "}{t("and_text")}{" "}
              <Text style={styles.termsLink}>{t("privacy_policy")}</Text>.
            </Text>

            {/* Create Account Button */}
            <LinearGradient
              colors={[GRAD_START, GRAD_END]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              style={styles.submitBtn}
            >
              <TouchableOpacity
                onPress={handleRegister}
                disabled={loading}
                style={styles.submitBtnInner}
                activeOpacity={0.9}
              >
                <Text style={styles.submitText}>{t("create_host_account")}</Text>
                <MaterialCommunityIcons name="chevron-right" size={rs(20)} color="#ffffff" />
              </TouchableOpacity>
            </LinearGradient>

            {/* Login link */}
            <View style={[styles.loginRow, { flexDirection: dir }]}>
              <Text style={styles.loginLabel}>{t("already_have_account")} </Text>
              <TouchableOpacity onPress={() => router.back()}>
                <Text style={styles.loginLink}>{t("login")}</Text>
              </TouchableOpacity>
            </View>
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
  backBtn: {
    position: "absolute",
    top: Platform.OS === "ios" ? hp(7) : hp(5.5),
    left: wp(5),
    zIndex: 200,
    padding: 4,
  },
  scroll: {
    flexGrow: 1,
    alignItems: "center",
    paddingTop: hp(12),
    paddingBottom: hp(5),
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
  header: {
    marginBottom: hp(2),
  },
  title: {
    fontSize: rs(26),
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
  infoBanner: {
    alignItems: "flex-start",
    backgroundColor: "#EEF2FF",
    borderWidth: 1,
    borderColor: "#C7D2FE",
    borderRadius: 12,
    padding: wp(3.5),
    marginBottom: hp(2),
    gap: wp(2),
  },
  infoText: {
    flex: 1,
    fontSize: rs(12),
    color: INDIGO,
    marginLeft: wp(2),
    lineHeight: rs(12) * 1.6,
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
    marginBottom: hp(1.8),
  },
  label: {
    fontSize: rs(13),
    fontWeight: "600",
    color: "#374151",
    marginBottom: hp(0.7),
  },
  inputRow: {
    alignItems: "center",
    backgroundColor: "#ffffff",
    borderWidth: 1.5,
    borderColor: "#E5E7EB",
    borderRadius: 14,
    paddingHorizontal: wp(4),
    paddingVertical: hp(1.5),
    gap: wp(2.5),
  },
  input: {
    flex: 1,
    fontSize: rs(14),
    color: "#1F2937",
    marginLeft: wp(2),
    padding: 0,
  },
  terms: {
    fontSize: rs(11),
    color: "#9CA3AF",
    textAlign: "center",
    lineHeight: rs(11) * 1.7,
    marginBottom: hp(2.5),
    marginTop: hp(0.5),
  },
  termsLink: {
    color: INDIGO,
    fontWeight: "600",
  },
  submitBtn: {
    borderRadius: 50,
    marginBottom: hp(2.5),
    overflow: "hidden",
    shadowColor: GRAD_END,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.35,
    shadowRadius: 14,
    elevation: 8,
  },
  submitBtnInner: {
    paddingVertical: hp(1.9),
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "center",
    gap: wp(2),
  },
  submitText: {
    color: "#ffffff",
    fontSize: rs(16),
    fontWeight: "700",
    letterSpacing: 0.5,
  },
  loginRow: {
    justifyContent: "center",
    alignItems: "center",
  },
  loginLabel: {
    fontSize: rs(13.5),
    color: "#6B7280",
  },
  loginLink: {
    fontSize: rs(13.5),
    color: INDIGO,
    fontWeight: "700",
  },
});

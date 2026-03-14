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
import { supabase } from "@/src/services/supabase";
import * as Linking from "expo-linking";
import { useLanguage } from "@/src/features/auth/LanguageContext";
import LoadingOverlay from "@/src/components/LoadingOverlay";
import { tabletContainer, rs, hp, wp } from "@/src/utils/responsive";

// ── Theme (same as login) ────────────────────────────────────────────────────
const INDIGO     = "#4F46E5";
const SKY        = "#0EA5E9";
const GRAD_START = "#0EA5E9";
const GRAD_END   = "#4F46E5";

export default function ForgotPasswordScreen() {
  const router = useRouter();
  const { t, isRTL } = useLanguage();
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [sent, setSent] = useState(false);

  const handleSend = async () => {
    if (!email.trim()) { setError(t("fill_all_fields")); return; }
    if (!email.includes("@")) { setError(t("invalid_email")); return; }
    setError("");
    setLoading(true);
    try {
      const redirectTo = Linking.createURL("/activate");
      const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo });
      if (error) {
        if ((error as any)?.status === 429 || error.message?.toLowerCase().includes("too many")) {
          setError(t("rate_limit_exceeded"));
        } else {
          setError(error.message || t("unexpected_error"));
        }
      } else {
        setSent(true);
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
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : "height"} style={{ flex: 1 }}>
        <ScrollView
          contentContainerStyle={styles.scroll}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View style={[styles.card, tabletContainer]}>

            {/* Back button */}
            <TouchableOpacity
              onPress={() => router.back()}
              style={[styles.backRow, { flexDirection: dir }]}
              activeOpacity={0.7}
            >
              <MaterialCommunityIcons
                name={isRTL ? "chevron-right" : "chevron-left"}
                size={rs(20)}
                color={INDIGO}
              />
              <Text style={styles.backText}>{t("back_to_login")}</Text>
            </TouchableOpacity>

            {!sent ? (
              <>
                {/* Screen label */}
                <Text style={[styles.screenLabel, isRTL && { textAlign: "right" }]}>
                  {t("forgot_password")}
                </Text>

                {/* Heading */}
                <View style={[styles.header, isRTL && { alignItems: "flex-end" }]}>
                  <Text style={[styles.title, isRTL && { textAlign: "right" }]}>
                    {t("forgot_password_title")}
                  </Text>
                  <Text style={[styles.subtitle, isRTL && { textAlign: "right" }]}>
                    {t("forgot_password_subtitle")}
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

                {/* Email field */}
                <View style={styles.fieldGroup}>
                  <Text style={[styles.label, isRTL && { textAlign: "right" }]}>{t("email")}</Text>
                  <View style={[styles.inputRow, { flexDirection: dir }]}>
                    <MaterialCommunityIcons name="email-outline" size={rs(19)} color="#818CF8" />
                    <TextInput
                      placeholder="example@mail.com"
                      placeholderTextColor="#94A3B8"
                      value={email}
                      onChangeText={setEmail}
                      keyboardType="email-address"
                      autoCapitalize="none"
                      style={[
                        styles.input,
                        isRTL && { marginRight: wp(2), marginLeft: 0, textAlign: "right" },
                      ]}
                    />
                  </View>
                </View>

                {/* Send button */}
                <LinearGradient
                  colors={[GRAD_START, GRAD_END]}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 0 }}
                  style={styles.actionBtn}
                >
                  <TouchableOpacity
                    onPress={handleSend}
                    disabled={loading}
                    style={styles.actionBtnInner}
                    activeOpacity={0.85}
                  >
                    <Text style={styles.actionBtnText}>{t("send_reset_link")}</Text>
                  </TouchableOpacity>
                </LinearGradient>
              </>
            ) : (
              /* ── Success state ── */
              <View style={[styles.successContainer, isRTL && { alignItems: "flex-end" }]}>
                <View style={styles.iconCircle}>
                  <MaterialCommunityIcons name="email-check-outline" size={rs(48)} color={INDIGO} />
                </View>

                <Text style={[styles.title, isRTL && { textAlign: "right" }]}>
                  {t("reset_link_sent")}
                </Text>
                <Text style={[styles.subtitle, { textAlign: "center" }, isRTL && { textAlign: "right" }]}>
                  {t("reset_link_sent_desc")}
                </Text>
                <Text style={[styles.emailHighlight, isRTL && { textAlign: "right" }]}>{email}</Text>
                <Text style={[styles.noteText, isRTL && { textAlign: "right" }]}>
                  {t("reset_email_note")}
                </Text>

                <LinearGradient
                  colors={[GRAD_START, GRAD_END]}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 0 }}
                  style={[styles.actionBtn, { marginTop: hp(3) }]}
                >
                  <TouchableOpacity
                    onPress={() => router.replace("/(auth)/role-selection" as any)}
                    style={styles.actionBtnInner}
                    activeOpacity={0.85}
                  >
                    <Text style={styles.actionBtnText}>{t("back_to_login")}</Text>
                  </TouchableOpacity>
                </LinearGradient>

                <TouchableOpacity onPress={() => setSent(false)} style={{ marginTop: hp(1.5) }}>
                  <Text style={styles.resendText}>{t("resend_link")}</Text>
                </TouchableOpacity>
              </View>
            )}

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
  backRow: {
    alignItems: "center",
    marginBottom: hp(2.5),
    gap: wp(1),
  },
  backText: {
    fontSize: rs(13),
    color: INDIGO,
    fontWeight: "600",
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
  successContainer: {
    alignItems: "center",
    paddingVertical: hp(2),
  },
  iconCircle: {
    backgroundColor: "#EEF2FF",
    borderRadius: 999,
    padding: wp(6),
    marginBottom: hp(3),
  },
  emailHighlight: {
    fontSize: rs(14),
    fontWeight: "700",
    color: INDIGO,
    marginTop: hp(0.8),
    marginBottom: hp(2),
  },
  noteText: {
    fontSize: rs(12),
    color: "#9CA3AF",
    textAlign: "center",
    lineHeight: rs(12) * 1.6,
    paddingHorizontal: wp(2),
  },
  resendText: {
    fontSize: rs(13),
    color: SKY,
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

import { useEffect, useState, useCallback } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Alert,
  ActivityIndicator,
  Image,
  Dimensions,
  KeyboardAvoidingView,
  Platform,
  Modal,
  TouchableWithoutFeedback,
} from "react-native";
import * as ImagePicker from "expo-image-picker";
import * as ImageManipulator from "expo-image-manipulator";
import { LinearGradient } from "expo-linear-gradient";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { supabase } from "@/src/services/supabase";
import { useAuth } from "@/src/features/auth/AuthContext";
import { useLanguage } from "@/src/features/auth/LanguageContext";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import LanguageSwitcher from "@/src/components/LanguageSwitcher";

// ── Responsive ────────────────────────────────────────────────────────────────
const { width: W } = Dimensions.get("window");
const wp = (p: number) => (W * p) / 100;
const hp = (p: number) => (Dimensions.get("window").height * p) / 100;
const rs = (n: number) => Math.round(n * Math.min(W / 375, 1.4));

// ── Theme ─────────────────────────────────────────────────────────────────────
const INDIGO     = "#4F46E5";
const GRAD_START = "#38BDF8";
const GRAD_END   = "#6366F1";
const BG         = "#F5F6FA";

// ── Types ─────────────────────────────────────────────────────────────────────
type Profile = {
  id: string;
  full_name: string;
  email: string;
  phone: string | null;
  avatar_url: string | null;
  role: string;
};

// ── Helpers ───────────────────────────────────────────────────────────────────
function getInitials(name: string) {
  return name.split(" ").map(p => p[0]?.toUpperCase()).slice(0, 2).join("");
}

// ─────────────────────────────────────────────────────────────────────────────
type SupportModal = "support" | "report" | null;

export default function HostSettingsScreen() {
  const router  = useRouter();
  const { user } = useAuth();
  const { t }   = useLanguage();
  const insets  = useSafeAreaInsets();

  const [profile,         setProfile]         = useState<Profile | null>(null);
  const [loading,         setLoading]         = useState(true);
  const [saving,          setSaving]          = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [loggingOut,      setLoggingOut]      = useState(false);
  const [name,            setName]            = useState("");
  const [phone,           setPhone]           = useState("");
  const [avatarUrl,       setAvatarUrl]       = useState<string | null>(null);

  // ── Support modal state ─────────────────────────────────────────────────────
  const [activeModal,  setActiveModal]  = useState<SupportModal>(null);
  const [modalLoading, setModalLoading] = useState(false);
  const [suppSubject,  setSuppSubject]  = useState("");
  const [suppMessage,  setSuppMessage]  = useState("");
  const [reportDesc,   setReportDesc]   = useState("");
  const [reportImg,    setReportImg]    = useState<string | null>(null);

  // ── Fetch ──────────────────────────────────────────────────────────────────
  const fetchProfile = useCallback(async () => {
    if (!user) { setLoading(false); return; }
    try {
      const { data } = await supabase
        .from("profiles")
        .select("*")
        .eq("id", user.id)
        .single();
      if (data) {
        setProfile(data as Profile);
        setName(data.full_name || "");
        setPhone(data.phone || "");
        setAvatarUrl(data.avatar_url || null);
      }
    } catch {}
    finally { setLoading(false); }
  }, [user]);

  useEffect(() => { fetchProfile(); }, [fetchProfile]);

  // ── Save profile ───────────────────────────────────────────────────────────
  const saveProfile = async () => {
    if (!user || !name.trim()) {
      Alert.alert("Error", "Name cannot be empty.");
      return;
    }
    setSaving(true);
    try {
      const { error } = await supabase
        .from("profiles")
        .update({ full_name: name.trim(), phone: phone.trim() || null })
        .eq("id", user.id);
      if (error) throw error;
      Alert.alert("Saved ✓", "Your profile has been updated.");
    } catch (err: any) {
      Alert.alert("Error", err.message || "Could not save profile.");
    } finally {
      setSaving(false);
    }
  };

  // ── Avatar upload ──────────────────────────────────────────────────────────
  const pickAvatar = async () => {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== "granted") {
      Alert.alert("Permission Needed", "Please allow access to your photo library in Settings.");
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"] as any,
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.9,
    });

    if (result.canceled || !result.assets[0]) return;

    setUploadingAvatar(true);
    try {
      // Compress & resize to 400×400
      // eslint-disable-next-line deprecation/deprecation
      const compressed = await ImageManipulator.manipulateAsync(
        result.assets[0].uri,
        [{ resize: { width: 400, height: 400 } }],
        { compress: 0.8, format: ImageManipulator.SaveFormat.JPEG }
      );

      // Fetch as blob for upload
      const response  = await fetch(compressed.uri);
      const blob      = await response.blob();
      const filePath  = `${user!.id}/avatar.jpg`;

      const { data: uploadData, error: uploadError } = await supabase.storage
        .from("avatars")
        .upload(filePath, blob, { contentType: "image/jpeg", upsert: true });

      if (uploadError) throw uploadError;

      const { data: { publicUrl } } = supabase.storage
        .from("avatars")
        .getPublicUrl(uploadData.path);

      // Save URL to profile
      await supabase
        .from("profiles")
        .update({ avatar_url: publicUrl })
        .eq("id", user!.id);

      setAvatarUrl(publicUrl);
    } catch (err: any) {
      Alert.alert("Upload Error", err.message || "Could not upload avatar.");
    } finally {
      setUploadingAvatar(false);
    }
  };

  // ── Change password ────────────────────────────────────────────────────────
  const handleChangePassword = () => {
    const email = profile?.email || user?.email;
    if (!email) return;
    Alert.alert(
      "Reset Password",
      `A password reset link will be sent to:\n${email}`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Send Email",
          onPress: async () => {
            const { error } = await supabase.auth.resetPasswordForEmail(email);
            if (error) Alert.alert("Error", error.message);
            else Alert.alert("Email Sent", "Check your inbox for the reset link.");
          },
        },
      ]
    );
  };

  // ── Delete account ─────────────────────────────────────────────────────────
  const handleDeleteAccount = () => {
    Alert.alert(
      "Delete Account",
      "This cannot be undone. Your profile and all your listings will be permanently removed.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete Forever",
          style: "destructive",
          onPress: async () => {
            try {
              await supabase.from("profiles").delete().eq("id", user!.id);
              await supabase.auth.signOut();
            } catch (err: any) {
              Alert.alert("Error", err.message || "Could not delete account.");
            }
          },
        },
      ]
    );
  };

  // ── Support modal helpers ──────────────────────────────────────────────────
  const openSupportModal = (key: "support" | "report") => setActiveModal(key);

  const closeModal = () => {
    setActiveModal(null);
    setModalLoading(false);
  };

  // ── Send support ──────────────────────────────────────────────────────────
  const sendSupport = async () => {
    if (!suppSubject.trim() || !suppMessage.trim()) {
      Alert.alert(t("fill_all_fields") || "Fill all fields", t("fill_all_fields") || "Please fill in all fields.");
      return;
    }
    setModalLoading(true);
    try {
      const { error } = await supabase.from("support_tickets").insert({
        user_id:   user?.id,
        user_name: name || profile?.full_name || "Host",
        user_role: "host",
        type:      "contact",
        subject:   suppSubject.trim(),
        message:   suppMessage.trim(),
      });
      if (error) throw error;
      closeModal();
      setSuppSubject(""); setSuppMessage("");
      Alert.alert("✓ " + (t("message_sent_toast") || "Message sent!"), t("message_sent_toast") || "We'll get back to you shortly.");
    } catch (err: any) {
      Alert.alert("Error", err.message || "Could not send message.");
    } finally { setModalLoading(false); }
  };

  // ── Submit report ─────────────────────────────────────────────────────────
  const sendReport = async () => {
    if (!reportDesc.trim()) {
      Alert.alert("Error", t("describe_problem_required") || "Please describe the problem.");
      return;
    }
    setModalLoading(true);
    try {
      let screenshotUrl: string | null = null;
      if (reportImg) {
        const response = await fetch(reportImg);
        const blob = await response.blob();
        const filePath = `${user!.id}/${Date.now()}.jpg`;
        const { data: uploadData, error: uploadError } = await supabase.storage
          .from("support-screenshots")
          .upload(filePath, blob, { contentType: "image/jpeg", upsert: false });
        if (!uploadError && uploadData) {
          screenshotUrl = supabase.storage.from("support-screenshots").getPublicUrl(uploadData.path).data.publicUrl;
        }
      }
      const { error } = await supabase.from("support_tickets").insert({
        user_id:        user?.id,
        user_name:      name || profile?.full_name || "Host",
        user_role:      "host",
        type:           "report",
        subject:        "Problem Report",
        message:        reportDesc.trim(),
        screenshot_url: screenshotUrl,
      });
      if (error) throw error;
      closeModal();
      setReportDesc(""); setReportImg(null);
      Alert.alert("✓ " + (t("report_submitted_toast") || "Report submitted"), t("report_submitted_toast") || "Thank you!");
    } catch (err: any) {
      Alert.alert("Error", err.message || "Could not submit report.");
    } finally { setModalLoading(false); }
  };

  // ── Pick screenshot ───────────────────────────────────────────────────────
  const pickScreenshot = async () => {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== "granted") return;
    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"] as any,
      allowsEditing: false,
      quality: 0.85,
    });
    if (!res.canceled && res.assets[0]) setReportImg(res.assets[0].uri);
  };

  // ── Logout ─────────────────────────────────────────────────────────────────
  const handleLogout = () => {
    Alert.alert(
      t("log_out"),
      t("log_out_confirm"),
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Log Out",
          style: "destructive",
          onPress: async () => {
            setLoggingOut(true);
            try {
              await supabase.auth.signOut();
              router.replace("/(auth)/login" as any);
            } catch {
              setLoggingOut(false);
            }
          },
        },
      ]
    );
  };

  // ── Derived ────────────────────────────────────────────────────────────────
  const displayName = name || profile?.full_name || "Host";
  const initials    = getInitials(displayName);

  if (loading) {
    return (
      <View style={[S.screen, { alignItems: "center", justifyContent: "center" }]}>
        <ActivityIndicator size="large" color={INDIGO} />
      </View>
    );
  }

  // ── Render ─────────────────────────────────────────────────────────────────
  return (
    <KeyboardAvoidingView
      style={S.screen}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <ScrollView
        contentContainerStyle={S.scroll}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {/* ── Gradient header ── */}
        <LinearGradient
          colors={[GRAD_START, GRAD_END]}
          start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}
          style={[S.header, { paddingTop: insets.top + 16 }]}
        >
          {/* Back */}
          <TouchableOpacity style={S.backBtn} onPress={() => router.back()} activeOpacity={0.8}>
            <MaterialCommunityIcons name="chevron-left" size={rs(22)} color="#fff" />
          </TouchableOpacity>

          <Text style={S.headerTitle}>{t("settings_title")}</Text>

          {/* Avatar */}
          <TouchableOpacity
            style={S.avatarWrap}
            onPress={pickAvatar}
            activeOpacity={0.85}
            disabled={uploadingAvatar}
          >
            {uploadingAvatar ? (
              <View style={[S.avatarCircle, S.avatarCenter]}>
                <ActivityIndicator size="large" color="#fff" />
              </View>
            ) : avatarUrl ? (
              <Image
                source={{ uri: avatarUrl }}
                style={S.avatarCircle}
                resizeMode="cover"
              />
            ) : (
              <LinearGradient
                colors={["rgba(255,255,255,0.35)", "rgba(255,255,255,0.1)"]}
                style={[S.avatarCircle, S.avatarCenter]}
              >
                <Text style={S.avatarTxt}>{initials}</Text>
              </LinearGradient>
            )}
            {/* Edit badge */}
            <View style={S.avatarEditBadge}>
              <MaterialCommunityIcons name="camera" size={rs(12)} color="#fff" />
            </View>
          </TouchableOpacity>

          <Text style={S.headerName}>{displayName}</Text>
          <Text style={S.headerEmail}>{profile?.email || user?.email || ""}</Text>
        </LinearGradient>

        {/* ── Body ── */}
        <View style={S.body}>

          {/* ── Edit Profile ── */}
          <Text style={S.sectionTitle}>{t("settings_profile_title")}</Text>
          <View style={S.card}>
            {/* Name */}
            <View style={S.fieldRow}>
              <View style={S.fieldIcon}>
                <MaterialCommunityIcons name="account-outline" size={rs(16)} color={INDIGO} />
              </View>
              <View style={S.fieldBody}>
                <Text style={S.fieldLabel}>{t("settings_full_name")}</Text>
                <TextInput
                  style={S.fieldInput}
                  value={name}
                  onChangeText={setName}
                  placeholder={t("settings_full_name_ph")}
                  placeholderTextColor="#C4C4D4"
                  returnKeyType="next"
                />
              </View>
            </View>

            <View style={S.divider} />

            {/* Phone */}
            <View style={S.fieldRow}>
              <View style={S.fieldIcon}>
                <MaterialCommunityIcons name="phone-outline" size={rs(16)} color={INDIGO} />
              </View>
              <View style={S.fieldBody}>
                <Text style={S.fieldLabel}>{t("settings_phone_label")}</Text>
                <TextInput
                  style={S.fieldInput}
                  value={phone}
                  onChangeText={setPhone}
                  placeholder={t("enter_phone")}
                  placeholderTextColor="#C4C4D4"
                  keyboardType="phone-pad"
                  returnKeyType="done"
                />
              </View>
            </View>

            {/* Save */}
            <TouchableOpacity
              style={S.saveBtn}
              onPress={saveProfile}
              disabled={saving}
              activeOpacity={0.85}
            >
              <LinearGradient
                colors={[GRAD_START, GRAD_END]}
                start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }}
                style={S.saveBtnInner}
              >
                {saving
                  ? <ActivityIndicator size="small" color="#fff" />
                  : <>
                      <MaterialCommunityIcons name="content-save-outline" size={rs(16)} color="#fff" />
                      <Text style={S.saveBtnTxt}>{t("settings_save_btn")}</Text>
                    </>
                }
              </LinearGradient>
            </TouchableOpacity>
          </View>

          {/* ── Language ── */}
          <Text style={S.sectionTitle}>{t("settings_lang_title")}</Text>
          <View style={S.langCard}>
            <LanguageSwitcher />
          </View>

          {/* ── Account ── */}
          <Text style={S.sectionTitle}>{t("settings_account_title")}</Text>
          <View style={S.card}>
            <TouchableOpacity style={S.actionRow} onPress={handleChangePassword} activeOpacity={0.7}>
              <View style={[S.actionIcon, { backgroundColor: "#EEF2FF" }]}>
                <MaterialCommunityIcons name="lock-reset" size={rs(16)} color={INDIGO} />
              </View>
              <Text style={S.actionLabel}>{t("settings_change_password")}</Text>
              <MaterialCommunityIcons name="chevron-right" size={rs(18)} color="#D1D5DB" />
            </TouchableOpacity>

            <View style={S.divider} />

            <TouchableOpacity style={S.actionRow} onPress={handleDeleteAccount} activeOpacity={0.7}>
              <View style={[S.actionIcon, { backgroundColor: "#FEF2F2" }]}>
                <MaterialCommunityIcons name="account-remove-outline" size={rs(16)} color="#DC2626" />
              </View>
              <Text style={[S.actionLabel, { color: "#DC2626" }]}>{t("settings_delete_account")}</Text>
              <MaterialCommunityIcons name="chevron-right" size={rs(18)} color="#D1D5DB" />
            </TouchableOpacity>
          </View>

          {/* ── Support & Help ── */}
          <Text style={S.sectionTitle}>{t("settings_support_title") || "Support & Help"}</Text>
          <View style={S.card}>
            <TouchableOpacity style={S.actionRow} onPress={() => openSupportModal("support")} activeOpacity={0.7}>
              <View style={[S.actionIcon, { backgroundColor: "#EEF2FF" }]}>
                <MaterialCommunityIcons name="headset" size={rs(16)} color={INDIGO} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={S.actionLabel}>{t("settings_contact_support") || "Contact Support"}</Text>
                <Text style={S.actionSub}>{t("settings_contact_support_sub") || "Send us a message"}</Text>
              </View>
              <MaterialCommunityIcons name="chevron-right" size={rs(18)} color="#D1D5DB" />
            </TouchableOpacity>

            <View style={S.divider} />

            <TouchableOpacity style={S.actionRow} onPress={() => openSupportModal("report")} activeOpacity={0.7}>
              <View style={[S.actionIcon, { backgroundColor: "#FEF9EC" }]}>
                <MaterialCommunityIcons name="flag-outline" size={rs(16)} color="#F59E0B" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={S.actionLabel}>{t("settings_report") || "Report a Problem"}</Text>
                <Text style={S.actionSub}>{t("settings_report_sub") || "Help us identify bugs"}</Text>
              </View>
              <MaterialCommunityIcons name="chevron-right" size={rs(18)} color="#D1D5DB" />
            </TouchableOpacity>
          </View>

          {/* ── Logout ── */}
          <TouchableOpacity
            style={S.logoutBtn}
            onPress={handleLogout}
            disabled={loggingOut}
            activeOpacity={0.85}
          >
            {loggingOut
              ? <ActivityIndicator size="small" color="#DC2626" />
              : <>
                  <MaterialCommunityIcons name="logout" size={rs(18)} color="#DC2626" />
                  <Text style={S.logoutTxt}>{t("log_out")}</Text>
                </>
            }
          </TouchableOpacity>

          <View style={{ height: hp(4) }} />
        </View>
      </ScrollView>

      {/* ── Contact Support Modal ── */}
      <Modal visible={activeModal === "support"} transparent animationType="fade" onRequestClose={closeModal}>
        <TouchableWithoutFeedback onPress={closeModal}>
          <View style={S.modalOverlay}>
            <TouchableWithoutFeedback>
              <View style={S.modalBox}>
                <Text style={S.modalTitle}>{t("settings_contact_support") || "Contact Support"}</Text>

                <Text style={S.inputLabel}>{t("support_subject_label") || "Subject"}</Text>
                <TextInput
                  style={S.modalInput}
                  value={suppSubject}
                  onChangeText={setSuppSubject}
                  placeholder={t("support_subject_ph") || "What's your question about?"}
                  placeholderTextColor="#C4C4D4"
                  returnKeyType="next"
                />

                <Text style={S.inputLabel}>{t("support_message_label") || "Message"}</Text>
                <TextInput
                  style={[S.modalInput, S.textarea]}
                  value={suppMessage}
                  onChangeText={setSuppMessage}
                  placeholder={t("support_message_ph") || "Describe your issue in detail…"}
                  placeholderTextColor="#C4C4D4"
                  multiline
                  textAlignVertical="top"
                />

                <TouchableOpacity style={S.modalBtn} onPress={sendSupport} disabled={modalLoading} activeOpacity={0.85}>
                  <LinearGradient colors={[GRAD_START, GRAD_END]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={S.modalBtnInner}>
                    {modalLoading
                      ? <ActivityIndicator size="small" color="#fff" />
                      : <Text style={S.modalBtnTxt}>{t("send_message_btn") || "Send Message"}</Text>}
                  </LinearGradient>
                </TouchableOpacity>
              </View>
            </TouchableWithoutFeedback>
          </View>
        </TouchableWithoutFeedback>
      </Modal>

      {/* ── Report a Problem Modal ── */}
      <Modal visible={activeModal === "report"} transparent animationType="fade" onRequestClose={closeModal}>
        <TouchableWithoutFeedback onPress={closeModal}>
          <View style={S.modalOverlay}>
            <TouchableWithoutFeedback>
              <View style={S.modalBox}>
                <Text style={S.modalTitle}>{t("settings_report") || "Report a Problem"}</Text>

                <Text style={S.inputLabel}>{t("report_desc_label") || "Describe the problem"}</Text>
                <TextInput
                  style={[S.modalInput, S.textarea]}
                  value={reportDesc}
                  onChangeText={setReportDesc}
                  placeholder={t("report_desc_ph") || "What went wrong?"}
                  placeholderTextColor="#C4C4D4"
                  multiline
                  textAlignVertical="top"
                />

                <TouchableOpacity style={S.screenshotBtn} onPress={pickScreenshot} activeOpacity={0.8}>
                  {reportImg
                    ? <Image source={{ uri: reportImg }} style={S.screenshotPreview} />
                    : <MaterialCommunityIcons name="image-plus" size={rs(20)} color="#6366F1" />}
                  <Text style={[S.screenshotTxt, reportImg && { color: "#059669" }]}>
                    {reportImg ? (t("report_screenshot_attached") || "Screenshot attached ✓") : (t("report_screenshot_attach") || "Attach screenshot (optional)")}
                  </Text>
                  {reportImg && (
                    <TouchableOpacity onPress={() => setReportImg(null)}>
                      <MaterialCommunityIcons name="close-circle" size={rs(18)} color="#9CA3AF" />
                    </TouchableOpacity>
                  )}
                </TouchableOpacity>

                <TouchableOpacity style={S.modalBtn} onPress={sendReport} disabled={modalLoading} activeOpacity={0.85}>
                  <LinearGradient colors={[GRAD_START, GRAD_END]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={S.modalBtnInner}>
                    {modalLoading
                      ? <ActivityIndicator size="small" color="#fff" />
                      : <Text style={S.modalBtnTxt}>{t("submit_report_btn") || "Submit Report"}</Text>}
                  </LinearGradient>
                </TouchableOpacity>
              </View>
            </TouchableWithoutFeedback>
          </View>
        </TouchableWithoutFeedback>
      </Modal>
    </KeyboardAvoidingView>
  );
}

// ── Styles ────────────────────────────────────────────────────────────────────
const S = StyleSheet.create({
  screen: { flex: 1, backgroundColor: BG },
  scroll: { flexGrow: 1 },

  // ── Gradient header
  header: {
    paddingHorizontal: wp(5),
    paddingBottom: hp(3.5),
    alignItems: "center",
  },
  backBtn: {
    alignSelf: "flex-start",
    width: rs(36),
    height: rs(36),
    borderRadius: rs(11),
    backgroundColor: "rgba(255,255,255,0.2)",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: hp(1.5),
  },
  headerTitle: {
    fontSize: rs(13),
    fontWeight: "700",
    color: "rgba(255,255,255,0.8)",
    letterSpacing: 1.5,
    textTransform: "uppercase",
    marginBottom: hp(2),
  },

  // avatar
  avatarWrap:      { position: "relative", marginBottom: hp(1.5) },
  avatarCircle:    { width: rs(90), height: rs(90), borderRadius: rs(45), borderWidth: 3, borderColor: "rgba(255,255,255,0.5)", overflow: "hidden" },
  avatarCenter:    { alignItems: "center", justifyContent: "center" },
  avatarTxt:       { fontSize: rs(32), fontWeight: "800", color: "#fff" },
  avatarEditBadge: {
    position: "absolute", bottom: 0, right: 0,
    width: rs(26), height: rs(26), borderRadius: rs(13),
    backgroundColor: INDIGO,
    alignItems: "center", justifyContent: "center",
    borderWidth: 2, borderColor: "#fff",
  },

  headerName:  { fontSize: rs(20), fontWeight: "800", color: "#fff" },
  headerEmail: { fontSize: rs(12), color: "rgba(255,255,255,0.75)", marginTop: 3 },

  // ── Body
  body: { paddingHorizontal: wp(4.5), paddingTop: hp(2.5), maxWidth: 900, alignSelf: "center", width: "100%" },

  sectionTitle: {
    fontSize: rs(11),
    fontWeight: "800",
    color: "#9CA3AF",
    letterSpacing: 1.5,
    textTransform: "uppercase",
    marginBottom: hp(1.2),
    marginLeft: wp(0.5),
  },

  // ── Card
  card: {
    backgroundColor: "#fff",
    borderRadius: 20,
    overflow: "hidden",
    marginBottom: hp(2.5),
    shadowColor: INDIGO,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.06,
    shadowRadius: 12,
    elevation: 3,
  },
  divider: { height: 1, backgroundColor: "#F1F5F9", marginHorizontal: wp(4) },

  // ── Field row
  fieldRow: { flexDirection: "row", alignItems: "center", padding: wp(4), gap: wp(3) },
  fieldIcon: {
    width: rs(36), height: rs(36), borderRadius: rs(10),
    backgroundColor: "#EEF2FF",
    alignItems: "center", justifyContent: "center",
  },
  fieldBody:  { flex: 1 },
  fieldLabel: { fontSize: rs(10), color: "#9CA3AF", fontWeight: "600", textTransform: "uppercase", letterSpacing: 0.5, marginBottom: 4 },
  fieldInput: { fontSize: rs(14), fontWeight: "600", color: "#1F2937", padding: 0 },

  // ── Save button
  saveBtn:      { margin: wp(4), marginTop: wp(2), borderRadius: 14, overflow: "hidden" },
  saveBtnInner: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: wp(2), paddingVertical: hp(1.6) },
  saveBtnTxt:   { color: "#fff", fontSize: rs(14), fontWeight: "700" },

  // ── Language card (no overflow:hidden so dropdown isn't clipped)
  langCard: {
    backgroundColor: "#fff",
    borderRadius: 20,
    padding: wp(4),
    marginBottom: hp(2.5),
    shadowColor: INDIGO,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.06,
    shadowRadius: 12,
    elevation: 3,
    zIndex: 10,
  },

  // ── Action row
  actionRow: { flexDirection: "row", alignItems: "center", padding: wp(4), gap: wp(3) },
  actionIcon: {
    width: rs(36), height: rs(36), borderRadius: rs(10),
    alignItems: "center", justifyContent: "center",
  },
  actionLabel: { flex: 1, fontSize: rs(14), fontWeight: "600", color: "#374151" },

  // ── Logout
  logoutBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: wp(2),
    backgroundColor: "#FEF2F2",
    paddingVertical: hp(1.8),
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: "#FECACA",
    marginBottom: hp(2),
  },
  logoutTxt: { fontSize: rs(15), fontWeight: "700", color: "#DC2626" },

  // ── Action sub-label
  actionSub: { fontSize: rs(11), color: "#9CA3AF", marginTop: 2 },

  // ── Modal
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.45)",
    justifyContent: "center",
    alignItems: "center",
    padding: wp(5),
  },
  modalBox: {
    backgroundColor: "#fff",
    borderRadius: 24,
    padding: wp(6),
    width: "100%",
    maxWidth: 480,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.15,
    shadowRadius: 24,
    elevation: 12,
  },
  modalTitle: { fontSize: rs(17), fontWeight: "800", color: "#1F2937", marginBottom: hp(2) },
  inputLabel: { fontSize: rs(11), fontWeight: "700", color: "#6B7280", textTransform: "uppercase", letterSpacing: 0.5, marginBottom: 6 },
  modalInput: {
    backgroundColor: "#F9FAFB",
    borderWidth: 1.5,
    borderColor: "#E5E7EB",
    borderRadius: 12,
    paddingHorizontal: wp(3.5),
    paddingVertical: hp(1.2),
    fontSize: rs(14),
    color: "#1F2937",
    marginBottom: hp(1.8),
  },
  textarea: { height: hp(12), textAlignVertical: "top", paddingTop: hp(1.2) },
  modalBtn: { borderRadius: 14, overflow: "hidden", marginTop: hp(0.5) },
  modalBtnInner: { alignItems: "center", justifyContent: "center", paddingVertical: hp(1.7) },
  modalBtnTxt: { color: "#fff", fontSize: rs(14), fontWeight: "700" },

  // ── Screenshot picker
  screenshotBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: wp(2.5),
    borderWidth: 1.5,
    borderColor: "#C7D2FE",
    borderRadius: 12,
    borderStyle: "dashed",
    backgroundColor: "#FAFBFF",
    padding: wp(3),
    marginBottom: hp(1.8),
  },
  screenshotPreview: { width: rs(32), height: rs(32), borderRadius: 8 },
  screenshotTxt: { flex: 1, fontSize: rs(13), color: "#6366F1", fontWeight: "600" },
});

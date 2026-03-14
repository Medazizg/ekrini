import { useState, useRef, useEffect, useCallback } from "react";
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  Image,
  Alert,
  ActivityIndicator,
  Modal,
  Animated,
  Dimensions,
  Platform,
  KeyboardAvoidingView,
  TouchableWithoutFeedback,
} from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import * as ImagePicker from "expo-image-picker";
import * as ImageManipulator from "expo-image-manipulator";
import { useRouter } from "expo-router";
import { supabase } from "@/src/services/supabase";
import { useAuth } from "@/src/features/auth/AuthContext";
import { useLanguage } from "@/src/features/auth/LanguageContext";
import { Language } from "@/src/config/i18n";
import { rs, wp, hp, tabletContainer } from "@/src/utils/responsive";

// ── Theme ─────────────────────────────────────────────────────────────────────
const INDIGO     = "#4F46E5";
const GRAD_START = "#38BDF8";
const GRAD_END   = "#6366F1";
const BG         = "#F5F6FA";
const RED        = "#EF4444";
const { width: W } = Dimensions.get("window");

// ── Languages ─────────────────────────────────────────────────────────────────
const LANGS: { code: Language; label: string; flag: string }[] = [
  { code: "en", label: "English",  flag: "🇬🇧" },
  { code: "fr", label: "Français", flag: "🇫🇷" },
  { code: "ar", label: "العربية",  flag: "🇹🇳" },
];

type ModalKey = "support" | "report" | "password" | "delete";

// ── Sub-components ────────────────────────────────────────────────────────────
function SectionHeader({
  icon, iconBg, iconColor, title, sub,
}: {
  icon: string; iconBg: string; iconColor: string; title: string; sub: string;
}) {
  return (
    <View style={S.sectionHead}>
      <View style={[S.sectionIconBox, { backgroundColor: iconBg }]}>
        <MaterialCommunityIcons name={icon as any} size={rs(18)} color={iconColor} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={S.sectionTitle}>{title}</Text>
        <Text style={S.sectionSub}>{sub}</Text>
      </View>
    </View>
  );
}

function FieldLabel({ label }: { label: string }) {
  return <Text style={S.fieldLabel}>{label}</Text>;
}

function Divider() {
  return <View style={S.div} />;
}

// ─────────────────────────────────────────────────────────────────────────────
export default function SettingsScreen() {
  const router     = useRouter();
  const { user, signOut } = useAuth();
  const { t, language, setLanguage, isRTL } = useLanguage();

  // ── Profile state ──────────────────────────────────────────────────────────
  const [name,         setName]         = useState("");
  const [email,        setEmail]        = useState("");
  const [avatar,       setAvatar]       = useState<string | null>(null);
  const [savingProfile, setSavingProfile] = useState(false);

  // ── Modal state ────────────────────────────────────────────────────────────
  const [activeModal,  setActiveModal]  = useState<ModalKey | null>(null);
  const [modalLoading, setModalLoading] = useState(false);

  // ── Support form ──────────────────────────────────────────────────────────
  const [suppSubject, setSuppSubject] = useState("");
  const [suppMessage, setSuppMessage] = useState("");

  // ── Report form ───────────────────────────────────────────────────────────
  const [reportDesc,  setReportDesc]  = useState("");
  const [reportImg,   setReportImg]   = useState<string | null>(null);

  // ── Password form ─────────────────────────────────────────────────────────
  const [newPass,     setNewPass]     = useState("");
  const [confirmPass, setConfirmPass] = useState("");
  const [showNewPass, setShowNewPass] = useState(false);
  const [showConPass, setShowConPass] = useState(false);

  // ── Delete confirm ────────────────────────────────────────────────────────
  const [deleteInput, setDeleteInput] = useState("");

  // ── Animations ────────────────────────────────────────────────────────────
  const slideAnim = useRef(new Animated.Value(28)).current;
  const toastAnim = useRef(new Animated.Value(0)).current;
  const [toast,   setToast]   = useState("");

  // ── Init ──────────────────────────────────────────────────────────────────
  useEffect(() => {
    if (user) {
      setName(user.user_metadata?.full_name  || "");
      setEmail(user.email || "");
      setAvatar(user.user_metadata?.avatar_url || null);
    }
    Animated.timing(slideAnim, { toValue: 0, duration: 400, useNativeDriver: true }).start();
  }, [user, slideAnim]);

  // ── Toast ─────────────────────────────────────────────────────────────────
  const showToast = useCallback((msg: string) => {
    setToast(msg);
    Animated.sequence([
      Animated.timing(toastAnim, { toValue: 1, duration: 260, useNativeDriver: true }),
      Animated.delay(2400),
      Animated.timing(toastAnim, { toValue: 0, duration: 260, useNativeDriver: true }),
    ]).start();
  }, [toastAnim]);

  // ── Modal helpers ─────────────────────────────────────────────────────────
  const openModal = (key: ModalKey) => setActiveModal(key);

  const closeModal = () => {
    setActiveModal(null);
    setModalLoading(false);
  };

  // ── Avatar picker ─────────────────────────────────────────────────────────
  const pickAvatar = async () => {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== "granted") {
      Alert.alert(t("permission_needed_title") || "Permission needed", t("allow_photos_access") || "Allow access to photos.");
      return;
    }
    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"] as any,
      allowsEditing: true,
      aspect: [1, 1],
      quality: 1,
    });
    if (res.canceled || !res.assets.length) return;
    const compressed = await ImageManipulator.manipulateAsync(
      res.assets[0].uri,
      [{ resize: { width: 300 } }],
      { compress: 0.85, format: ImageManipulator.SaveFormat.WEBP }
    );
    setAvatar(compressed.uri);
  };

  // ── Save profile ──────────────────────────────────────────────────────────
  const saveProfile = async () => {
    if (!name.trim()) { Alert.alert(t("unexpected_error"), t("name_required_err")); return; }
    setSavingProfile(true);
    try {
      const { error } = await supabase.auth.updateUser({
        data: { full_name: name.trim() },
      });
      if (error) throw error;
      showToast("✓  " + t("profile_saved_toast"));
    } catch (err: any) {
      Alert.alert(t("unexpected_error"), err.message || t("failed_to_save"));
    } finally { setSavingProfile(false); }
  };

  // ── Send support (creates a direct conversation with admin) ──────────────
  const sendSupport = async () => {
    if (!suppSubject.trim() || !suppMessage.trim()) {
      Alert.alert(t("fill_all_fields"), t("fill_all_fields"));
      return;
    }
    setModalLoading(true);
    try {
      const { error } = await supabase.from("support_tickets").insert({
        user_id:   user?.id,
        user_name: name || user?.user_metadata?.full_name || "Client",
        user_role: "client",
        type:      "contact",
        subject:   suppSubject.trim(),
        message:   suppMessage.trim(),
      });
      if (error) throw error;
      closeModal();
      setSuppSubject(""); setSuppMessage("");
      Alert.alert("✓ " + (t("message_sent_toast") || "Message sent!"), t("message_sent_toast") || "We'll get back to you shortly.");
    } catch (err: any) {
      Alert.alert("Error", err.message || "An unexpected error occurred.");
    } finally { setModalLoading(false); }
  };

  // ── Submit report ─────────────────────────────────────────────────────────
  const sendReport = async () => {
    if (!reportDesc.trim()) { Alert.alert(t("unexpected_error"), t("describe_problem_required")); return; }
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
        user_name:      user?.user_metadata?.full_name || name || "Client",
        user_role:      "client",
        type:           "report",
        subject:        "Problem Report",
        message:        reportDesc.trim(),
        screenshot_url: screenshotUrl,
      });
      if (error) throw error;
      closeModal();
      setReportDesc(""); setReportImg(null);
      setTimeout(() => showToast("✓  " + t("report_submitted_toast")), 320);
    } catch (err: any) {
      Alert.alert(t("unexpected_error"), err.message || t("unexpected_error"));
    } finally { setModalLoading(false); }
  };

  // ── Change password ───────────────────────────────────────────────────────
  const changePassword = async () => {
    if (newPass.length < 8) { Alert.alert(t("unexpected_error"), t("password_min_8_err")); return; }
    if (newPass !== confirmPass) { Alert.alert(t("unexpected_error"), t("passwords_no_match")); return; }
    setModalLoading(true);
    try {
      const { error } = await supabase.auth.updateUser({ password: newPass });
      if (error) throw error;
      closeModal();
      setNewPass(""); setConfirmPass("");
      setTimeout(() => showToast("✓  " + t("password_changed_toast")), 320);
    } catch (err: any) {
      Alert.alert(t("unexpected_error"), err.message || t("password_update_failed"));
    } finally { setModalLoading(false); }
  };

  // ── Delete account ────────────────────────────────────────────────────────
  const deleteAccount = async () => {
    if (deleteInput !== "DELETE") { Alert.alert(t("unexpected_error"), t("type_delete_exactly")); return; }
    setModalLoading(true);
    try {
      await supabase.auth.signOut();
      closeModal();
      router.replace("/(auth)/role-selection" as any);
    } catch (err: any) {
      Alert.alert(t("unexpected_error"), err.message || t("unexpected_error"));
    } finally { setModalLoading(false); }
  };

  // ── Helpers ───────────────────────────────────────────────────────────────
  const initials = (n: string) => {
    const p = n.trim().split(/\s+/);
    return p.length >= 2 ? (p[0][0] + p[1][0]).toUpperCase() : n.slice(0, 2).toUpperCase() || "U";
  };

  // ── Render ────────────────────────────────────────────────────────────────
  return (
    <View style={S.screen}>

      {/* ── Toast ── */}
      <Animated.View
        pointerEvents="none"
        style={[S.toast, {
          opacity: toastAnim,
          transform: [{ translateY: toastAnim.interpolate({ inputRange: [0, 1], outputRange: [-20, 0] }) }],
        }]}
      >
        <MaterialCommunityIcons name="check-circle" size={rs(16)} color="#fff" />
        <Text style={S.toastTxt}>{toast}</Text>
      </Animated.View>

      <ScrollView
        contentContainerStyle={S.scroll}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        <Animated.View style={[S.inner, tabletContainer, { transform: [{ translateY: slideAnim }] }]}>

          {/* ── Back row ── */}
          <TouchableOpacity style={S.backRow} onPress={() => router.back()} activeOpacity={0.7}>
            <View style={S.backIcon}>
              <MaterialCommunityIcons name="arrow-left" size={rs(16)} color={INDIGO} />
            </View>
            <Text style={S.backTxt}>{t("back_home") || "Home"}</Text>
          </TouchableOpacity>

          {/* ── Page header ── */}
          <View style={S.pageHead}>
            <View style={{ flex: 1 }}>
              <Text style={S.pageTitle}>{t("settings_title")}</Text>
              <Text style={S.pageSub}>{t("settings_sub")}</Text>
            </View>
            <View style={S.headerGearWrap}>
              <LinearGradient
                colors={[GRAD_START, GRAD_END]}
                start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}
                style={S.headerGear}
              >
                <MaterialCommunityIcons name="cog-outline" size={rs(26)} color="#fff" />
              </LinearGradient>
            </View>
          </View>

          {/* ══════════════════════════════════════════════════════════════════
              CARD 1 — Profile Settings
          ══════════════════════════════════════════════════════════════════ */}
          <View style={S.card}>
            <SectionHeader
              icon="account-circle-outline" iconBg="#EEF2FF" iconColor={INDIGO}
              title={t("settings_profile_title")} sub={t("settings_profile_sub")}
            />
            <Divider />

            {/* Avatar row */}
            <View style={S.avatarRow}>
              <TouchableOpacity onPress={pickAvatar} activeOpacity={0.85} style={S.avatarWrap}>
                {avatar
                  ? <Image source={{ uri: avatar }} style={S.avatarImg} />
                  : (
                    <LinearGradient
                      colors={[GRAD_START, GRAD_END]}
                      start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}
                      style={S.avatarPlaceholder}
                    >
                      <Text style={S.avatarInitials}>{initials(name)}</Text>
                    </LinearGradient>
                  )
                }
                <View style={S.avatarBadge}>
                  <MaterialCommunityIcons name="camera" size={rs(12)} color="#fff" />
                </View>
              </TouchableOpacity>
              <View style={{ flex: 1, gap: 3 }}>
                <Text style={S.avatarName} numberOfLines={1}>{name || "Your Name"}</Text>
                <Text style={S.avatarEmail} numberOfLines={1}>{email}</Text>
                <TouchableOpacity onPress={pickAvatar} activeOpacity={0.8}>
                  <Text style={S.avatarChange}>{t("settings_change_photo")}</Text>
                </TouchableOpacity>
              </View>
            </View>

            {/* Full Name */}
            <FieldLabel label={t("settings_full_name")} />
            <View style={S.inputWrap}>
              <MaterialCommunityIcons name="account-outline" size={rs(18)} color="#818CF8" style={S.inputIcon} />
              <TextInput
                value={name}
                onChangeText={setName}
                placeholder={t("settings_full_name_ph")}
                placeholderTextColor="#C4C4D4"
                style={S.input}
                maxLength={60}
              />
            </View>

            {/* Email — read-only */}
            <FieldLabel label={t("settings_email_label")} />
            <View style={[S.inputWrap, S.inputDisabled]}>
              <MaterialCommunityIcons name="email-outline" size={rs(18)} color="#C4C4D4" style={S.inputIcon} />
              <Text style={S.inputDisabledTxt} numberOfLines={1}>{email}</Text>
              <MaterialCommunityIcons name="lock-outline" size={rs(14)} color="#D1D5DB" />
            </View>

            {/* Save */}
            <TouchableOpacity onPress={saveProfile} disabled={savingProfile} activeOpacity={0.85} style={{ marginTop: hp(2.5) }}>
              <LinearGradient
                colors={[GRAD_START, GRAD_END]}
                start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }}
                style={S.gradBtn}
              >
                {savingProfile
                  ? <ActivityIndicator color="#fff" size="small" />
                  : (
                    <>
                      <MaterialCommunityIcons name="content-save-check-outline" size={rs(18)} color="#fff" />
                      <Text style={S.gradBtnTxt}>{t("settings_save_btn")}</Text>
                    </>
                  )
                }
              </LinearGradient>
            </TouchableOpacity>
          </View>

          {/* ══════════════════════════════════════════════════════════════════
              CARD 2 — Language Settings
          ══════════════════════════════════════════════════════════════════ */}
          <View style={S.card}>
            <SectionHeader
              icon="translate" iconBg="#FFF7ED" iconColor="#F59E0B"
              title={t("settings_lang_title")} sub={t("settings_lang_sub")}
            />
            <Divider />

            <View style={S.langGrid}>
              {LANGS.map(lang => {
                const active = language === lang.code;
                return (
                  <TouchableOpacity
                    key={lang.code}
                    onPress={() => setLanguage(lang.code)}
                    activeOpacity={0.82}
                    style={[S.langCard, active && S.langCardActive]}
                  >
                    {active && (
                      <LinearGradient
                        colors={[GRAD_START, GRAD_END]}
                        start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}
                        style={StyleSheet.absoluteFillObject}
                      />
                    )}
                    <Text style={S.langFlag}>{lang.flag}</Text>
                    <Text style={[S.langLabel, active && S.langLabelActive]}>{lang.label}</Text>
                    {active && (
                      <View style={S.langCheck}>
                        <MaterialCommunityIcons name="check" size={rs(11)} color="#6366F1" />
                      </View>
                    )}
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>

          {/* ══════════════════════════════════════════════════════════════════
              CARD 3 — Support & Help
          ══════════════════════════════════════════════════════════════════ */}
          <View style={S.card}>
            <SectionHeader
              icon="lifebuoy" iconBg="#EFF6FF" iconColor="#38BDF8"
              title={t("settings_support_title")} sub={t("settings_support_sub")}
            />
            <Divider />

            <TouchableOpacity style={S.actionRow} onPress={() => openModal("support")} activeOpacity={0.8}>
              <View style={[S.actionIcon, { backgroundColor: "#EEF2FF" }]}>
                <MaterialCommunityIcons name="email-fast-outline" size={rs(19)} color="#6366F1" />
              </View>
              <View style={S.actionBody}>
                <Text style={S.actionTitle}>{t("settings_contact_support")}</Text>
                <Text style={S.actionSub}>{t("settings_contact_support_sub")}</Text>
              </View>
              <MaterialCommunityIcons name="chevron-right" size={rs(20)} color="#D1D5DB" />
            </TouchableOpacity>

            <View style={S.rowSep} />

            <TouchableOpacity style={S.actionRow} onPress={() => openModal("report")} activeOpacity={0.8}>
              <View style={[S.actionIcon, { backgroundColor: "#FEF3C7" }]}>
                <MaterialCommunityIcons name="flag-triangle" size={rs(19)} color="#D97706" />
              </View>
              <View style={S.actionBody}>
                <Text style={S.actionTitle}>{t("settings_report")}</Text>
                <Text style={S.actionSub}>{t("settings_report_sub")}</Text>
              </View>
              <MaterialCommunityIcons name="chevron-right" size={rs(20)} color="#D1D5DB" />
            </TouchableOpacity>
          </View>

          {/* ══════════════════════════════════════════════════════════════════
              CARD 4 — Account Management
          ══════════════════════════════════════════════════════════════════ */}
          <View style={S.card}>
            <SectionHeader
              icon="shield-account-outline" iconBg="#F0FDF4" iconColor="#059669"
              title={t("settings_account_title")} sub={t("settings_account_sub")}
            />
            <Divider />

            <TouchableOpacity style={S.actionRow} onPress={() => openModal("password")} activeOpacity={0.8}>
              <View style={[S.actionIcon, { backgroundColor: "#F0FDF4" }]}>
                <MaterialCommunityIcons name="lock-reset" size={rs(19)} color="#059669" />
              </View>
              <View style={S.actionBody}>
                <Text style={S.actionTitle}>{t("settings_change_password")}</Text>
                <Text style={S.actionSub}>{t("settings_change_password_sub")}</Text>
              </View>
              <MaterialCommunityIcons name="chevron-right" size={rs(20)} color="#D1D5DB" />
            </TouchableOpacity>

            <View style={{ height: hp(2) }} />

            {/* Log Out */}
            <TouchableOpacity
              style={S.logoutRow}
              activeOpacity={0.8}
              onPress={() =>
                Alert.alert(
                  t("log_out"),
                  t("log_out_confirm"),
                  [
                    { text: t("cancel") || "Cancel", style: "cancel" },
                    { text: t("log_out"), style: "destructive", onPress: () => signOut() },
                  ]
                )
              }
            >
              <MaterialCommunityIcons name="logout" size={rs(17)} color={RED} />
              <Text style={S.deleteTxt}>{t("log_out")}</Text>
            </TouchableOpacity>

            <View style={{ height: hp(1) }} />

            {/* Delete Account */}
            <TouchableOpacity style={S.deleteRow} onPress={() => openModal("delete")} activeOpacity={0.8}>
              <MaterialCommunityIcons name="trash-can-outline" size={rs(17)} color={RED} />
              <Text style={S.deleteTxt}>{t("settings_delete_account")}</Text>
            </TouchableOpacity>
          </View>

          {/* App version badge */}
          <View style={S.versionRow}>
            <MaterialCommunityIcons name="shield-check-outline" size={rs(12)} color="#C4C4D4" />
            <Text style={S.versionTxt}>Ekrini · Version 1.0.0</Text>
          </View>

          <View style={{ height: hp(4) }} />
        </Animated.View>
      </ScrollView>

      {/* ════════════════════════════════════════════════════════════════════
          MODALS
      ════════════════════════════════════════════════════════════════════ */}
      <Modal
        visible={activeModal !== null}
        transparent
        animationType="fade"
        onRequestClose={closeModal}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === "ios" ? "padding" : "height"}
          style={{ flex: 1 }}
        >
          {/* Backdrop */}
          <TouchableWithoutFeedback onPress={closeModal}>
            <View style={S.backdrop} />
          </TouchableWithoutFeedback>

          {/* Centered modal card */}
          <View style={S.modalOuter} pointerEvents="box-none">
            <View style={S.modalCard}>
              <ScrollView
                showsVerticalScrollIndicator={false}
                keyboardShouldPersistTaps="handled"
                bounces={false}
              >

                {/* ── Contact Support ── */}
                {activeModal === "support" && (
                  <>
                    <ModalHeader
                      icon="email-fast-outline" iconBg="#EEF2FF" iconColor="#6366F1"
                      title={t("settings_contact_support")} onClose={closeModal}
                    />
                    <View style={S.modalBody}>
                      <FieldLabel label={t("support_subject_label")} />
                      <View style={S.inputWrap}>
                        <TextInput
                          value={suppSubject} onChangeText={setSuppSubject}
                          placeholder={t("support_subject_ph")}
                          placeholderTextColor="#C4C4D4"
                          style={S.input}
                        />
                      </View>
                      <FieldLabel label={t("support_message_label")} />
                      <TextInput
                        value={suppMessage} onChangeText={setSuppMessage}
                        placeholder={t("support_message_ph")}
                        placeholderTextColor="#C4C4D4"
                        multiline textAlignVertical="top"
                        style={S.textarea}
                      />
                      <TouchableOpacity onPress={sendSupport} disabled={modalLoading} activeOpacity={0.85} style={{ marginTop: hp(2.5) }}>
                        <LinearGradient colors={[GRAD_START, GRAD_END]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={S.gradBtn}>
                          {modalLoading
                            ? <ActivityIndicator color="#fff" size="small" />
                            : <><MaterialCommunityIcons name="send-outline" size={rs(17)} color="#fff" /><Text style={S.gradBtnTxt}>{t("send_message_btn")}</Text></>
                          }
                        </LinearGradient>
                      </TouchableOpacity>
                    </View>
                  </>
                )}

                {/* ── Report a Problem ── */}
                {activeModal === "report" && (
                  <>
                    <ModalHeader
                      icon="flag-triangle" iconBg="#FEF3C7" iconColor="#D97706"
                      title={t("settings_report")} onClose={closeModal}
                    />
                    <View style={S.modalBody}>
                      <FieldLabel label={t("report_desc_label")} />
                      <TextInput
                        value={reportDesc} onChangeText={setReportDesc}
                        placeholder={t("report_desc_ph")}
                        placeholderTextColor="#C4C4D4"
                        multiline textAlignVertical="top"
                        style={S.textarea}
                      />
                      {/* Screenshot upload */}
                      <TouchableOpacity
                        style={[S.uploadBtn, reportImg && S.uploadBtnAttached]}
                        onPress={async () => {
                          const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
                          if (status !== "granted") return;
                          const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"] as any });
                          if (!r.canceled && r.assets.length) setReportImg(r.assets[0].uri);
                        }}
                        activeOpacity={0.8}
                      >
                        {reportImg
                          ? <Image source={{ uri: reportImg }} style={S.uploadPreview} />
                          : <MaterialCommunityIcons name="image-plus" size={rs(20)} color="#6366F1" />
                        }
                        <Text style={[S.uploadTxt, reportImg && S.uploadTxtAttached]}>
                          {reportImg ? t("report_screenshot_attached") : t("report_screenshot_attach")}
                        </Text>
                        {reportImg && (
                          <TouchableOpacity onPress={() => setReportImg(null)} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                            <MaterialCommunityIcons name="close-circle" size={rs(17)} color="#9CA3AF" />
                          </TouchableOpacity>
                        )}
                      </TouchableOpacity>
                      <TouchableOpacity onPress={sendReport} disabled={modalLoading} activeOpacity={0.85} style={{ marginTop: hp(2) }}>
                        <LinearGradient colors={["#F59E0B", "#D97706"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={S.gradBtn}>
                          {modalLoading
                            ? <ActivityIndicator color="#fff" size="small" />
                            : <><MaterialCommunityIcons name="flag-checkered" size={rs(17)} color="#fff" /><Text style={S.gradBtnTxt}>{t("submit_report_btn")}</Text></>
                          }
                        </LinearGradient>
                      </TouchableOpacity>
                    </View>
                  </>
                )}

                {/* ── Change Password ── */}
                {activeModal === "password" && (
                  <>
                    <ModalHeader
                      icon="lock-reset" iconBg="#F0FDF4" iconColor="#059669"
                      title={t("settings_change_password")} onClose={closeModal}
                    />
                    <View style={S.modalBody}>
                      <FieldLabel label={t("new_password")} />
                      <View style={S.inputWrap}>
                        <MaterialCommunityIcons name="lock-outline" size={rs(18)} color="#818CF8" style={S.inputIcon} />
                        <TextInput
                          value={newPass} onChangeText={setNewPass}
                          placeholder={t("new_password_ph")}
                          placeholderTextColor="#C4C4D4"
                          secureTextEntry={!showNewPass}
                          style={S.input}
                        />
                        <TouchableOpacity onPress={() => setShowNewPass(v => !v)} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                          <MaterialCommunityIcons name={showNewPass ? "eye" : "eye-off"} size={rs(18)} color="#9CA3AF" />
                        </TouchableOpacity>
                      </View>
                      <FieldLabel label={t("confirm_new_password")} />
                      <View style={S.inputWrap}>
                        <MaterialCommunityIcons name="lock-check-outline" size={rs(18)} color="#818CF8" style={S.inputIcon} />
                        <TextInput
                          value={confirmPass} onChangeText={setConfirmPass}
                          placeholder={t("confirm_password_ph")}
                          placeholderTextColor="#C4C4D4"
                          secureTextEntry={!showConPass}
                          style={S.input}
                        />
                        <TouchableOpacity onPress={() => setShowConPass(v => !v)} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                          <MaterialCommunityIcons name={showConPass ? "eye" : "eye-off"} size={rs(18)} color="#9CA3AF" />
                        </TouchableOpacity>
                      </View>
                      <TouchableOpacity onPress={changePassword} disabled={modalLoading} activeOpacity={0.85} style={{ marginTop: hp(2.5) }}>
                        <LinearGradient colors={["#10B981", "#059669"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={S.gradBtn}>
                          {modalLoading
                            ? <ActivityIndicator color="#fff" size="small" />
                            : <><MaterialCommunityIcons name="check-bold" size={rs(17)} color="#fff" /><Text style={S.gradBtnTxt}>{t("update_password_btn")}</Text></>
                          }
                        </LinearGradient>
                      </TouchableOpacity>
                    </View>
                  </>
                )}

                {/* ── Delete Account ── */}
                {activeModal === "delete" && (
                  <>
                    <ModalHeader
                      icon="trash-can-outline" iconBg="#FEE2E2" iconColor={RED}
                      title={t("settings_delete_account")} onClose={closeModal}
                    />
                    <View style={S.modalBody}>
                      {/* Warning box */}
                      <View style={S.warnBox}>
                        <MaterialCommunityIcons name="alert-rhombus-outline" size={rs(20)} color={RED} />
                        <Text style={S.warnTxt}>{t("delete_warning_text")}</Text>
                      </View>
                      <FieldLabel label={t("delete_type_confirm")} />
                      <View style={[S.inputWrap, deleteInput.length > 0 && { borderColor: RED }]}>
                        <MaterialCommunityIcons name="keyboard-outline" size={rs(18)} color="#C4C4D4" style={S.inputIcon} />
                        <TextInput
                          value={deleteInput} onChangeText={setDeleteInput}
                          placeholder="DELETE"
                          placeholderTextColor="#C4C4D4"
                          autoCapitalize="characters"
                          style={S.input}
                        />
                      </View>
                      <TouchableOpacity
                        onPress={deleteAccount}
                        disabled={modalLoading || deleteInput !== "DELETE"}
                        activeOpacity={0.85}
                        style={[S.deleteConfirmBtn, { opacity: deleteInput === "DELETE" ? 1 : 0.35 }]}
                      >
                        {modalLoading
                          ? <ActivityIndicator color="#fff" size="small" />
                          : <><MaterialCommunityIcons name="trash-can" size={rs(17)} color="#fff" /><Text style={S.deleteConfirmTxt}>{t("delete_my_account_btn")}</Text></>
                        }
                      </TouchableOpacity>
                    </View>
                  </>
                )}

              </ScrollView>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>

    </View>
  );
}

// ── Modal header sub-component ────────────────────────────────────────────────
function ModalHeader({
  icon, iconBg, iconColor, title, onClose,
}: {
  icon: string; iconBg: string; iconColor: string; title: string; onClose: () => void;
}) {
  return (
    <>
      <View style={S.modalHead}>
        <View style={[S.modalIconBox, { backgroundColor: iconBg }]}>
          <MaterialCommunityIcons name={icon as any} size={rs(20)} color={iconColor} />
        </View>
        <Text style={S.modalTitle}>{title}</Text>
        <TouchableOpacity onPress={onClose} style={S.modalCloseBtn} activeOpacity={0.7}>
          <MaterialCommunityIcons name="close" size={rs(18)} color="#9CA3AF" />
        </TouchableOpacity>
      </View>
      <View style={S.modalDivider} />
    </>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
const S = StyleSheet.create({

  // ── Screen ──────────────────────────────────────────────────────────────────
  screen: {
    flex: 1,
    backgroundColor: BG,
  },
  scroll: {
    paddingHorizontal: wp(5),
    paddingTop: Platform.OS === "ios" ? hp(7) : hp(5.5),
  },
  inner: {
    width: "100%",
  },

  // ── Toast ────────────────────────────────────────────────────────────────────
  toast: {
    position: "absolute",
    top: Platform.OS === "ios" ? hp(7.5) : hp(5),
    alignSelf: "center",
    zIndex: 999,
    backgroundColor: "#1E293B",
    borderRadius: 100,
    paddingHorizontal: wp(5),
    paddingVertical: hp(1.2),
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.22,
    shadowRadius: 12,
    elevation: 12,
  },
  toastTxt: {
    color: "#fff",
    fontSize: rs(13),
    fontWeight: "600",
    letterSpacing: 0.1,
  },

  // ── Navigation ──────────────────────────────────────────────────────────────
  backRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: wp(2),
    marginBottom: hp(3),
    alignSelf: "flex-start",
  },
  backIcon: {
    width: rs(32),
    height: rs(32),
    borderRadius: rs(16),
    backgroundColor: "#fff",
    alignItems: "center",
    justifyContent: "center",
    shadowColor: INDIGO,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 6,
    elevation: 3,
  },
  backTxt: {
    fontSize: rs(14),
    fontWeight: "600",
    color: "#374151",
  },

  // ── Page header ──────────────────────────────────────────────────────────────
  pageHead: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: hp(3),
  },
  pageTitle: {
    fontSize: rs(28),
    fontWeight: "800",
    color: "#1E293B",
    letterSpacing: -0.3,
    marginBottom: 4,
  },
  pageSub: {
    fontSize: rs(13),
    color: "#94A3B8",
    lineHeight: rs(13) * 1.5,
  },
  headerGearWrap: {
    marginLeft: wp(3),
  },
  headerGear: {
    width: rs(52),
    height: rs(52),
    borderRadius: rs(16),
    alignItems: "center",
    justifyContent: "center",
    shadowColor: GRAD_END,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 12,
    elevation: 6,
  },

  // ── Card ─────────────────────────────────────────────────────────────────────
  card: {
    backgroundColor: "#fff",
    borderRadius: 24,
    padding: wp(5),
    marginBottom: hp(2.2),
    shadowColor: "#0F172A",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.07,
    shadowRadius: 16,
    elevation: 4,
  },

  // ── Section header ───────────────────────────────────────────────────────────
  sectionHead: {
    flexDirection: "row",
    alignItems: "center",
    gap: wp(3),
    marginBottom: hp(0.5),
  },
  sectionIconBox: {
    width: rs(38),
    height: rs(38),
    borderRadius: rs(12),
    alignItems: "center",
    justifyContent: "center",
  },
  sectionTitle: {
    fontSize: rs(15),
    fontWeight: "700",
    color: "#1E293B",
    marginBottom: 2,
  },
  sectionSub: {
    fontSize: rs(12),
    color: "#94A3B8",
  },

  // ── Divider ──────────────────────────────────────────────────────────────────
  div: {
    height: 1,
    backgroundColor: "#F1F5F9",
    marginVertical: hp(2),
  },

  // ── Avatar ───────────────────────────────────────────────────────────────────
  avatarRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: wp(4),
    marginBottom: hp(2.5),
  },
  avatarWrap: {
    position: "relative",
  },
  avatarImg: {
    width: rs(68),
    height: rs(68),
    borderRadius: rs(34),
    backgroundColor: "#F1F5F9",
  },
  avatarPlaceholder: {
    width: rs(68),
    height: rs(68),
    borderRadius: rs(34),
    alignItems: "center",
    justifyContent: "center",
  },
  avatarInitials: {
    fontSize: rs(22),
    fontWeight: "800",
    color: "#fff",
    letterSpacing: 1,
  },
  avatarBadge: {
    position: "absolute",
    bottom: 0,
    right: 0,
    width: rs(22),
    height: rs(22),
    borderRadius: rs(11),
    backgroundColor: INDIGO,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 2,
    borderColor: "#fff",
  },
  avatarName: {
    fontSize: rs(15),
    fontWeight: "700",
    color: "#1E293B",
  },
  avatarEmail: {
    fontSize: rs(12),
    color: "#94A3B8",
  },
  avatarChange: {
    fontSize: rs(12),
    fontWeight: "600",
    color: INDIGO,
    marginTop: 2,
  },

  // ── Field label ──────────────────────────────────────────────────────────────
  fieldLabel: {
    fontSize: rs(12),
    fontWeight: "600",
    color: "#374151",
    letterSpacing: 0.2,
    marginBottom: hp(0.8),
    marginTop: hp(1.5),
  },

  // ── Input ────────────────────────────────────────────────────────────────────
  inputWrap: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#F8FAFC",
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#E9ECF1",
    paddingHorizontal: wp(3.5),
    paddingVertical: hp(1.4),
    gap: wp(2),
  },
  inputIcon: {
    marginRight: 0,
  },
  input: {
    flex: 1,
    fontSize: rs(14),
    color: "#1E293B",
    fontWeight: "500",
    padding: 0,
  },
  inputDisabled: {
    backgroundColor: "#F1F5F9",
    borderColor: "#E9ECF1",
  },
  inputDisabledTxt: {
    flex: 1,
    fontSize: rs(14),
    color: "#9CA3AF",
    fontWeight: "500",
  },

  // ── Gradient button ──────────────────────────────────────────────────────────
  gradBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    borderRadius: 9999,
    paddingVertical: hp(1.6),
    paddingHorizontal: wp(6),
    shadowColor: GRAD_END,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.28,
    shadowRadius: 10,
    elevation: 5,
  },
  gradBtnTxt: {
    color: "#fff",
    fontSize: rs(14),
    fontWeight: "700",
    letterSpacing: 0.2,
  },

  // ── Language grid ─────────────────────────────────────────────────────────────
  langGrid: {
    flexDirection: "row",
    gap: wp(2.5),
  },
  langCard: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: hp(1.8),
    gap: 6,
    borderRadius: 16,
    backgroundColor: "#F8FAFC",
    borderWidth: 1.5,
    borderColor: "#E9ECF1",
    overflow: "hidden",
    position: "relative",
  },
  langCardActive: {
    borderColor: "transparent",
    shadowColor: GRAD_END,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 10,
    elevation: 6,
  },
  langFlag: {
    fontSize: rs(24),
    lineHeight: rs(28),
  },
  langLabel: {
    fontSize: rs(11),
    fontWeight: "600",
    color: "#64748B",
    textAlign: "center",
  },
  langLabelActive: {
    color: "#fff",
    fontWeight: "700",
  },
  langCheck: {
    width: rs(18),
    height: rs(18),
    borderRadius: rs(9),
    backgroundColor: "#fff",
    alignItems: "center",
    justifyContent: "center",
  },

  // ── Action rows ──────────────────────────────────────────────────────────────
  actionRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: wp(3.5),
    paddingVertical: hp(0.8),
  },
  actionIcon: {
    width: rs(42),
    height: rs(42),
    borderRadius: rs(13),
    alignItems: "center",
    justifyContent: "center",
  },
  actionBody: {
    flex: 1,
  },
  actionTitle: {
    fontSize: rs(14),
    fontWeight: "600",
    color: "#1E293B",
    marginBottom: 2,
  },
  actionSub: {
    fontSize: rs(11.5),
    color: "#94A3B8",
    lineHeight: rs(11.5) * 1.5,
  },
  rowSep: {
    height: 1,
    backgroundColor: "#F1F5F9",
    marginVertical: hp(1.5),
    marginLeft: rs(42) + wp(3.5),
  },

  // ── Logout / Delete rows ─────────────────────────────────────────────────────
  logoutRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: hp(1.4),
    borderRadius: 9999,
    borderWidth: 1.5,
    borderColor: "#FECACA",
    backgroundColor: "#FFF5F5",
  },

  deleteRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: hp(1.4),
    borderRadius: 9999,
    borderWidth: 1.5,
    borderColor: "#FECACA",
    backgroundColor: "#FFF5F5",
  },
  deleteTxt: {
    fontSize: rs(14),
    fontWeight: "700",
    color: RED,
  },

  // ── Version ───────────────────────────────────────────────────────────────────
  versionRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    marginBottom: hp(1),
  },
  versionTxt: {
    fontSize: rs(11),
    color: "#C4C4D4",
    fontWeight: "500",
  },

  // ── Modal ─────────────────────────────────────────────────────────────────────
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(15, 23, 42, 0.5)",
  },
  modalOuter: {
    position: "absolute",
    top: 0, left: 0, right: 0, bottom: 0,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: wp(5),
  },
  modalCard: {
    width: "100%",
    maxWidth: 440,
    backgroundColor: "#fff",
    borderRadius: 24,
    shadowColor: "#0F172A",
    shadowOffset: { width: 0, height: 16 },
    shadowOpacity: 0.2,
    shadowRadius: 32,
    elevation: 24,
    maxHeight: "88%",
  },
  modalHead: {
    flexDirection: "row",
    alignItems: "center",
    gap: wp(3),
    paddingHorizontal: wp(5.5),
    paddingTop: hp(2.5),
    paddingBottom: hp(1),
  },
  modalIconBox: {
    width: rs(40),
    height: rs(40),
    borderRadius: rs(13),
    alignItems: "center",
    justifyContent: "center",
  },
  modalTitle: {
    flex: 1,
    fontSize: rs(16),
    fontWeight: "800",
    color: "#1E293B",
    letterSpacing: -0.2,
  },
  modalCloseBtn: {
    width: rs(30),
    height: rs(30),
    borderRadius: rs(15),
    backgroundColor: "#F1F5F9",
    alignItems: "center",
    justifyContent: "center",
  },
  modalDivider: {
    height: 1,
    backgroundColor: "#F1F5F9",
    marginHorizontal: wp(5.5),
  },
  modalBody: {
    paddingHorizontal: wp(5.5),
    paddingBottom: hp(3),
  },

  // ── Textarea ─────────────────────────────────────────────────────────────────
  textarea: {
    backgroundColor: "#F8FAFC",
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#E9ECF1",
    paddingHorizontal: wp(3.5),
    paddingVertical: hp(1.4),
    fontSize: rs(14),
    color: "#1E293B",
    minHeight: hp(13),
    fontWeight: "400",
  },

  // ── Screenshot upload ────────────────────────────────────────────────────────
  uploadBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: wp(2.5),
    marginTop: hp(1.5),
    paddingVertical: hp(1.4),
    paddingHorizontal: wp(4),
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: "#E0E7FF",
    borderStyle: "dashed",
    backgroundColor: "#FAFBFF",
  },
  uploadBtnAttached: {
    borderStyle: "solid",
    borderColor: "#10B981",
    backgroundColor: "#F0FDF4",
  },
  uploadPreview: {
    width: rs(32),
    height: rs(32),
    borderRadius: 8,
  },
  uploadTxt: {
    flex: 1,
    fontSize: rs(13),
    color: "#6366F1",
    fontWeight: "600",
  },
  uploadTxtAttached: {
    color: "#059669",
  },

  // ── Warning box ───────────────────────────────────────────────────────────────
  warnBox: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: wp(3),
    backgroundColor: "#FEF2F2",
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#FECACA",
    padding: wp(4),
    marginTop: hp(2),
    marginBottom: hp(0.5),
  },
  warnTxt: {
    flex: 1,
    fontSize: rs(13),
    color: "#DC2626",
    lineHeight: rs(13) * 1.6,
  },

  // ── Delete confirm button ─────────────────────────────────────────────────────
  deleteConfirmBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    marginTop: hp(2.5),
    backgroundColor: RED,
    borderRadius: 9999,
    paddingVertical: hp(1.6),
    shadowColor: RED,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 10,
    elevation: 5,
  },
  deleteConfirmTxt: {
    color: "#fff",
    fontSize: rs(14),
    fontWeight: "700",
  },
});

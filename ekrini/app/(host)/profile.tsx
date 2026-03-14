import { useEffect, useState, useCallback } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  Image,
  Dimensions,
} from "react-native";

import { LinearGradient } from "expo-linear-gradient";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { supabase } from "@/src/services/supabase";
import { useAuth } from "@/src/features/auth/AuthContext";
import { useLanguage } from "@/src/features/auth/LanguageContext";
import { useSafeAreaInsets } from "react-native-safe-area-context";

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
  created_at: string;
};

// ── Helpers ───────────────────────────────────────────────────────────────────
function getInitials(name: string) {
  return name.split(" ").map(p => p[0]?.toUpperCase()).slice(0, 2).join("");
}

// ─────────────────────────────────────────────────────────────────────────────
export default function HostProfileScreen() {
  const router = useRouter();
  const { user } = useAuth();
  const { t, language, isRTL } = useLanguage();
  const insets = useSafeAreaInsets();

  const [profile,         setProfile]         = useState<Profile | null>(null);
  const [loading,         setLoading]         = useState(true);
  const [propertiesCount, setPropertiesCount] = useState(0);

  // ── Fetch ──────────────────────────────────────────────────────────────────
  const fetchProfile = useCallback(async () => {
    if (!user) { setLoading(false); return; }
    try {
      const [{ data: pData }, { count }] = await Promise.all([
        supabase.from("profiles").select("*").eq("id", user.id).single(),
        supabase.from("properties").select("id", { count: "exact", head: true }).eq("user_id", user.id),
      ]);
      if (pData) setProfile(pData as Profile);
      setPropertiesCount(count ?? 0);
    } catch {}
    finally { setLoading(false); }
  }, [user]);

  useEffect(() => { fetchProfile(); }, [fetchProfile]);

  // ── Derived ────────────────────────────────────────────────────────────────
  const displayName  = profile?.full_name || user?.user_metadata?.full_name || "Host";
  const displayEmail = profile?.email     || user?.email || "";
  const memberSince  = profile?.created_at
    ? new Date(profile.created_at).toLocaleDateString("en-US", { month: "long", year: "numeric" })
    : "";

  const langLabel = language === "ar" ? "العربية" : language === "fr" ? "Français" : "English";

  // ── Loading ────────────────────────────────────────────────────────────────
  if (loading) {
    return (
      <View style={[S.screen, { alignItems: "center", justifyContent: "center" }]}>
        <ActivityIndicator size="large" color={INDIGO} />
      </View>
    );
  }

  // ── Render ─────────────────────────────────────────────────────────────────
  return (
    <View style={S.screen}>
      <ScrollView contentContainerStyle={S.scroll} showsVerticalScrollIndicator={false}>
        <View style={[S.inner, { paddingTop: insets.top + 16 }]}>

          {/* ── Home button ── */}
          <TouchableOpacity style={S.homeBtn} onPress={() => router.navigate("/(host)/dashboard" as any)} activeOpacity={0.7}>
            <View style={S.homeIcon}><MaterialCommunityIcons name="chevron-left" size={rs(20)} color={INDIGO} /></View>
            <Text style={S.homeBtnTxt}>Home</Text>
          </TouchableOpacity>

          {/* ── Gradient header ── */}
          <LinearGradient
            colors={[GRAD_START, GRAD_END]}
            start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}
            style={S.headerCard}
          >
            {/* Avatar */}
            {profile?.avatar_url ? (
              <Image source={{ uri: profile.avatar_url }} style={S.avatarImg} />
            ) : (
              <LinearGradient
                colors={["rgba(255,255,255,0.35)", "rgba(255,255,255,0.1)"]}
                style={S.avatar}
              >
                <Text style={S.avatarTxt}>{getInitials(displayName)}</Text>
              </LinearGradient>
            )}

            <Text style={S.headerName}>{displayName}</Text>

            {/* Role badge */}
            <View style={S.roleBadge}>
              <MaterialCommunityIcons name="home-city" size={rs(12)} color={INDIGO} />
              <Text style={S.roleTxt}>{t("host_role_label") || "Host"}</Text>
            </View>

            {memberSince ? (
              <Text style={S.memberSince}>
                {t("member_since") || "Member since"} {memberSince}
              </Text>
            ) : null}
          </LinearGradient>

          {/* ── Stats row ── */}
          <View style={S.statsRow}>
            <StatChip
              icon="home-city-outline"
              value={propertiesCount}
              label={t("total_stat") || "Listings"}
              color={INDIGO}
            />
            <StatChip
              icon="star-outline"
              value="4.8"
              label={t("rating_stat") || "Rating"}
              color="#F59E0B"
            />
            <StatChip
              icon="calendar-check-outline"
              value="—"
              label={t("bookings_stat") || "Bookings"}
              color="#10B981"
            />
          </View>

          {/* ── Profile info section ── */}
          <View style={S.section}>
            <Text style={[S.sectionTitle, isRTL && S.textRight]}>
              {t("profile_info") || "Profile Info"}
            </Text>
            <View style={S.sectionCard}>
              <InfoRow
                icon="account-outline"
                label={t("name_label") || "Full Name"}
                value={displayName}
              />
              <View style={S.divider} />
              <InfoRow
                icon="email-outline"
                label={t("email_label") || "Email"}
                value={displayEmail}
              />
              {profile?.phone ? (
                <>
                  <View style={S.divider} />
                  <InfoRow
                    icon="phone-outline"
                    label={t("phone_label") || "Phone"}
                    value={profile.phone}
                  />
                </>
              ) : null}
            </View>
          </View>

          {/* ── Settings section ── */}
          <View style={S.section}>
            <Text style={[S.sectionTitle, isRTL && S.textRight]}>
              {t("settings_label") || "Settings"}
            </Text>
            <View style={S.sectionCard}>
              <SettingsRow
                icon="translate"
                label={t("language_setting") || "Language"}
                value={langLabel}
              />
              <View style={S.divider} />
              <SettingsRow
                icon="bell-outline"
                label={t("notif_setting") || "Notifications"}
              />
              <View style={S.divider} />
              <SettingsRow
                icon="shield-check-outline"
                label={t("privacy_setting") || "Privacy & Security"}
              />
              <View style={S.divider} />
              <SettingsRow
                icon="help-circle-outline"
                label={t("help_setting") || "Help & Support"}
              />
            </View>
          </View>

          <View style={{ height: hp(4) }} />
        </View>
      </ScrollView>
    </View>
  );
}

// ── Stat chip ─────────────────────────────────────────────────────────────────
function StatChip({ icon, value, label, color }: { icon: string; value: any; label: string; color: string }) {
  return (
    <View style={[S.statChip, { borderColor: color + "30" }]}>
      <MaterialCommunityIcons name={icon as any} size={rs(18)} color={color} />
      <Text style={[S.statVal, { color }]}>{value}</Text>
      <Text style={S.statLabel}>{label}</Text>
    </View>
  );
}

// ── Info row ─────────────────────────────────────────────────────────────────
function InfoRow({ icon, label, value }: { icon: string; label: string; value: string }) {
  return (
    <View style={S.infoRow}>
      <View style={S.iconWrap}>
        <MaterialCommunityIcons name={icon as any} size={rs(16)} color={INDIGO} />
      </View>
      <View style={S.infoBody}>
        <Text style={S.infoLabel}>{label}</Text>
        <Text style={S.infoValue} numberOfLines={1}>{value}</Text>
      </View>
    </View>
  );
}

// ── Settings row ─────────────────────────────────────────────────────────────
function SettingsRow({ icon, label, value }: { icon: string; label: string; value?: string }) {
  return (
    <TouchableOpacity style={S.settingsRow} activeOpacity={0.7}>
      <View style={[S.iconWrap, { backgroundColor: "#F3F4F6" }]}>
        <MaterialCommunityIcons name={icon as any} size={rs(16)} color="#6B7280" />
      </View>
      <Text style={S.settingsLabel}>{label}</Text>
      <View style={S.settingsRight}>
        {value ? <Text style={S.settingsValue}>{value}</Text> : null}
        <MaterialCommunityIcons name="chevron-right" size={rs(18)} color="#D1D5DB" />
      </View>
    </TouchableOpacity>
  );
}

// ── Styles ────────────────────────────────────────────────────────────────────
const S = StyleSheet.create({
  screen: { flex: 1, backgroundColor: BG },
  scroll: { flexGrow: 1 },
  inner:  { paddingHorizontal: wp(4.5), paddingTop: hp(5), maxWidth: 900, alignSelf: "center", width: "100%" },

  textRight: { textAlign: "right" as const },

  // ── Header gradient
  headerCard:  { borderRadius: 24, padding: wp(5), marginBottom: hp(2.5), alignItems: "center", overflow: "hidden" },
  avatar:      { width: rs(82), height: rs(82), borderRadius: rs(41), alignItems: "center", justifyContent: "center", borderWidth: 3, borderColor: "rgba(255,255,255,0.5)", marginBottom: hp(1.5) },
  avatarImg:   { width: rs(82), height: rs(82), borderRadius: rs(41), borderWidth: 3, borderColor: "rgba(255,255,255,0.5)", marginBottom: hp(1.5), resizeMode: "cover" as const },
  avatarTxt:   { fontSize: rs(30), fontWeight: "800", color: "#fff" },
  headerName:  { fontSize: rs(22), fontWeight: "800", color: "#fff", marginBottom: hp(0.8) },
  roleBadge:   { flexDirection: "row", alignItems: "center", gap: wp(1.5), backgroundColor: "rgba(255,255,255,0.9)", paddingHorizontal: wp(3), paddingVertical: hp(0.5), borderRadius: 50, marginBottom: hp(0.8) },
  roleTxt:     { fontSize: rs(12), fontWeight: "700", color: INDIGO },
  memberSince: { fontSize: rs(11.5), color: "rgba(255,255,255,0.7)", fontWeight: "500" },

  // ── Stats
  statsRow:  { flexDirection: "row", gap: wp(2.5), marginBottom: hp(2.5) },
  statChip:  { flex: 1, alignItems: "center", backgroundColor: "#fff", borderRadius: 16, paddingVertical: hp(1.5), borderWidth: 1, shadowColor: "#000", shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.05, shadowRadius: 6, elevation: 2 },
  statVal:   { fontSize: rs(16), fontWeight: "800", marginTop: hp(0.3) },
  statLabel: { fontSize: rs(10), color: "#9CA3AF", fontWeight: "600", marginTop: hp(0.2) },

  // ── Sections
  section:      { marginBottom: hp(2.5) },
  sectionTitle: { fontSize: rs(11), fontWeight: "800", color: "#9CA3AF", letterSpacing: 1.5, textTransform: "uppercase", marginBottom: hp(1.2), marginLeft: wp(1) },
  sectionCard:  { backgroundColor: "#fff", borderRadius: 20, overflow: "hidden", shadowColor: INDIGO, shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.06, shadowRadius: 12, elevation: 3 },
  divider:      { height: 1, backgroundColor: "#F1F5F9", marginHorizontal: wp(4) },

  // ── Info row
  infoRow:  { flexDirection: "row", alignItems: "center", padding: wp(4), gap: wp(3) },
  iconWrap: { width: rs(36), height: rs(36), borderRadius: rs(10), backgroundColor: "#EEF2FF", alignItems: "center", justifyContent: "center" },
  infoBody: { flex: 1 },
  infoLabel:{ fontSize: rs(10), color: "#9CA3AF", fontWeight: "600", textTransform: "uppercase", letterSpacing: 0.5, marginBottom: hp(0.2) },
  infoValue:{ fontSize: rs(14), fontWeight: "600", color: "#1F2937" },

  // ── Settings row
  settingsRow:   { flexDirection: "row", alignItems: "center", padding: wp(4), gap: wp(3) },
  settingsLabel: { flex: 1, fontSize: rs(14), fontWeight: "600", color: "#374151" },
  settingsRight: { flexDirection: "row", alignItems: "center", gap: wp(1.5) },
  settingsValue: { fontSize: rs(12.5), color: "#9CA3AF", fontWeight: "500" },

  // ── Logout
  logoutBtn: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: wp(2), backgroundColor: "#FEF2F2", paddingVertical: hp(1.8), borderRadius: 16, borderWidth: 1.5, borderColor: "#FECACA", marginBottom: hp(2) },
  logoutTxt: { fontSize: rs(15), fontWeight: "700", color: "#DC2626" },

  // ── Home button
  homeBtn:    { flexDirection: "row", alignItems: "center", gap: wp(2), marginBottom: hp(2) },
  homeIcon:   { width: rs(32), height: rs(32), borderRadius: rs(10), backgroundColor: "#EEF2FF", alignItems: "center", justifyContent: "center" },
  homeBtnTxt: { fontSize: rs(13), color: INDIGO, fontWeight: "600" },
});

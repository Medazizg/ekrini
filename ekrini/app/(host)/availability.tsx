import { useState, useMemo } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Alert,
  ActivityIndicator,
  Dimensions,
} from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { LinearGradient } from "expo-linear-gradient";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAuth } from "@/src/features/auth/AuthContext";
import { useLanguage } from "@/src/features/auth/LanguageContext";
import { useAvailability, expandRangesToDates, type AvailRange } from "@/src/hooks/useAvailability";
import AvailabilityCalendar from "@/src/components/AvailabilityCalendar";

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

// ── Date format helper ────────────────────────────────────────────────────────
function fmtDate(iso: string) {
  return new Date(iso).toLocaleDateString(undefined, {
    month: "short",
    day:   "numeric",
    year:  "numeric",
  });
}

// ── Component ─────────────────────────────────────────────────────────────────
export default function AvailabilityScreen() {
  const router  = useRouter();
  const insets  = useSafeAreaInsets();
  const { user } = useAuth();
  const { t, isRTL } = useLanguage();

  const { propertyId, propertyTitle } = useLocalSearchParams<{
    propertyId:    string;
    propertyTitle: string;
  }>();

  const { ranges, loading, addRange, removeRange } = useAvailability(propertyId ?? null);

  // Pending range being built by calendar taps
  const [pendingStart, setPendingStart] = useState<string | null>(null);
  const [pendingEnd,   setPendingEnd]   = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Expand existing ranges to a date Set for the calendar
  const availableDates = useMemo(() => expandRangesToDates(ranges), [ranges]);

  // ── Calendar range selection ──────────────────────────────────────────────
  function handleRangeSelected(start: string, end: string) {
    setPendingStart(start);
    setPendingEnd(end);
  }

  // ── Save pending range ────────────────────────────────────────────────────
  async function handleSave() {
    if (!pendingStart || !pendingEnd || !propertyId || !user) return;
    setSaving(true);
    const result = await addRange(propertyId, user.id, pendingStart, pendingEnd);
    setSaving(false);
    if (result) {
      setPendingStart(null);
      setPendingEnd(null);
    } else {
      Alert.alert("Error", "Could not save availability. Please try again.");
    }
  }

  // ── Delete a range ────────────────────────────────────────────────────────
  async function handleDelete(range: AvailRange) {
    Alert.alert(
      "Remove",
      `Remove availability from ${fmtDate(range.start_date)} to ${fmtDate(range.end_date)}?`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Remove",
          style: "destructive",
          onPress: async () => {
            await removeRange(range.id);
          },
        },
      ]
    );
  }

  // ── UI ────────────────────────────────────────────────────────────────────
  return (
    <View style={S.screen}>
      {/* Header */}
      <LinearGradient
        colors={[GRAD_START, GRAD_END]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 0 }}
        style={[S.header, { paddingTop: (insets.top || 0) + hp(1) }]}
      >
        <TouchableOpacity
          style={S.backBtn}
          onPress={() => router.back()}
          activeOpacity={0.7}
        >
          <MaterialCommunityIcons
            name={isRTL ? "arrow-right" : "arrow-left"}
            size={rs(20)}
            color="#fff"
          />
        </TouchableOpacity>

        <View style={S.headerText}>
          <Text style={S.headerTitle} numberOfLines={1}>
            {t("avail_manage")}
          </Text>
          <Text style={S.headerSub} numberOfLines={1}>
            {propertyTitle || ""}
          </Text>
        </View>

        <View style={{ width: rs(36) }} />
      </LinearGradient>

      <ScrollView
        style={S.scroll}
        contentContainerStyle={S.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* Calendar card */}
        <View style={S.card}>
          <Text style={S.sectionTitle}>{t("available_dates")}</Text>
          <Text style={S.sectionSub}>
            Tap a start date then an end date to add an availability period.
          </Text>

          {loading ? (
            <ActivityIndicator color={INDIGO} style={{ marginVertical: hp(3) }} />
          ) : (
            <AvailabilityCalendar
              mode="edit"
              availableDates={availableDates}
              onRangeSelected={handleRangeSelected}
            />
          )}
        </View>

        {/* Pending range — confirm section */}
        {pendingStart && pendingEnd && (
          <View style={S.card}>
            <Text style={S.sectionTitle}>{t("avail_add_range")}</Text>

            <View style={S.rangePreview}>
              <View style={S.dateChip}>
                <MaterialCommunityIcons name="calendar-arrow-right" size={rs(16)} color={INDIGO} />
                <View>
                  <Text style={S.dateChipLabel}>{t("check_in")}</Text>
                  <Text style={S.dateChipValue}>{fmtDate(pendingStart)}</Text>
                </View>
              </View>

              <MaterialCommunityIcons name="arrow-right" size={rs(18)} color="#9CA3AF" />

              <View style={S.dateChip}>
                <MaterialCommunityIcons name="calendar-arrow-left" size={rs(16)} color={GRAD_END} />
                <View>
                  <Text style={S.dateChipLabel}>{t("check_out")}</Text>
                  <Text style={S.dateChipValue}>{fmtDate(pendingEnd)}</Text>
                </View>
              </View>
            </View>

            <View style={S.btnRow}>
              <TouchableOpacity
                style={S.cancelBtn}
                onPress={() => { setPendingStart(null); setPendingEnd(null); }}
                activeOpacity={0.7}
              >
                <Text style={S.cancelBtnTxt}>{t("cancel_btn")}</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={{ flex: 1 }}
                onPress={handleSave}
                disabled={saving}
                activeOpacity={0.85}
              >
                <LinearGradient
                  colors={[GRAD_START, GRAD_END]}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 0 }}
                  style={S.saveBtn}
                >
                  {saving
                    ? <ActivityIndicator size="small" color="#fff" />
                    : <>
                        <MaterialCommunityIcons name="check" size={rs(16)} color="#fff" />
                        <Text style={S.saveBtnTxt}>{t("mark_available")}</Text>
                      </>
                  }
                </LinearGradient>
              </TouchableOpacity>
            </View>
          </View>
        )}

        {/* Existing ranges list */}
        {ranges.length > 0 && (
          <View style={S.card}>
            <Text style={S.sectionTitle}>Saved Periods</Text>
            {ranges.map((r) => (
              <View key={r.id} style={S.rangeRow}>
                <MaterialCommunityIcons name="calendar-range" size={rs(18)} color={INDIGO} />
                <Text style={S.rangeText} numberOfLines={1}>
                  {fmtDate(r.start_date)} — {fmtDate(r.end_date)}
                </Text>
                <TouchableOpacity
                  style={S.deleteBtn}
                  onPress={() => handleDelete(r)}
                  activeOpacity={0.7}
                >
                  <MaterialCommunityIcons name="trash-can-outline" size={rs(18)} color="#EF4444" />
                </TouchableOpacity>
              </View>
            ))}
          </View>
        )}

        {/* Empty state */}
        {!loading && ranges.length === 0 && !pendingStart && (
          <View style={S.emptyCard}>
            <MaterialCommunityIcons name="calendar-blank-outline" size={rs(48)} color="#C4C4D4" />
            <Text style={S.emptyTxt}>No availability set yet</Text>
            <Text style={S.emptySub}>
              Use the calendar above to mark the dates your property is available.
            </Text>
          </View>
        )}

        {/* Done button */}
        <TouchableOpacity
          style={{ marginHorizontal: wp(4), marginBottom: hp(4) }}
          onPress={() => router.back()}
          activeOpacity={0.85}
        >
          <LinearGradient
            colors={[GRAD_START, GRAD_END]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 0 }}
            style={S.doneBtn}
          >
            <Text style={S.doneBtnTxt}>{t("avail_done")}</Text>
          </LinearGradient>
        </TouchableOpacity>
      </ScrollView>
    </View>
  );
}

// ── Styles ────────────────────────────────────────────────────────────────────
const S = StyleSheet.create({
  screen: { flex: 1, backgroundColor: BG },

  header:     { flexDirection: "row", alignItems: "center", paddingHorizontal: wp(4), paddingBottom: hp(2), gap: wp(3) },
  backBtn:    { width: rs(36), height: rs(36), borderRadius: rs(18), backgroundColor: "rgba(255,255,255,0.2)", alignItems: "center", justifyContent: "center" },
  headerText: { flex: 1 },
  headerTitle:{ fontSize: rs(17), fontWeight: "800", color: "#fff" },
  headerSub:  { fontSize: rs(11), color: "rgba(255,255,255,0.85)", marginTop: 2 },

  scroll:        { flex: 1 },
  scrollContent: { paddingHorizontal: wp(4), paddingTop: hp(2), paddingBottom: hp(2) },

  card: {
    backgroundColor: "#fff",
    borderRadius: 20,
    padding: wp(4),
    marginBottom: hp(2),
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.07,
    shadowRadius: 8,
    elevation: 3,
  },
  sectionTitle: { fontSize: rs(15), fontWeight: "800", color: "#1F2937", marginBottom: 4 },
  sectionSub:   { fontSize: rs(12), color: "#6B7280", marginBottom: hp(2) },

  rangePreview: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginVertical: hp(1.5) },
  dateChip:     { flexDirection: "row", alignItems: "center", gap: 8, backgroundColor: "#EEF2FF", borderRadius: 12, padding: 10 },
  dateChipLabel:{ fontSize: rs(10), color: "#9CA3AF", fontWeight: "600" },
  dateChipValue:{ fontSize: rs(13), color: "#1F2937", fontWeight: "700" },

  btnRow:    { flexDirection: "row", gap: wp(3), marginTop: hp(1) },
  cancelBtn: { flex: 0.4, backgroundColor: "#F3F4F6", borderRadius: 14, alignItems: "center", justifyContent: "center", paddingVertical: hp(1.5) },
  cancelBtnTxt: { fontSize: rs(13), fontWeight: "700", color: "#6B7280" },
  saveBtn:   { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, borderRadius: 14, paddingVertical: hp(1.5) },
  saveBtnTxt:{ fontSize: rs(13), fontWeight: "800", color: "#fff" },

  rangeRow:   { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: hp(1.2), borderBottomWidth: 1, borderBottomColor: "#F3F4F6" },
  rangeText:  { flex: 1, fontSize: rs(13), fontWeight: "600", color: "#374151" },
  deleteBtn:  { width: rs(34), height: rs(34), borderRadius: rs(10), backgroundColor: "#FEF2F2", alignItems: "center", justifyContent: "center" },

  emptyCard:  { alignItems: "center", paddingVertical: hp(4), gap: hp(1) },
  emptyTxt:   { fontSize: rs(16), fontWeight: "700", color: "#374151" },
  emptySub:   { fontSize: rs(12), color: "#9CA3AF", textAlign: "center", paddingHorizontal: wp(6) },

  doneBtn:    { borderRadius: 16, paddingVertical: hp(1.8), alignItems: "center", justifyContent: "center" },
  doneBtnTxt: { fontSize: rs(15), fontWeight: "800", color: "#fff" },
});

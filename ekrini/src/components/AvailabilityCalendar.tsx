/**
 * AvailabilityCalendar — shared calendar for host (edit) and client (view/select)
 *
 * mode="edit"  — host taps dates to build a selection range, then calls onRangeSelected
 * mode="view"  — client sees available dates and selects check-in / check-out
 *
 * No external calendar libraries required.
 */
import React, { useState, useMemo } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Dimensions,
} from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { MaterialCommunityIcons } from "@expo/vector-icons";

const { width: W } = Dimensions.get("window");
const CELL = Math.floor((W - 48) / 7); // 7 cols, 24px side padding each

const INDIGO = "#4F46E5";

const DAY_LABELS = ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"];

// ── Date helpers ─────────────────────────────────────────────────────────────
function toISO(d: Date) {
  return d.toISOString().slice(0, 10);
}
function addDays(iso: string, n: number) {
  const d = new Date(iso);
  d.setDate(d.getDate() + n);
  return toISO(d);
}
function diffDays(a: string, b: string) {
  return Math.round(
    (new Date(b).getTime() - new Date(a).getTime()) / 86_400_000
  );
}
function monthLabel(year: number, month: number) {
  return new Date(year, month, 1).toLocaleDateString(undefined, {
    month: "long",
    year:  "numeric",
  });
}

// Build the day-of-month grid for a given year/month (Monday start)
function buildGrid(year: number, month: number): (string | null)[] {
  const first = new Date(year, month, 1);
  // Monday=0 … Sunday=6
  let startOffset = first.getDay() - 1;
  if (startOffset < 0) startOffset = 6;
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const cells: (string | null)[] = [];
  for (let i = 0; i < startOffset; i++) cells.push(null);
  for (let d = 1; d <= daysInMonth; d++) {
    cells.push(toISO(new Date(year, month, d)));
  }
  return cells;
}

// ── Types ─────────────────────────────────────────────────────────────────────
export interface AvailabilityCalendarProps {
  mode: "view" | "edit";
  /** Set of ISO date strings (YYYY-MM-DD) that are available */
  availableDates: Set<string>;
  /** mode=view: currently selected check-in */
  selectedStart?: string | null;
  /** mode=view: currently selected check-out */
  selectedEnd?: string | null;
  /** mode=view: called when a date cell is tapped */
  onSelectDate?: (iso: string) => void;
  /** mode=edit: called when user finishes picking a range (start, end) */
  onRangeSelected?: (start: string, end: string) => void;
}

// ── Component ─────────────────────────────────────────────────────────────────
export default function AvailabilityCalendar({
  mode,
  availableDates,
  selectedStart,
  selectedEnd,
  onSelectDate,
  onRangeSelected,
}: AvailabilityCalendarProps) {
  const today = toISO(new Date());

  // Track the month offset (0 = current month, 1 = next, …)
  const [offset, setOffset] = useState(0);

  // Edit mode: pending range selection
  const [editStart, setEditStart] = useState<string | null>(null);

  // Derived months to show (2 months at a time)
  const months = useMemo(() => {
    const now = new Date();
    return [0, 1].map((i) => {
      const d = new Date(now.getFullYear(), now.getMonth() + offset + i, 1);
      return { year: d.getFullYear(), month: d.getMonth() };
    });
  }, [offset]);

  function handlePress(iso: string) {
    if (iso < today) return; // past dates are not tappable

    if (mode === "view") {
      if (availableDates.size > 0 && !availableDates.has(iso)) return;
      onSelectDate?.(iso);
    } else {
      // edit mode: two-tap range selection
      if (!editStart || iso < editStart) {
        setEditStart(iso);
      } else {
        onRangeSelected?.(editStart, iso);
        setEditStart(null);
      }
    }
  }

  // ── Render a single month grid ─────────────────────────────────────────────
  function renderMonth(year: number, month: number) {
    const grid = buildGrid(year, month);
    const weeks: (string | null)[][] = [];
    for (let i = 0; i < grid.length; i += 7) {
      weeks.push(grid.slice(i, i + 7));
    }

    return (
      <View key={`${year}-${month}`} style={C.monthBlock}>
        <Text style={C.monthLabel}>{monthLabel(year, month)}</Text>

        {/* Day-of-week header */}
        <View style={C.weekRow}>
          {DAY_LABELS.map((d) => (
            <View key={d} style={C.dayHeader}>
              <Text style={C.dayHeaderTxt}>{d}</Text>
            </View>
          ))}
        </View>

        {/* Date cells */}
        {weeks.map((week, wi) => (
          <View key={wi} style={C.weekRow}>
            {week.map((iso, di) => {
              if (!iso) return <View key={di} style={C.cell} />;

              const isPast      = iso < today;
              const isToday     = iso === today;
              const isAvailable = availableDates.size === 0 || availableDates.has(iso);

              // View mode states
              const isSelStart  = iso === (mode === "view" ? selectedStart : editStart);
              const isSelEnd    = mode === "view" && iso === selectedEnd;
              const isInRange   = mode === "view" &&
                selectedStart && selectedEnd &&
                iso > selectedStart && iso < selectedEnd;

              // Edit mode: pending start
              const isEditStart = mode === "edit" && iso === editStart;
              // Edit mode: highlight between editStart and hovered (not tracking hover in RN, skip)

              const day = parseInt(iso.slice(8), 10);

              // Separate start vs end so they get different colors
              const isStart = isSelStart || isEditStart;
              const isEnd   = isSelEnd;

              return (
                <TouchableOpacity
                  key={iso}
                  style={[
                    C.cell,
                    isToday  && C.cellToday,
                    isInRange && C.cellInRange,
                    isPast   && C.cellPast,
                  ]}
                  onPress={() => handlePress(iso)}
                  activeOpacity={isPast ? 1 : 0.7}
                  disabled={isPast}
                >
                  {isStart ? (
                    <LinearGradient
                      colors={["#2563EB", "#3B82F6"]}
                      start={{ x: 0, y: 0 }}
                      end={{ x: 1, y: 1 }}
                      style={C.cellGrad}
                    >
                      <Text style={C.cellTxtSelected}>{day}</Text>
                    </LinearGradient>
                  ) : isEnd ? (
                    <LinearGradient
                      colors={["#EF4444", "#DC2626"]}
                      start={{ x: 0, y: 0 }}
                      end={{ x: 1, y: 1 }}
                      style={C.cellGrad}
                    >
                      <Text style={C.cellTxtSelected}>{day}</Text>
                    </LinearGradient>
                  ) : isAvailable && !isPast ? (
                    <View style={C.cellAvail}>
                      <Text style={C.cellTxtAvail}>{day}</Text>
                    </View>
                  ) : (
                    <View style={C.cellInner}>
                      <Text style={[C.cellTxt, isPast && C.cellTxtPast, isToday && C.cellTxtToday]}>
                        {day}
                      </Text>
                    </View>
                  )}
                </TouchableOpacity>
              );
            })}
          </View>
        ))}
      </View>
    );
  }

  // ── Main render ─────────────────────────────────────────────────────────────
  return (
    <View style={C.wrap}>
      {/* Navigation arrows */}
      <View style={C.navRow}>
        <TouchableOpacity
          style={C.navBtn}
          onPress={() => setOffset((o) => Math.max(0, o - 1))}
          disabled={offset === 0}
          activeOpacity={0.7}
        >
          <MaterialCommunityIcons
            name="chevron-left"
            size={22}
            color={offset === 0 ? "#D1D5DB" : INDIGO}
          />
        </TouchableOpacity>

        <View style={C.navSpacer} />

        <TouchableOpacity
          style={C.navBtn}
          onPress={() => setOffset((o) => o + 1)}
          activeOpacity={0.7}
        >
          <MaterialCommunityIcons name="chevron-right" size={22} color={INDIGO} />
        </TouchableOpacity>
      </View>

      {/* Legend */}
      <View style={C.legend}>
        <View style={C.legendItem}>
          <View style={[C.legendDot, { backgroundColor: INDIGO }]} />
          <Text style={C.legendTxt}>Available</Text>
        </View>
        {mode === "view" && (
          <>
            <View style={C.legendItem}>
              <LinearGradient colors={["#2563EB", "#3B82F6"]} style={C.legendDot} />
              <Text style={C.legendTxt}>Check-in</Text>
            </View>
            <View style={C.legendItem}>
              <LinearGradient colors={["#EF4444", "#DC2626"]} style={C.legendDot} />
              <Text style={C.legendTxt}>Check-out</Text>
            </View>
          </>
        )}
        <View style={C.legendItem}>
          <View style={[C.legendDot, { backgroundColor: "#E5E7EB" }]} />
          <Text style={C.legendTxt}>Unavailable</Text>
        </View>
      </View>

      {/* Edit mode hint */}
      {mode === "edit" && (
        <View style={C.hintBar}>
          <MaterialCommunityIcons
            name="calendar-edit"
            size={14}
            color={INDIGO}
          />
          <Text style={C.hintTxt}>
            {editStart
              ? `Start: ${editStart} — now tap end date`
              : "Tap start date, then end date"}
          </Text>
        </View>
      )}

      {/* Month grids */}
      {months.map((m) => renderMonth(m.year, m.month))}
    </View>
  );
}

// ── Styles ────────────────────────────────────────────────────────────────────
const C = StyleSheet.create({
  wrap: { paddingHorizontal: 0 },

  navRow:    { flexDirection: "row", alignItems: "center", marginBottom: 8 },
  navBtn:    { width: 36, height: 36, borderRadius: 18, backgroundColor: "#EEF2FF", alignItems: "center", justifyContent: "center" },
  navSpacer: { flex: 1 },

  legend:     { flexDirection: "row", gap: 14, marginBottom: 12 },
  legendItem: { flexDirection: "row", alignItems: "center", gap: 5 },
  legendDot:  { width: 10, height: 10, borderRadius: 5 },
  legendTxt:  { fontSize: 11, color: "#6B7280", fontWeight: "600" },

  hintBar: { flexDirection: "row", alignItems: "center", gap: 6, backgroundColor: "#EEF2FF", borderRadius: 10, paddingHorizontal: 12, paddingVertical: 7, marginBottom: 10 },
  hintTxt: { fontSize: 12, color: INDIGO, fontWeight: "600", flex: 1 },

  monthBlock: { marginBottom: 24 },
  monthLabel: { fontSize: 15, fontWeight: "800", color: "#1F2937", marginBottom: 10, textAlign: "center" },

  weekRow:      { flexDirection: "row" },
  dayHeader:    { width: CELL, height: 28, alignItems: "center", justifyContent: "center" },
  dayHeaderTxt: { fontSize: 11, fontWeight: "700", color: "#9CA3AF" },

  cell:       { width: CELL, height: CELL, alignItems: "center", justifyContent: "center", padding: 2 },
  cellInner:  { width: CELL - 4, height: CELL - 4, borderRadius: (CELL - 4) / 2, alignItems: "center", justifyContent: "center" },
  cellGrad:   { width: CELL - 4, height: CELL - 4, borderRadius: (CELL - 4) / 2, alignItems: "center", justifyContent: "center" },
  cellAvail:  { width: CELL - 4, height: CELL - 4, borderRadius: (CELL - 4) / 2, alignItems: "center", justifyContent: "center", backgroundColor: "#EEF2FF", borderWidth: 1.5, borderColor: INDIGO },
  cellToday:  { },
  cellPast:   { opacity: 0.35 },
  cellInRange:{ backgroundColor: "#EEF2FF" },

  cellTxt:         { fontSize: 13, fontWeight: "600", color: "#374151" },
  cellTxtPast:     { color: "#9CA3AF" },
  cellTxtToday:    { color: INDIGO, fontWeight: "800" },
  cellTxtAvail:    { fontSize: 13, fontWeight: "700", color: INDIGO },
  cellTxtSelected: { fontSize: 13, fontWeight: "800", color: "#fff" },
});

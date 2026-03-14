import { useEffect, useState } from "react";
import { supabase } from "@/src/services/supabase";

export type AvailRange = {
  id: string;
  start_date: string; // YYYY-MM-DD
  end_date: string;   // YYYY-MM-DD
};

// ── Expand an array of date ranges into a Set of individual ISO date strings ──
export function expandRangesToDates(ranges: AvailRange[]): Set<string> {
  const set = new Set<string>();
  for (const r of ranges) {
    const cur = new Date(r.start_date);
    const end = new Date(r.end_date);
    while (cur <= end) {
      set.add(cur.toISOString().slice(0, 10));
      cur.setDate(cur.getDate() + 1);
    }
  }
  return set;
}

// ── Hook ─────────────────────────────────────────────────────────────────────
export function useAvailability(propertyId: string | null) {
  const [ranges, setRanges]   = useState<AvailRange[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!propertyId) { setLoading(false); return; }
    const today = new Date().toISOString().slice(0, 10);
    supabase
      .from("property_availability")
      .select("id, start_date, end_date")
      .eq("property_id", propertyId)
      .gte("end_date", today)
      .order("start_date")
      .then(({ data }) => {
        if (data) setRanges(data as AvailRange[]);
        setLoading(false);
      });
  }, [propertyId]);

  // Add a range (host only)
  async function addRange(
    pId: string,
    hostId: string,
    start: string,
    end: string
  ): Promise<AvailRange | null> {
    const { data, error } = await supabase
      .from("property_availability")
      .insert({
        property_id: pId,
        host_id:     hostId,
        start_date:  start,
        end_date:    end,
      })
      .select("id, start_date, end_date")
      .single();
    if (error || !data) return null;
    const newRange = data as AvailRange;
    setRanges((prev) =>
      [...prev, newRange].sort((a, b) =>
        a.start_date.localeCompare(b.start_date)
      )
    );
    return newRange;
  }

  // Remove a range (host only)
  async function removeRange(id: string): Promise<boolean> {
    const { error } = await supabase
      .from("property_availability")
      .delete()
      .eq("id", id);
    if (error) return false;
    setRanges((prev) => prev.filter((r) => r.id !== id));
    return true;
  }

  return { ranges, loading, addRange, removeRange };
}

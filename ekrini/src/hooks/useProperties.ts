import { useMemo } from "react";
import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { supabase } from "@/src/services/supabase";

// ── Types ──────────────────────────────────────────────────────────────────────
export type Property = {
  id: string;
  title: string;
  description: string | null;
  price: number;
  currency: string;
  price_type: string;
  property_type: string | null;
  listing_category: string | null; // "housing" | "car" | "other"
  images: string[] | null;
  address: string | null;
  amenities: string[] | null;
  guests: number | null;
  bedrooms: number | null;
  bathrooms: number | null;
  latitude: number | null;
  longitude: number | null;
  host_id: string;
  host_name: string;
  host_email: string;
  host_phone: string;
  discount_percent?: number | null;
  // car-specific
  make: string | null;
  model: string | null;
  year: number | null;
  transmission: string | null;
  fuel_type: string | null;
  seats: number | null;
  mileage: number | null;
};

const PAGE_SIZE = 20;

// ── Feed query (paginated) ─────────────────────────────────────────────────────
async function fetchPropertiesPage({ pageParam }: { pageParam: number }): Promise<Property[]> {
  const from = pageParam * PAGE_SIZE;
  const to   = from + PAGE_SIZE - 1;

  const { data: props, error } = await supabase
    .from("properties")
    .select(
      "id, title, description, price, currency, price_type, property_type, listing_category, images, address, amenities, guests, bedrooms, bathrooms, latitude, longitude, user_id, make, model, year, transmission, fuel_type, seats, mileage"
    )
    .eq("is_active", true)
    .order("created_at", { ascending: false })
    .range(from, to);

  if (error) throw error;
  if (!props?.length) return [];

  // Batch-fetch host info
  const hostIds = [...new Set(props.map((p: any) => p.user_id))] as string[];
  const { data: profiles } = await supabase
    .from("profiles")
    .select("id, full_name, email, phone")
    .in("id", hostIds);

  const profileMap: Record<string, { name: string; email: string; phone: string }> = {};
  (profiles ?? []).forEach((p: any) => {
    profileMap[p.id] = { name: p.full_name || "Host", email: p.email || "", phone: p.phone || "" };
  });

  return props.map((p: any) => ({
    ...p,
    host_id: p.user_id,
    host_name: profileMap[p.user_id]?.name || "Host",
    host_email: profileMap[p.user_id]?.email || "",
    host_phone: profileMap[p.user_id]?.phone || "",
  }));
}

// ── useProperties — infinite scroll feed for home screen ─────────────────────
export function useProperties() {
  const query = useInfiniteQuery({
    queryKey: ["properties"],
    queryFn: fetchPropertiesPage,
    initialPageParam: 0,
    getNextPageParam: (lastPage: Property[], allPages: Property[][]) =>
      lastPage.length === PAGE_SIZE ? allPages.length : undefined,
    staleTime: 2 * 60_000,   // 2 min — properties don't change that often
    gcTime: 10 * 60_000,
  });

  // Flatten all pages into one flat list for display
  const posts = useMemo<Property[]>(
    () => query.data?.pages.flat() ?? [],
    [query.data]
  );

  return {
    posts,
    isLoading: query.isLoading,
    isRefetching: query.isRefetching,
    hasNextPage: !!query.hasNextPage,
    isFetchingNextPage: query.isFetchingNextPage,
    fetchNextPage: query.fetchNextPage,
    refetch: query.refetch,
  };
}

// ── useClientUnreadCount — lightweight badge count for home screen ────────────
export function useClientUnreadCount(userId: string | undefined) {
  const query = useQuery({
    queryKey: ["unread_count", userId],
    queryFn: async () => {
      const { data } = await supabase
        .from("conversations")
        .select("unread_client_count")
        .eq("client_id", userId!);
      return (data ?? []).reduce(
        (sum: number, c: any) => sum + (c.unread_client_count ?? 0),
        0
      );
    },
    enabled: !!userId,
    staleTime: 30_000,
    gcTime: 5 * 60_000,
  });

  return query.data ?? 0;
}

import { useCallback, useEffect } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/src/services/supabase";

// ── Types ──────────────────────────────────────────────────────────────────────
export type Conversation = {
  id: string;
  host_id: string;
  client_id: string;
  property_id: string | null;
  last_message: string | null;
  last_message_at: string | null;
  unread_count: number;
  client_name: string;
  client_avatar: string | null;
  property_title: string | null;
  is_online: boolean;
};

// ── Query function ─────────────────────────────────────────────────────────────
async function fetchConversations(userId: string, isHost: boolean): Promise<Conversation[]> {
  const unreadField = isHost ? "unread_host_count" : "unread_client_count";
  const filterField = isHost ? "host_id" : "client_id";

  let { data: convData, error } = await supabase
    .from("conversations")
    .select(`id, host_id, client_id, property_id, last_message, last_message_at, ${unreadField}`)
    .eq(filterField, userId)
    .order("last_message_at", { ascending: false });

  // Fallback: retry without unread column if it doesn't exist yet
  if (error && error.message?.includes("unread")) {
    console.warn("[useConversations] unread column missing, retrying without it");
    const { data: fallbackData, error: fallbackError } = await supabase
      .from("conversations")
      .select("id, host_id, client_id, property_id, last_message, last_message_at")
      .eq(filterField, userId)
      .order("last_message_at", { ascending: false });
    if (fallbackError) {
      console.error("[useConversations] fallback error:", JSON.stringify(fallbackError));
      throw fallbackError;
    }
    convData = fallbackData;
    error = null;
  } else if (error) {
    console.error("[useConversations] fetch error:", JSON.stringify(error));
    throw error;
  }
  const rows = convData ?? [];

  // Batch-fetch profiles (avoid N+1)
  const otherIds = rows
    .map((r: any) => (isHost ? r.client_id : r.host_id))
    .filter(Boolean) as string[];

  let profileMap: Record<string, { full_name: string; avatar_url: string | null }> = {};
  if (otherIds.length > 0) {
    const { data: profileData } = await supabase
      .from("profiles")
      .select("id, full_name, avatar_url")
      .in("id", otherIds);
    profileMap = Object.fromEntries(
      (profileData ?? []).map((p: any) => [p.id, p])
    );
  }

  // Batch-fetch property titles
  const propIds = rows.map((r: any) => r.property_id).filter(Boolean) as string[];
  let propMap: Record<string, string> = {};
  if (propIds.length > 0) {
    const { data: propData } = await supabase
      .from("properties")
      .select("id, title")
      .in("id", propIds);
    propMap = Object.fromEntries((propData ?? []).map((p: any) => [p.id, p.title]));
  }

  return rows.map((row: any) => {
    const otherPartyId = isHost ? row.client_id : row.host_id;
    const profile = profileMap[otherPartyId];
    const isSupport = !row.property_id;
    return {
      id: row.id,
      host_id: row.host_id,
      client_id: row.client_id,
      property_id: row.property_id,
      last_message: row.last_message,
      last_message_at: row.last_message_at,
      unread_count: row[unreadField] ?? 0,
      client_name: isSupport ? "Support" : (profile?.full_name ?? (isHost ? "Guest" : "Host")),
      client_avatar: isSupport ? null : (profile?.avatar_url ?? null),
      property_title: row.property_id ? (propMap[row.property_id] ?? null) : null,
      is_online: Math.random() > 0.5,
    } as Conversation;
  });
}

// ── Hook ───────────────────────────────────────────────────────────────────────
export function useConversations(userId: string | undefined, isHost: boolean) {
  const queryClient = useQueryClient();
  const qKey = ["conversations", userId, isHost] as const;

  const query = useQuery({
    queryKey: qKey,
    queryFn: () => fetchConversations(userId!, isHost),
    enabled: !!userId,
    staleTime: 30_000,
    gcTime: 5 * 60_000,
  });

  // Realtime: invalidate whenever any conversation row changes for this user
  useEffect(() => {
    if (!userId) return;
    const filterField = isHost ? "host_id" : "client_id";
    const channelName = `convs_${isHost ? "host" : "client"}_${userId}`;

    const sub = supabase
      .channel(channelName)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "conversations",
          filter: `${filterField}=eq.${userId}`,
        },
        () => queryClient.invalidateQueries({ queryKey: ["conversations", userId, isHost] })
      )
      .subscribe();

    return () => { supabase.removeChannel(sub); };
  }, [userId, isHost, queryClient]);

  // Reset unread count in DB + update cache locally (no extra network request)
  const resetUnread = useCallback(async (convId: string) => {
    if (!userId) return;
    const unreadField = isHost ? "unread_host_count" : "unread_client_count";
    await supabase
      .from("conversations")
      .update({ [unreadField]: 0 })
      .eq("id", convId);

    // Mark all messages sent TO this user as read
    await supabase
      .from("messages")
      .update({ is_read: true })
      .eq("conversation_id", convId)
      .neq("sender_id", userId)
      .eq("is_read", false);

    queryClient.setQueryData<Conversation[]>(["conversations", userId, isHost], (old) =>
      old?.map((c) => (c.id === convId ? { ...c, unread_count: 0 } : c))
    );
  }, [userId, isHost, queryClient]);

  const conversations = query.data ?? [];

  return {
    conversations,
    isLoading: query.isLoading,
    totalUnread: conversations.reduce((s, c) => s + c.unread_count, 0),
    resetUnread,
    refetch: query.refetch,
  };
}

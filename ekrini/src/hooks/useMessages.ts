import { useCallback, useEffect, useMemo } from "react";
import { Alert } from "react-native";
import {
  useInfiniteQuery,
  useMutation,
  useQueryClient,
  type InfiniteData,
} from "@tanstack/react-query";
import { supabase } from "@/src/services/supabase";

// ── Types ──────────────────────────────────────────────────────────────────────
export type Message = {
  id: string;
  conversation_id: string;
  sender_id: string;
  content: string;
  created_at: string;
  is_read: boolean;
  image_url?: string | null;
};

const PAGE_SIZE = 30;

// ── Query function ─────────────────────────────────────────────────────────────
// Returns one page in chronological (ASC) order.
// pageParam = created_at cursor: load messages older than this timestamp.
// null = first page = most recent PAGE_SIZE messages.
async function fetchMessagesPage(
  convId: string,
  pageParam: string | null
): Promise<Message[]> {
  let q = supabase
    .from("messages")
    .select("id, conversation_id, sender_id, content, created_at, is_read, image_url")
    .eq("conversation_id", convId)
    .order("created_at", { ascending: false })
    .limit(PAGE_SIZE);

  if (pageParam) {
    q = q.lt("created_at", pageParam);
  }

  const { data, error } = await q;
  if (error) {
    // Fallback: retry without image_url if column doesn't exist yet
    if (error.message?.includes("image_url")) {
      const { data: data2, error: error2 } = await supabase
        .from("messages")
        .select("id, conversation_id, sender_id, content, created_at, is_read")
        .eq("conversation_id", convId)
        .order("created_at", { ascending: false })
        .limit(PAGE_SIZE);
      if (error2) { console.error("[useMessages] fetch error:", error2); throw error2; }
      return ((data2 ?? []) as Message[]).reverse();
    }
    console.error("[useMessages] fetch error:", error);
    throw error;
  }

  // Reverse so each stored page is oldest→newest (ASC) within the batch
  return ((data ?? []) as Message[]).reverse();
}

// ── Hook ───────────────────────────────────────────────────────────────────────
export function useMessages(
  convId: string | undefined,
  isHost: boolean,
  userId: string | undefined,
  onNewMessage?: () => void
) {
  const queryClient = useQueryClient();
  const qKey = ["messages", convId] as const;

  // ── Paginated query ──────────────────────────────────────────────────────
  const query = useInfiniteQuery({
    queryKey: qKey,
    queryFn: ({ pageParam }) => fetchMessagesPage(convId!, pageParam as string | null),
    initialPageParam: null as string | null,
    // "next page" = older messages (scroll-to-top loads earlier history)
    getNextPageParam: (firstPage: Message[]) =>
      firstPage.length === PAGE_SIZE ? firstPage[0]?.created_at ?? null : null,
    enabled: !!convId,
    staleTime: 0,    // messages should always be fresh
    gcTime: 2 * 60_000,
  });

  // Flatten pages into a single chronological (oldest→newest) array for display.
  // pages[0] = most recent batch, pages[1] = older batch, etc.
  // After reversing pages order: [older → newer] → flat = chronological.
  const messages = useMemo<Message[]>(() => {
    if (!query.data) return [];
    return [...query.data.pages].reverse().flat();
  }, [query.data]);

  // ── Realtime: append incoming messages, replace matching optimistics ──────
  useEffect(() => {
    if (!convId) return;

    const sub = supabase
      .channel(`msgs_rq_${convId}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "messages",
          filter: `conversation_id=eq.${convId}`,
        },
        (payload) => {
          const newMsg = payload.new as Message;
          queryClient.setQueryData<InfiniteData<Message[]>>(qKey, (old) => {
            if (!old) return old;
            const newPages = old.pages.map((page, idx) => {
              if (idx !== 0) return page;
              // Remove optimistic placeholders from same sender, append real message
              const withoutOpt = page.filter(
                (m) => !(m.id.startsWith("opt_") && m.sender_id === newMsg.sender_id)
              );
              return [...withoutOpt, newMsg];
            });
            return { ...old, pages: newPages };
          });
          onNewMessage?.();
        }
      )
      .subscribe();

    return () => { supabase.removeChannel(sub); };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [convId, queryClient]);

  // ── Send message (optimistic update) ─────────────────────────────────────
  const sendMutation = useMutation({
    mutationFn: async ({
      text,
      receiverId,
    }: {
      text: string;
      receiverId: string;
    }) => {
      const { error: insertErr } = await supabase.from("messages").insert({
        conversation_id: convId!,
        sender_id: userId!,
        receiver_id: receiverId,
        content: text,
      });
      if (insertErr) throw insertErr;

      const unreadField = isHost ? "unread_client_count" : "unread_host_count";
      await supabase
        .from("conversations")
        .update({
          last_message: text,
          last_message_at: new Date().toISOString(),
          [unreadField]: 1,
        })
        .eq("id", convId!);
    },

    onMutate: async ({ text }) => {
      await queryClient.cancelQueries({ queryKey: qKey });
      const snapshot = queryClient.getQueryData<InfiniteData<Message[]>>(qKey);

      const optimistic: Message = {
        id: `opt_${Date.now()}`,
        conversation_id: convId!,
        sender_id: userId!,
        content: text,
        created_at: new Date().toISOString(),
        is_read: false,
      };

      queryClient.setQueryData<InfiniteData<Message[]>>(qKey, (old) => {
        if (!old) return old;
        const newPages = old.pages.map((page, idx) =>
          idx === 0 ? [...page, optimistic] : page
        );
        return { ...old, pages: newPages };
      });

      return { snapshot };
    },

    onError: (_err, _vars, ctx) => {
      if (ctx?.snapshot) {
        queryClient.setQueryData(qKey, ctx.snapshot);
      }
    },

    onSettled: () => {
      // Refresh conversation list (last_message, unread badge)
      queryClient.invalidateQueries({ queryKey: ["conversations", userId, isHost] });
      // Do NOT invalidate messages — realtime already replaced the optimistic
    },
  });

  // ── Send image message ────────────────────────────────────────────────────
  const sendImageMutation = useMutation({
    mutationFn: async ({
      uri,
      receiverId,
    }: {
      uri: string;
      receiverId: string;
    }) => {
      // Upload image to Supabase Storage
      // Extract extension robustly (strip query params, handle content:// URIs)
      const uriPath = uri.split("?")[0];
      const rawExt = uriPath.split(".").pop()?.toLowerCase() ?? "jpg";
      const ext = rawExt.length > 5 ? "jpg" : rawExt; // guard against garbage ext
      const mimeType = ext === "jpg" || ext === "jpeg" ? "image/jpeg" : `image/${ext}`;
      const fileName = `${convId}/${Date.now()}.${ext === "jpeg" ? "jpg" : ext}`;

      // Use FormData — the only reliable way to upload local file URIs in React Native
      const formData = new FormData();
      formData.append("file", { uri, name: fileName, type: mimeType } as any);

      const { error: uploadErr } = await supabase.storage
        .from("message-images")
        .upload(fileName, formData as any, { contentType: mimeType, upsert: false });
      if (uploadErr) throw uploadErr;

      const { data: urlData } = supabase.storage
        .from("message-images")
        .getPublicUrl(fileName);
      const imageUrl = urlData.publicUrl;

      const { error: insertErr } = await supabase.from("messages").insert({
        conversation_id: convId!,
        sender_id: userId!,
        receiver_id: receiverId,
        content: "",
        image_url: imageUrl,
      });
      if (insertErr) throw insertErr;

      const unreadField = isHost ? "unread_client_count" : "unread_host_count";
      await supabase
        .from("conversations")
        .update({
          last_message: "📷 Photo",
          last_message_at: new Date().toISOString(),
          [unreadField]: 1,
        })
        .eq("id", convId!);

      return imageUrl;
    },

    onMutate: async ({ uri }) => {
      await queryClient.cancelQueries({ queryKey: qKey });
      const snapshot = queryClient.getQueryData<InfiniteData<Message[]>>(qKey);

      const optimistic: Message = {
        id: `opt_${Date.now()}`,
        conversation_id: convId!,
        sender_id: userId!,
        content: "",
        image_url: uri, // show local uri while uploading
        created_at: new Date().toISOString(),
        is_read: false,
      };

      queryClient.setQueryData<InfiniteData<Message[]>>(qKey, (old) => {
        if (!old) return old;
        const newPages = old.pages.map((page, idx) =>
          idx === 0 ? [...page, optimistic] : page
        );
        return { ...old, pages: newPages };
      });

      return { snapshot };
    },

    onError: (err, _vars, ctx) => {
      if (ctx?.snapshot) queryClient.setQueryData(qKey, ctx.snapshot);
      console.error("[sendImage] upload error:", err);
      Alert.alert("Upload failed", "Could not send the photo. Please try again.");
    },

    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ["conversations", userId, isHost] });
    },
  });

  // ── Delete message (optimistic) ───────────────────────────────────────────
  const deleteMutation = useMutation({
    mutationFn: async (msgId: string) => {
      await supabase.from("messages").delete().eq("id", msgId);
    },
    onMutate: async (msgId) => {
      await queryClient.cancelQueries({ queryKey: qKey });
      const snapshot = queryClient.getQueryData<InfiniteData<Message[]>>(qKey);
      queryClient.setQueryData<InfiniteData<Message[]>>(qKey, (old) => {
        if (!old) return old;
        return {
          ...old,
          pages: old.pages.map((page) => page.filter((m) => m.id !== msgId)),
        };
      });
      return { snapshot };
    },
    onError: (_err, _vars, ctx) => {
      if (ctx?.snapshot) queryClient.setQueryData(qKey, ctx.snapshot);
    },
  });

  // ── Public API ────────────────────────────────────────────────────────────
  const sendMessage = useCallback(
    (text: string, receiverId: string) =>
      sendMutation.mutate({ text, receiverId }),
    [sendMutation]
  );

  const sendImageMessage = useCallback(
    (uri: string, receiverId: string) =>
      sendImageMutation.mutate({ uri, receiverId }),
    [sendImageMutation]
  );

  const deleteMessage = useCallback(
    (msgId: string) => deleteMutation.mutate(msgId),
    [deleteMutation]
  );

  const fetchOlderMessages = useCallback(
    () => query.fetchNextPage(),
    [query]
  );

  return {
    messages,
    isLoading: query.isLoading,
    hasOlderMessages: !!query.hasNextPage,
    isFetchingOlder: query.isFetchingNextPage,
    fetchOlderMessages,
    sendMessage,
    sendImageMessage,
    isSending: sendMutation.isPending || sendImageMutation.isPending,
    deleteMessage,
  };
}

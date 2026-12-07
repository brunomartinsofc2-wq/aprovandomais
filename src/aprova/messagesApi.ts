import { supabase } from "@/integrations/supabase/client";

import { parseFollowStatus } from "./messagesCore";
import type { FollowStatus, MessageRow } from "./messagesCore";

/** Window event fired when unread counts may have changed (sent, read, received). */
export const MESSAGES_CHANGED_EVENT = "aprova:messages-changed";

export type ApiResult<T> = { ok: true; data: T } | { ok: false; error: string };

export interface ProfileCard {
  id: string;
  name: string;
  username: string;
  avatar: string;
}

export interface SearchHit extends ProfileCard {
  iFollow: FollowStatus | null;
  followsMe: FollowStatus | null;
}

export interface FollowRow {
  follower_id: string;
  followee_id: string;
  status: FollowStatus;
}

interface DbError {
  code?: string;
  message: string;
}

function describeError(error: DbError, fallback: string): string {
  if (error.code === "42501") {
    return "Vocês precisam se seguir mutuamente para trocar mensagens.";
  }
  if (error.message.includes("Limite de mensagens")) {
    return "Muitas mensagens em pouco tempo. Aguarde um instante.";
  }
  if (error.message.includes("não aceita seguidores")) {
    return "Este perfil é privado e não aceita seguidores.";
  }
  if (error.message.includes("Não é possível seguir")) {
    return "Não é possível seguir este perfil.";
  }
  if (error.code === "42P01" || error.code === "PGRST205" || error.code === "PGRST202") {
    return "O recurso de mensagens ainda não foi ativado no servidor.";
  }
  return fallback;
}

function fail<T>(error: DbError, fallback: string): ApiResult<T> {
  return { ok: false, error: describeError(error, fallback) };
}

export async function searchProfiles(term: string): Promise<ApiResult<Array<SearchHit>>> {
  const { data, error } = await supabase.rpc("search_profiles", { q: term });
  if (error !== null) {
    return fail(error, "Não foi possível buscar perfis.");
  }
  return {
    ok: true,
    data: data.map((row) => ({
      id: row.id,
      name: row.name,
      username: row.username,
      avatar: row.avatar,
      iFollow: parseFollowStatus(row.i_follow),
      followsMe: parseFollowStatus(row.follows_me),
    })),
  };
}

export async function loadCards(ids: ReadonlyArray<string>): Promise<ApiResult<Array<ProfileCard>>> {
  if (ids.length === 0) {
    return { ok: true, data: [] };
  }
  const { data, error } = await supabase.rpc("profile_cards", { ids: [...ids] });
  if (error !== null) {
    return fail(error, "Não foi possível carregar os perfis.");
  }
  return { ok: true, data };
}

export async function loadFollows(): Promise<ApiResult<Array<FollowRow>>> {
  const { data, error } = await supabase.from("follows").select("*");
  if (error !== null) {
    return fail(error, "Não foi possível carregar seus contatos.");
  }
  const rows: Array<FollowRow> = [];
  for (const row of data) {
    const status = parseFollowStatus(row.status);
    if (status !== null) {
      rows.push({ follower_id: row.follower_id, followee_id: row.followee_id, status });
    }
  }
  return { ok: true, data: rows };
}

export async function followUser(me: string, target: string): Promise<ApiResult<null>> {
  const { error } = await supabase.from("follows").insert({ follower_id: me, followee_id: target });
  if (error !== null) {
    return fail(error, "Não foi possível seguir este perfil.");
  }
  return { ok: true, data: null };
}

export async function unfollowUser(me: string, target: string): Promise<ApiResult<null>> {
  const { error } = await supabase
    .from("follows")
    .delete()
    .eq("follower_id", me)
    .eq("followee_id", target);
  if (error !== null) {
    return fail(error, "Não foi possível deixar de seguir.");
  }
  return { ok: true, data: null };
}

export async function answerFollowRequest(
  me: string,
  followerId: string,
  accept: boolean,
): Promise<ApiResult<null>> {
  const { error } = accept
    ? await supabase
        .from("follows")
        .update({ status: "accepted" })
        .eq("follower_id", followerId)
        .eq("followee_id", me)
    : await supabase.from("follows").delete().eq("follower_id", followerId).eq("followee_id", me);
  if (error !== null) {
    return fail(error, "Não foi possível responder ao pedido.");
  }
  return { ok: true, data: null };
}

export async function loadBlocks(): Promise<ApiResult<Array<string>>> {
  const { data, error } = await supabase.from("blocks").select("blocked_id");
  if (error !== null) {
    return fail(error, "Não foi possível carregar os bloqueios.");
  }
  return { ok: true, data: data.map((row) => row.blocked_id) };
}

export async function blockUser(me: string, target: string): Promise<ApiResult<null>> {
  const { error } = await supabase.from("blocks").insert({ blocker_id: me, blocked_id: target });
  if (error !== null) {
    return fail(error, "Não foi possível bloquear este perfil.");
  }
  return { ok: true, data: null };
}

export async function unblockUser(me: string, target: string): Promise<ApiResult<null>> {
  const { error } = await supabase
    .from("blocks")
    .delete()
    .eq("blocker_id", me)
    .eq("blocked_id", target);
  if (error !== null) {
    return fail(error, "Não foi possível desbloquear.");
  }
  return { ok: true, data: null };
}

export async function loadRecentMessages(me: string): Promise<ApiResult<Array<MessageRow>>> {
  const { data, error } = await supabase
    .from("messages")
    .select("*")
    .or(`sender_id.eq.${me},recipient_id.eq.${me}`)
    .order("created_at", { ascending: false })
    .limit(500);
  if (error !== null) {
    return fail(error, "Não foi possível carregar suas conversas.");
  }
  return { ok: true, data };
}

export async function loadThread(me: string, partner: string): Promise<ApiResult<Array<MessageRow>>> {
  const { data, error } = await supabase
    .from("messages")
    .select("*")
    .or(
      `and(sender_id.eq.${me},recipient_id.eq.${partner}),and(sender_id.eq.${partner},recipient_id.eq.${me})`,
    )
    .order("created_at", { ascending: false })
    .limit(200);
  if (error !== null) {
    return fail(error, "Não foi possível carregar a conversa.");
  }
  return { ok: true, data: data.toReversed() };
}

export async function sendMessage(
  me: string,
  partner: string,
  body: string,
): Promise<ApiResult<MessageRow>> {
  const { data, error } = await supabase
    .from("messages")
    .insert({ sender_id: me, recipient_id: partner, body: body.trim() })
    .select("*")
    .single();
  if (error !== null) {
    return fail(error, "Não foi possível enviar a mensagem.");
  }
  return { ok: true, data };
}

export async function deleteMessage(id: string): Promise<ApiResult<null>> {
  const { error } = await supabase.from("messages").delete().eq("id", id);
  if (error !== null) {
    return fail(error, "Não foi possível apagar a mensagem.");
  }
  return { ok: true, data: null };
}

export async function markThreadRead(me: string, partner: string): Promise<ApiResult<null>> {
  const { error } = await supabase
    .from("messages")
    .update({ read_at: new Date().toISOString() })
    .eq("recipient_id", me)
    .eq("sender_id", partner)
    .is("read_at", null);
  if (error !== null) {
    return fail(error, "Não foi possível marcar como lida.");
  }
  return { ok: true, data: null };
}

export async function countUnread(me: string): Promise<number> {
  const { count, error } = await supabase
    .from("messages")
    .select("id", { count: "exact", head: true })
    .eq("recipient_id", me)
    .is("read_at", null);
  if (error !== null || count === null) {
    return 0;
  }
  return count;
}

// Calls `onChange` whenever a message addressed to `me` is inserted or updated.
export function subscribeToMessages(me: string, label: string, onChange: () => void): () => void {
  const channel = supabase
    .channel(`messages:${label}:${me}`)
    .on(
      "postgres_changes",
      { event: "*", schema: "public", table: "messages", filter: `recipient_id=eq.${me}` },
      () => {
        onChange();
      },
    )
    .subscribe();
  return () => {
    void supabase.removeChannel(channel);
  };
}

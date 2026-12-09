import type { AuthChangeEvent, User as SupabaseUser } from "@supabase/supabase-js";
import { z } from "zod";

import { lovable } from "@/integrations/lovable";
import { supabase } from "@/integrations/supabase/client";
import type { Json, Tables } from "@/integrations/supabase/types";

import { SUBJECTS, createUserBase, lsGetJson, lsSetJson } from "./core";
import { resolveCloudPhoto, storeCloudPhoto } from "./cloudMedia";
import type {
  SubjectId,
  User,
  UserGoals,
  UserPrivacy,
  UserSettings,
} from "./types";

type AuthListener = (event: AuthChangeEvent) => void;
const authListeners = new Set<AuthListener>();

export function emitAuthEvent(event: AuthChangeEvent): void {
  for (const listener of authListeners) {
    listener(event);
  }
}

export function subscribeAuthEvent(listener: AuthListener): () => void {
  authListeners.add(listener);
  return () => {
    authListeners.delete(listener);
  };
}

type ProfileRow = Tables<"profiles">;

const goalsSchema = z.object({
  dailyMin: z.number().positive(),
  weeklyMin: z.number().positive(),
});

const privacySchema = z.object({
  profile: z.enum(["public", "followers", "private"]),
  showStats: z.boolean(),
  showFollowLists: z.boolean(),
  defaultVisibility: z.enum(["public", "private"]),
});

const settingsSchema = z.object({
  theme: z.enum(["light", "dark", "system"]),
  notif: z.object({
    social: z.boolean(),
    answers: z.boolean(),
    system: z.boolean(),
  }),
});

const metaNameSchema = z.object({
  name: z.string().trim().min(1),
});

const metaUsernameSchema = z.object({
  username: z.string(),
});

const USERNAME_NOTICE_PREFIX = "aprova.usernameNotice.";

// The database trigger appends a suffix (`maria_ab12c`) when the username typed at
// signup is already taken. Returns a one-time message telling the user, or null.
export function usernameChangeNotice(authUser: SupabaseUser, profile: User): string | null {
  const meta = metaUsernameSchema.safeParse(authUser.user_metadata);
  if (!meta.success) {
    return null;
  }
  const requested = meta.data.username.trim().toLowerCase();
  if (requested === "" || requested === profile.username) {
    return null;
  }
  if (!profile.username.startsWith(`${requested.slice(0, 14)}_`)) {
    return null;
  }
  const key = `${USERNAME_NOTICE_PREFIX}${authUser.id}`;
  if (lsGetJson<boolean>(key, false)) {
    return null;
  }
  lsSetJson(key, true);
  return `O usuário @${requested} já estava em uso. Seu usuário ficou @${profile.username}; você pode trocar em Configurações.`;
}

function isSubjectId(value: string): value is SubjectId {
  return SUBJECTS.some((s) => s.id === value);
}

function parseGoals(raw: Json): UserGoals {
  const parsed = goalsSchema.safeParse(raw);
  if (parsed.success) {
    return parsed.data;
  }
  return { dailyMin: 120, weeklyMin: 720 };
}

function parsePrivacy(raw: Json): UserPrivacy {
  const parsed = privacySchema.safeParse(raw);
  if (parsed.success) {
    return parsed.data;
  }
  return {
    profile: "public",
    showStats: true,
    showFollowLists: true,
    defaultVisibility: "private",
  };
}

function parseSettings(raw: Json): UserSettings {
  const parsed = settingsSchema.safeParse(raw);
  if (parsed.success) {
    return parsed.data;
  }
  return { theme: "system", notif: { social: true, answers: true, system: true } };
}

function rowToAprovaUser(row: ProfileRow, email: string, existing?: User): User {
  const base = createUserBase({
    name: row.name === "" ? "Estudante" : row.name,
    username: row.username,
    email,
    demo: false,
  });
  const favorites = row.favorites.filter(isSubjectId);
  return {
    ...base,
    id: row.id,
    createdAt: Date.parse(row.created_at) || Date.now(),
    bio: row.bio,
    avatar: row.avatar,
    favorites,
    goals: parseGoals(row.goals),
    enemDate: row.enem_date,
    enemName: row.enem_name,
    privacy: parsePrivacy(row.privacy),
    settings: parseSettings(row.settings),
    level: existing?.level ?? base.level,
    badges: existing?.badges ?? base.badges,
    goalLog: existing?.goalLog ?? base.goalLog,
  };
}

export function translateAuthError(message: string): string {
  const lower = message.toLowerCase();
  if (lower.includes("invalid login credentials") || lower.includes("invalid_credentials")) {
    return "E-mail ou senha incorretos.";
  }
  if (lower.includes("email not confirmed")) {
    return "Confirme seu e-mail antes de entrar. Verifique sua caixa de entrada.";
  }
  if (lower.includes("already registered") || lower.includes("already been registered")) {
    return "Já existe uma conta com este e-mail.";
  }
  if (lower.includes("current password")) {
    return "Senha atual incorreta.";
  }
  if (lower.includes("different from the old password") || lower.includes("same password")) {
    return "A nova senha precisa ser diferente da senha atual.";
  }
  if (lower.includes("rate limit") || lower.includes("too many requests")) {
    return "Muitas tentativas em sequência. Aguarde alguns instantes e tente novamente.";
  }
  if (lower.includes("weak") || lower.includes("password should be")) {
    return "A senha não atende aos requisitos mínimos de segurança.";
  }
  return "Não foi possível concluir a autenticação. Tente novamente.";
}

export async function fetchCloudUserProfile(
  authUser: SupabaseUser,
  existing?: User,
): Promise<User | null> {
  const email = authUser.email ?? "";
  const { data, error } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", authUser.id)
    .maybeSingle();

  if (error === null && data !== null) {
    return { ...rowToAprovaUser(data, email, existing), avatar: await resolveCloudPhoto(data.avatar) };
  }

  const metaName = metaNameSchema.safeParse(authUser.user_metadata);
  const emailPrefix = email.split("@")[0] ?? "";
  const fallbackName = metaName.success
    ? metaName.data.name
    : emailPrefix === ""
      ? "Estudante"
      : emailPrefix;
  const fallbackUsername = `est_${authUser.id.replaceAll("-", "").slice(0, 8)}`;
  const { data: inserted } = await supabase
    .from("profiles")
    .upsert(
      {
        id: authUser.id,
        name: fallbackName.slice(0, 50),
        username: fallbackUsername,
      },
      { onConflict: "id" },
    )
    .select("*")
    .maybeSingle();

  if (inserted !== null) {
    return rowToAprovaUser(inserted, email, existing);
  }

  return {
    ...createUserBase({
      name: fallbackName.slice(0, 50),
      username: fallbackUsername,
      email,
      demo: false,
    }),
    id: authUser.id,
  };
}

export async function syncCloudProfile(user: User): Promise<{ ok: boolean; error?: string }> {
  const { error } = await supabase
    .from("profiles")
    .update({
      name: user.name,
      username: user.username,
      bio: user.bio,
      avatar: await storeCloudPhoto(user.avatar, user.id),
      favorites: user.favorites,
      goals: {
        dailyMin: user.goals.dailyMin,
        weeklyMin: user.goals.weeklyMin,
      },
      enem_date: user.enemDate,
      enem_name: user.enemName,
      privacy: {
        profile: user.privacy.profile,
        showStats: user.privacy.showStats,
        showFollowLists: user.privacy.showFollowLists,
        defaultVisibility: user.privacy.defaultVisibility,
      },
      settings: {
        theme: user.settings.theme,
        notif: {
          social: user.settings.notif.social,
          answers: user.settings.notif.answers,
          system: user.settings.notif.system,
        },
      },
    })
    .eq("id", user.id);

  if (error !== null) {
    if (error.code === "23505") {
      return { ok: false, error: "Este nome de usuário já está em uso." };
    }
    return { ok: false, error: "Não foi possível salvar seu perfil na nuvem." };
  }
  return { ok: true };
}

export async function startOAuthSignIn(
  provider: "google" | "lovable",
): Promise<{ ok: boolean; error?: string }> {
  const result = await lovable.auth.signInWithOAuth(provider, {
    redirect_uri: window.location.origin,
  });
  if ("error" in result && result.error !== undefined && result.error !== null) {
    return { ok: false, error: translateAuthError(result.error.message) };
  }
  return { ok: true };
}
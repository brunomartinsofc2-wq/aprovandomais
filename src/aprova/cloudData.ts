import { z } from "zod";

import { supabase } from "@/integrations/supabase/client";
import type { Json } from "@/integrations/supabase/types";

import { mapCloudPhotos, resolveCloudPhoto, storeCloudPhoto } from "./cloudMedia";
import { emptyDb, parseStoredDb } from "./core";
import type { AprovaDb, User } from "./types";

export interface CloudAccountData {
  db: AprovaDb;
  local: Record<string, Json>;
  revision: number;
}

// Only the authenticated account's content is migrated, never demo accounts or passwords.
export function privateAccountDb(source: AprovaDb, user: User): AprovaDb {
  const own = (id: string): boolean => id === user.id;
  const safeUser = { ...user };
  delete safeUser.pw;
  delete safeUser.salt;
  delete safeUser.pwIter;
  delete safeUser.reset;
  return {
    ...emptyDb(),
    users: [safeUser],
    records: source.records.filter((r) => own(r.userId) && !r.demo).map((r) => ({ ...r, visibility: "private", likes: r.likes.filter(own), comments: r.comments.filter((c) => own(c.userId)) })),
    questions: source.questions.filter((q) => own(q.userId) && !q.demo).map((q) => ({ ...q, answers: q.answers.filter((a) => own(a.userId)), solution: q.answers.some((a) => a.id === q.solution && own(a.userId)) ? q.solution : null })),
    materials: source.materials.filter((m) => own(m.userId) && !m.demo).map((m) => ({ ...m, saves: m.saves.filter(own) })),
    recs: source.recs.filter((r) => own(r.userId) && r.demo !== true),
    notifs: source.notifs.filter((n) => own(n.to) && n.demo !== true),
    xp: source.xp.filter((x) => own(x.userId)),
    claims: source.claims.filter((c) => own(c.uid)),
    follows: source.follows.filter((f) => own(f.a)),
    followRequests: source.followRequests.filter((f) => own(f.from)),
    blocks: source.blocks.filter((b) => own(b.a)),
    mutes: source.mutes.filter((m) => own(m.a)),
    reports: source.reports.filter((r) => own(r.reporterId)),
  };
}

function toJson(value: AprovaDb | Record<string, Json>): Json {
  const parse: (text: string) => Json = JSON.parse;
  return parse(JSON.stringify(value));
}

const envelopeSchema = z.object({ db: z.looseObject({}), local: z.record(z.string(), z.json()).default({}) });

export async function loadCloudAccount(user: User): Promise<CloudAccountData | null> {
  const { data, error } = await supabase.from("account_data").select("payload,revision").eq("user_id", user.id).maybeSingle();
  if (error !== null) {
    throw new Error("Não foi possível carregar seus dados da nuvem. Recarregue para tentar novamente.");
  }
  if (data === null) {
    return null;
  }
  const resolved = await mapCloudPhotos(data.payload, resolveCloudPhoto);
  const envelope = envelopeSchema.parse(resolved);
  const db = parseStoredDb(JSON.stringify(envelope.db));
  if (db === null) {
    throw new Error("Seus dados precisam de revisão. Nenhum registro foi sobrescrito.");
  }
  const saved = db.users.find((u) => u.id === user.id);
  return { db: privateAccountDb(db, { ...user, level: saved?.level ?? user.level, badges: saved?.badges ?? user.badges, goalLog: saved?.goalLog ?? user.goalLog, supporter: saved?.supporter ?? false }), local: envelope.local, revision: data.revision };
}

export async function saveCloudAccount(db: AprovaDb, user: User, local: Record<string, Json>, revision: number): Promise<number> {
  const payload = await mapCloudPhotos({ db: toJson(privateAccountDb(db, user)), local: toJson(local) }, (photo) => storeCloudPhoto(photo, user.id));
  const { data, error } = await supabase.rpc("save_account_data", { p_payload: payload, p_revision: revision });
  if (error !== null) {
    throw new Error(error.code === "40001" ? "Seus dados mudaram em outro dispositivo. Recarregue antes de tentar novamente." : "Não foi possível salvar na nuvem. A alteração foi desfeita; tente novamente.");
  }
  return data;
}

export function migrateLocalStudyState(userId: string): Record<string, Json> {
  const keys = [`aprova.timer.${userId}`, `aprova.pending.${userId}`, "aprova.studycfg", "aprova.pomodoro.alerts", "aprova.period", "aprova.audio"];
  const parse: (text: string) => Json = JSON.parse;
  const result: Record<string, Json> = {};
  for (const key of keys) {
    const raw = window.localStorage.getItem(key);
    if (raw !== null) {
      try {
        result[key] = parse(raw);
      } catch {
        // Preserve malformed local state rather than overwrite it.
      }
    }
  }
  return result;
}
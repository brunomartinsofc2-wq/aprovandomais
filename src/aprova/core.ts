import { z } from "zod";

import { isCloudLocalKey, readCloudLocalState, writeCloudLocalState } from "./cloudLocalState";

import type {
  AchievementContext,
  AchievementDef,
  AprovaDb,
  AudioPrefs,
  ChallengeState,
  Difficulty,
  FollowActionResult,
  FollowRequest,
  GoalLogEntry,
  LeagueRow,
  LeagueStandings,
  LeagueTierInfo,
  LevelInfo,
  MaterialCategory,
  NotifType,
  PendingSession,
  ReportReason,
  ReportTargetKind,
  StudyConfig,
  StudyRecord,
  SubjectId,
  SubjectInfo,
  ThemeMode,
  TimerState,
  User,
} from "./types";

export const DB_KEY = "aprova.db.v1";
export const AUTH_KEY = "aprova.auth";
export const THEME_KEY = "aprova.theme";
export const PERIOD_KEY = "aprova.period";
export const POMODORO_ALERTS_KEY = "aprova.pomodoro.alerts";
export const PBKDF2_ITERATIONS = 600_000;
export const LEGACY_PBKDF2_ITERATIONS = 60_000;

export const SUBJECTS: ReadonlyArray<SubjectInfo> = [
  {
    id: "mat",
    name: "Matemática",
    short: "Matemática",
    color: "#3B5BFF",
    topics: [
      "Funções",
      "Geometria plana",
      "Geometria espacial",
      "Probabilidade",
      "Estatística",
      "Razão e proporção",
      "Porcentagem",
      "Análise combinatória",
      "Progressões",
    ],
  },
  {
    id: "red",
    name: "Redação",
    short: "Redação",
    color: "#FF4F7B",
    topics: [
      "Estrutura dissertativa",
      "Proposta de intervenção",
      "Competência 1 (norma culta)",
      "Repertório sociocultural",
      "Coesão e conectivos",
      "Tema atual",
    ],
  },
  {
    id: "cn",
    name: "Ciências da Natureza",
    short: "Ciência",
    color: "#00A6D6",
    topics: [
      "Cinemática",
      "Eletricidade",
      "Termologia",
      "Estequiometria",
      "Química orgânica",
      "Soluções",
      "Genética",
      "Ecologia",
      "Citologia",
      "Fisiologia humana",
    ],
  },
  {
    id: "lin",
    name: "Linguagens",
    short: "Linguagens",
    color: "#8CCB00",
    topics: [
      "Interpretação de texto",
      "Gêneros textuais",
      "Figuras de linguagem",
      "Modernismo",
      "Funções da linguagem",
      "Gramática",
      "Língua estrangeira",
      "Artes",
    ],
  },
  {
    id: "hum",
    name: "Ciências Humanas",
    short: "Humanas",
    color: "#7A4DFF",
    topics: [
      "Revolução Industrial",
      "Brasil República",
      "Geopolítica",
      "Urbanização",
      "Filosofia política",
      "Sociologia",
      "Climatologia",
      "Era Vargas",
      "Globalização",
    ],
  },
];

export const CATEGORIES: Record<MaterialCategory, { name: string; icon: string }> = {
  resumo: { name: "Resumos", icon: "file" },
  mapa: { name: "Mapas mentais", icon: "layers" },
  flash: { name: "Flashcards", icon: "star" },
  formula: { name: "Fórmulas", icon: "zap" },
  anot: { name: "Anotações", icon: "edit" },
  questoes: { name: "Questões comentadas", icon: "help" },
  revisao: { name: "Materiais de revisão", icon: "refresh" },
};

export const CATEGORY_IDS: ReadonlyArray<MaterialCategory> = [
  "resumo",
  "mapa",
  "flash",
  "formula",
  "anot",
  "questoes",
  "revisao",
];

export function getSubject(id: string): SubjectInfo {
  const found = SUBJECTS.find((s) => s.id === id);
  if (found === undefined) {
    return SUBJECTS[0] ?? {
      id: "mat",
      name: "Matemática",
      short: "Matemática",
      color: "#3B5BFF",
      topics: [],
    };
  }
    return found;
}

export function isSubjectId(value: string): value is SubjectId {
  return SUBJECTS.some((s) => s.id === value);
}

export function isMaterialCategory(value: string): value is MaterialCategory {
  return CATEGORY_IDS.some((c) => c === value);
}

export function isDifficulty(value: string): value is Difficulty {
  return value === "facil" || value === "media" || value === "dificil";
}

export function uid(prefix = "id"): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 9)}${Date.now().toString(36).slice(-4)}`;
}

export function pad(n: number): string {
  return String(n).padStart(2, "0");
}

export function dayKey(d: Date | number = new Date()): string {
  const date = new Date(d);
  return `${String(date.getFullYear())}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function parseDay(key: string): Date {
  const parts = key.split("-").map(Number);
  return new Date(parts[0] ?? 2026, (parts[1] ?? 1) - 1, parts[2] ?? 1);
}

export function addDays(d: Date | number, n: number): Date {
  const x = new Date(d);
  x.setDate(x.getDate() + n);
  return x;
}

export function startOfDay(d: Date | number): Date {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
}

export function weekStart(d: Date | number = new Date()): Date {
  const x = startOfDay(d);
  x.setDate(x.getDate() - ((x.getDay() + 6) % 7));
  return x;
}

export function monthStart(d: Date | number = new Date()): Date {
  const x = startOfDay(d);
  x.setDate(1);
  return x;
}

export function fmtDur(sec: number): string {
  const m = Math.round(sec / 60);
  const h = Math.floor(m / 60);
  const mm = m % 60;
  if (h > 0 && mm > 0) {
    return `${String(h)}h ${pad(mm)}min`;
  }
  if (h > 0) {
    return `${String(h)}h`;
  }
  return `${String(mm)}min`;
}

export function fmtHours(sec: number, decimals = 1): string {
  return (sec / 3600).toLocaleString("pt-BR", {
    minimumFractionDigits: 0,
    maximumFractionDigits: decimals,
  });
}

export function fmtClock(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  return `${h > 0 ? `${pad(h)}:` : ""}${pad(m)}:${pad(s % 60)}`;
}

export function fmtNum(n: number): string {
  return n.toLocaleString("pt-BR");
}

export function fmtAgo(ts: number): string {
  const s = (Date.now() - ts) / 1000;
  if (s < 60) {
    return "agora";
  }
  if (s < 3600) {
    return `há ${String(Math.floor(s / 60))}min`;
  }
  if (s < 86_400) {
    return `há ${String(Math.floor(s / 3600))}h`;
  }
  if (s < 172_800) {
    return "ontem";
  }
  if (s < 86_400 * 7) {
    return `há ${String(Math.floor(s / 86_400))} dias`;
  }
  return new Date(ts)
    .toLocaleDateString("pt-BR", { day: "2-digit", month: "short" })
    .replaceAll(".", "");
}

export function fmtDateTime(ts: number): string {
  const d = new Date(ts);
  const dateStr = d.toLocaleDateString("pt-BR", {
    day: "2-digit",
    month: "long",
    year: "numeric",
  });
  return `${dateStr} • ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function createRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = Math.trunc(a);
    a = Math.trunc(a + 0x6d_2b_79_f5);
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
}

export function hashStr(s: string): number {
  let h = 2_166_136_261;
  for (let i = 0; i < s.length; i += 1) {
    h ^= s.codePointAt(i) ?? 0;
    h = Math.imul(h, 16_777_619);
  }
  return h >>> 0;
}

export function norm(s: string): string {
  return s
    .toLowerCase()
    .normalize("NFD")
    .replaceAll(/[\u0300-\u036F]/gu, "");
}

export function plural(n: number, singular: string, pluralWord: string): string {
  return n === 1 ? singular : pluralWord;
}

export interface DiffBadgeInfo {
  label: string;
  cls: string;
}

export function diffLabel(d: Difficulty): DiffBadgeInfo {
  if (d === "facil") {
    return { label: "Fácil", cls: "ok" };
  }
  if (d === "media") {
    return { label: "Média", cls: "warn" };
  }
  return { label: "Difícil", cls: "bad" };
}

export function emptyDb(): AprovaDb {
  return {
    version: 1,
    users: [],
    records: [],
    follows: [],
    followRequests: [],
    blocks: [],
    mutes: [],
    reports: [],
    questions: [],
    materials: [],
    recs: [],
    notifs: [],
    xp: [],
    claims: [],
  };
}

export function normalizeDb(raw: Partial<AprovaDb>): AprovaDb {
  return {
    version: raw.version ?? 1,
    users: Array.isArray(raw.users) ? raw.users : [],
    records: Array.isArray(raw.records) ? raw.records : [],
    follows: Array.isArray(raw.follows) ? raw.follows : [],
    followRequests: Array.isArray(raw.followRequests) ? raw.followRequests : [],
    blocks: Array.isArray(raw.blocks) ? raw.blocks : [],
    mutes: Array.isArray(raw.mutes) ? raw.mutes : [],
    reports: Array.isArray(raw.reports) ? raw.reports : [],
    questions: Array.isArray(raw.questions) ? raw.questions : [],
    materials: Array.isArray(raw.materials) ? raw.materials : [],
    recs: Array.isArray(raw.recs) ? raw.recs : [],
    notifs: Array.isArray(raw.notifs) ? raw.notifs : [],
    xp: Array.isArray(raw.xp) ? raw.xp : [],
    claims: Array.isArray(raw.claims) ? raw.claims : [],
  };
}

const storedDbContract = z.object({
  users: z.array(z.looseObject({})),
  records: z.array(z.looseObject({})),
});

export function parseStoredDb(raw: string): AprovaDb | null {
  try {
    const parseDb: (text: string) => Partial<AprovaDb> | null = JSON.parse;
    const parsed = parseDb(raw);
    if (!storedDbContract.safeParse(parsed).success || parsed === null) {
      return null;
    }
    return normalizeDb(parsed);
  } catch {
    return null;
  }
}

export function lsGetJson<T>(key: string, fallback: T): T {
  try {
    const raw = isCloudLocalKey(key) ? readCloudLocalState(key) : window.localStorage.getItem(key);
    if (raw === null) {
      return fallback;
    }
    const parse: (text: string) => T = JSON.parse;
    return parse(raw);
  } catch {
    return fallback;
  }
}

export type StorableValue =
  | AprovaDb
  | AudioPrefs
  | PendingSession
  | StudyConfig
  | TimerState
  | string
  | number
  | boolean
  | null;

export function lsSetJson(key: string, value: StorableValue): boolean {
  try {
    if (isCloudLocalKey(key)) {
      writeCloudLocalState(key, JSON.stringify(value));
      return true;
    }
    window.localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

export function lsDel(key: string): void {
  try {
    if (isCloudLocalKey(key)) {
      writeCloudLocalState(key, null);
      return;
    }
    window.localStorage.removeItem(key);
  } catch {
    // ignore storage errors
  }
}

export function readAuthId(): string | null {
  const authIdSchema = z.string().min(1);
  const saved = authIdSchema.safeParse(lsGetJson<unknown>(AUTH_KEY, null));
  if (saved.success) {
    return saved.data;
  }
  try {
    const raw = window.sessionStorage.getItem(AUTH_KEY);
    if (raw === null) {
      return null;
    }
    const parse: (text: string) => string = JSON.parse;
    const temporary = authIdSchema.safeParse(parse(raw));
    return temporary.success ? temporary.data : null;
  } catch {
    return null;
  }
}

export function writeAuthId(userId: string, remember: boolean): boolean {
  clearAuthId();
  if (remember) {
    return lsSetJson(AUTH_KEY, userId);
  }
  try {
    window.sessionStorage.setItem(AUTH_KEY, JSON.stringify(userId));
    return true;
  } catch {
    return false;
  }
}

export function clearAuthId(): void {
  lsDel(AUTH_KEY);
  try {
    window.sessionStorage.removeItem(AUTH_KEY);
  } catch {
    // ignore storage errors
  }
}

export function getUser(db: AprovaDb, id: string | null): User | undefined {
  if (id === null || id === "") {
    return undefined;
  }
  return db.users.find((u) => u.id === id);
}

export function getUserByUsername(db: AprovaDb, name: string): User | undefined {
  const clean = name.replace(/^@/u, "").toLowerCase();
  return db.users.find((u) => u.username === clean);
}

export function getUserFromArg(db: AprovaDb, arg: string): User | undefined {
  if (arg === "") {
    return undefined;
  }
  const byName = getUserByUsername(db, arg);
  if (byName !== undefined) {
    return byName;
  }
  const byConvertedId = getUser(db, arg.replace("-", "_"));
  if (byConvertedId !== undefined) {
    return byConvertedId;
  }
  return getUser(db, arg);
}

export function profileHref(u: User | undefined): string {
  if (u === undefined) {
    return "#perfil";
  }
  return `#perfil-${u.id.replace("_", "-")}`;
}

export function postHref(id: string): string {
  return `#post-${id.replace("_", "-")}`;
}

export function questionHref(id: string): string {
  return `#duvida-${id.replace("_", "-")}`;
}

export function isFollowing(db: AprovaDb, a: string, b: string): boolean {
  return db.follows.some((f) => f.a === a && f.b === b);
}

export function hasBlocked(db: AprovaDb, a: string, b: string): boolean {
  return db.blocks.some((x) => x.a === a && x.b === b);
}

export function isBlocked(db: AprovaDb, a: string, b: string): boolean {
  return db.blocks.some((x) => (x.a === a && x.b === b) || (x.a === b && x.b === a));
}

export function isMuted(db: AprovaDb, a: string, b: string): boolean {
  return db.mutes.some((x) => x.a === a && x.b === b);
}

export function hasPendingFollowRequest(db: AprovaDb, from: string, to: string): boolean {
  return db.followRequests.some((r) => r.from === from && r.to === to);
}

export function getIncomingFollowRequests(db: AprovaDb, userId: string): Array<FollowRequest> {
  return db.followRequests
    .filter((r) => r.to === userId && !isBlocked(db, userId, r.from))
    .toSorted((a, b) => b.at - a.at);
}

export function getFollowers(db: AprovaDb, userId: string): Array<string> {
  return db.follows.filter((f) => f.b === userId).map((f) => f.a);
}

export function getFollowing(db: AprovaDb, userId: string): Array<string> {
  return db.follows.filter((f) => f.a === userId).map((f) => f.b);
}

export function canSeeProfile(db: AprovaDb, viewerId: string, owner: User | undefined): boolean {
  if (owner === undefined) {
    return false;
  }
  if (viewerId === owner.id) {
    return true;
  }
  if (isBlocked(db, viewerId, owner.id)) {
    return false;
  }
  const privacy = owner.privacy.profile;
  return privacy === "public" || (privacy === "followers" && isFollowing(db, viewerId, owner.id));
}

export function canSeeFollowLists(db: AprovaDb, viewerId: string, owner: User | undefined): boolean {
  if (owner === undefined) {
    return false;
  }
  if (viewerId === owner.id) {
    return true;
  }
  if (!canSeeProfile(db, viewerId, owner)) {
    return false;
  }
  return owner.privacy.showFollowLists;
}

export function canDiscoverUser(db: AprovaDb, viewerId: string, user: User): boolean {
  if (user.id === viewerId) {
    return false;
  }
  if (user.privacy.profile === "private") {
    return false;
  }
  return !isBlocked(db, viewerId, user.id);
}

export function canSeeRecord(db: AprovaDb, viewerId: string, r: StudyRecord): boolean {
  if (r.userId === viewerId) {
    return true;
  }
  if (r.visibility !== "public") {
    return false;
  }
  return canSeeProfile(db, viewerId, getUser(db, r.userId));
}

const NOTIF_GROUP: Record<NotifType, "social" | "answers" | "system"> = {
  like: "social",
  comment: "social",
  follow: "social",
  follow_request: "social",
  answer: "answers",
  solution: "answers",
  system: "system",
  xp: "system",
};

export function pushNotify(
  db: AprovaDb,
  to: string,
  type: NotifType,
  text: string,
  link: string,
  from: string | null = null,
  demo = false,
): void {
  const user = getUser(db, to);
  if (user === undefined || to === from) {
    return;
  }
  const group = NOTIF_GROUP[type];
  if (!user.settings.notif[group]) {
    return;
  }
  if (
    (type === "like" || type === "follow" || type === "follow_request") &&
    db.notifs.some((n) => n.to === to && n.type === type && n.link === link && n.from === from)
  ) {
    return;
  }
  db.notifs.push({
    id: uid("n"),
    to,
    type,
    text,
    link,
    from,
    at: Date.now(),
    read: false,
    demo,
  });
}

export function toggleFollowEdge(db: AprovaDb, a: string, b: string): FollowActionResult {
  if (a === b) {
    return "unfollowed";
  }
  if (isBlocked(db, a, b)) {
    return "blocked";
  }
  const idx = db.follows.findIndex((f) => f.a === a && f.b === b);
  if (idx >= 0) {
    db.follows.splice(idx, 1);
    return "unfollowed";
  }
  const reqIdx = db.followRequests.findIndex((r) => r.from === a && r.to === b);
  if (reqIdx >= 0) {
    db.followRequests.splice(reqIdx, 1);
    return "cancelled";
  }
  const target = getUser(db, b);
  if (target === undefined || target.privacy.profile === "private") {
    return "blocked";
  }
  if (target.privacy.profile === "followers") {
    db.followRequests.push({ from: a, to: b, at: Date.now() });
    const actor = getUser(db, a);
    if (actor !== undefined) {
      pushNotify(
        db,
        b,
        "follow_request",
        `${actor.name} pediu para seguir você.`,
        profileHref(actor),
        a,
      );
    }
    return "requested";
  }
  db.follows.push({ a, b, at: Date.now() });
  const actor = getUser(db, a);
  if (actor !== undefined) {
    pushNotify(
      db,
      b,
      "follow",
      `${actor.name} começou a seguir você.`,
      profileHref(actor),
      a,
    );
  }
  return "followed";
}

export function approveFollowRequest(db: AprovaDb, ownerId: string, requesterId: string): boolean {
  const idx = db.followRequests.findIndex((r) => r.from === requesterId && r.to === ownerId);
  if (idx < 0) {
    return false;
  }
  db.followRequests.splice(idx, 1);
  if (isBlocked(db, ownerId, requesterId)) {
    return false;
  }
  if (!isFollowing(db, requesterId, ownerId)) {
    db.follows.push({ a: requesterId, b: ownerId, at: Date.now() });
  }
  const owner = getUser(db, ownerId);
  if (owner !== undefined) {
    pushNotify(
      db,
      requesterId,
      "follow",
      `${owner.name} aceitou seu pedido para seguir.`,
      profileHref(owner),
      ownerId,
    );
  }
  return true;
}

export function rejectFollowRequest(db: AprovaDb, ownerId: string, requesterId: string): boolean {
  const idx = db.followRequests.findIndex((r) => r.from === requesterId && r.to === ownerId);
  if (idx < 0) {
    return false;
  }
  db.followRequests.splice(idx, 1);
  return true;
}

export function blockUser(db: AprovaDb, blockerId: string, targetId: string): void {
  if (blockerId === targetId) {
    return;
  }
  if (!hasBlocked(db, blockerId, targetId)) {
    db.blocks.push({ a: blockerId, b: targetId, at: Date.now() });
  }
  db.follows = db.follows.filter(
    (f) => !((f.a === blockerId && f.b === targetId) || (f.a === targetId && f.b === blockerId)),
  );
  db.followRequests = db.followRequests.filter(
    (r) => !((r.from === blockerId && r.to === targetId) || (r.from === targetId && r.to === blockerId)),
  );
  db.mutes = db.mutes.filter((m) => !(m.a === blockerId && m.b === targetId));
}

export function unblockUser(db: AprovaDb, blockerId: string, targetId: string): void {
  db.blocks = db.blocks.filter((x) => !(x.a === blockerId && x.b === targetId));
}

export function toggleMuteUser(db: AprovaDb, muterId: string, targetId: string): boolean {
  if (muterId === targetId) {
    return false;
  }
  const idx = db.mutes.findIndex((m) => m.a === muterId && m.b === targetId);
  if (idx >= 0) {
    db.mutes.splice(idx, 1);
    return false;
  }
  db.mutes.push({ a: muterId, b: targetId, at: Date.now() });
  return true;
}

export function reportContent(
  db: AprovaDb,
  input: {
    reporterId: string;
    targetKind: ReportTargetKind;
    targetId: string;
    targetUserId: string;
    reason: ReportReason;
    note: string;
  },
): void {
  db.reports.push({
    id: uid("rep"),
    reporterId: input.reporterId,
    targetKind: input.targetKind,
    targetId: input.targetId,
    targetUserId: input.targetUserId,
    reason: input.reason,
    note: input.note.trim().slice(0, 300),
    at: Date.now(),
  });
}

export async function hashPassword(
  pw: string,
  salt: string,
  iterations = PBKDF2_ITERATIONS,
): Promise<string> {
  try {
    if (globalThis.crypto?.subtle !== undefined) {
      const encoder = new TextEncoder();
      const key = await globalThis.crypto.subtle.importKey(
        "raw",
        encoder.encode(pw),
        "PBKDF2",
        false,
        ["deriveBits"],
      );
      const bits = await globalThis.crypto.subtle.deriveBits(
        {
          name: "PBKDF2",
          salt: encoder.encode(salt),
          iterations,
          hash: "SHA-256",
        },
        key,
        256,
      );
      return Array.from(new Uint8Array(bits), (b) => b.toString(16).padStart(2, "0")).join("");
    }
  } catch {
    // fallback below
  }
  return `weak-${hashStr(salt + pw).toString(16)}`;
}

export async function verifyPassword(
  pw: string,
  user: User,
): Promise<{ ok: boolean; needsUpgrade: boolean }> {
  if (user.pw === undefined || user.salt === undefined) {
    return { ok: false, needsUpgrade: false };
  }
  const iter = user.pwIter ?? LEGACY_PBKDF2_ITERATIONS;
  const hashed = await hashPassword(pw, user.salt, iter);
  if (hashed === user.pw) {
    return { ok: true, needsUpgrade: iter < PBKDF2_ITERATIONS };
  }
  if (iter !== LEGACY_PBKDF2_ITERATIONS) {
    const legacy = await hashPassword(pw, user.salt, LEGACY_PBKDF2_ITERATIONS);
    if (legacy === user.pw) {
      return { ok: true, needsUpgrade: true };
    }
  }
  return { ok: false, needsUpgrade: false };
}

export function validateEmail(v: string): string | null {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/u.test(v)
    ? null
    : "Informe um e-mail válido, como nome@exemplo.com.";
}

export function validateUsername(v: string): string | null {
  return /^[a-z0-9._]{3,20}$/u.test(v)
    ? null
    : "Use de 3 a 20 caracteres: letras minúsculas, números, ponto ou sublinhado.";
}

export function validatePassword(v: string): string | null {
  return v.length >= 8 && /[A-Za-z]/u.test(v) && /\d/u.test(v)
    ? null
    : "A senha precisa ter 8 ou mais caracteres, com letras e números.";
}

export function validateName(v: string): string | null {
  const len = v.trim().length;
  return len >= 2 && len <= 50 ? null : "Informe seu nome (2 a 50 caracteres).";
}

export function createUserBase(input: {
  name: string;
  username: string;
  email: string;
  demo?: boolean;
}): User {
  return {
    id: uid("u"),
    name: input.name,
    username: input.username,
    email: input.email.toLowerCase(),
    bio: "",
    avatar: "",
    favorites: [],
    createdAt: Date.now(),
    demo: input.demo === true,
    level: 1,
    badges: [],
    goals: { dailyMin: 120, weeklyMin: 840 },
    goalLog: [{ from: dayKey(), daily: 120, weekly: 840 }],
    enemDate: null,
    enemName: "ENEM",
    privacy: {
      profile: "public",
      showStats: true,
      showFollowLists: true,
      defaultVisibility: "private",
    },
    settings: {
      theme: "system",
      notif: { social: true, answers: true, system: true },
    },
  };
}

export function recordsOf(db: AprovaDb, userId: string): Array<StudyRecord> {
  return db.records.filter((r) => r.userId === userId);
}

export function dayMap(
  db: AprovaDb,
  userId: string,
): Map<string, { sec: number; q: number; n: number }> {
  const map = new Map<string, { sec: number; q: number; n: number }>();
  for (const r of recordsOf(db, userId)) {
    const k = dayKey(r.createdAt);
    const entry = map.get(k) ?? { sec: 0, q: 0, n: 0 };
    entry.sec += r.seconds;
    entry.q += r.questions;
    entry.n += 1;
    map.set(k, entry);
  }
  return map;
}

export interface RangeStats {
  sec: number;
  n: number;
  q: number;
  recs: Array<StudyRecord>;
}

export function rangeStats(
  db: AprovaDb,
  userId: string,
  from: Date,
  to: Date,
): RangeStats {
  const a = startOfDay(from).getTime();
  const b = startOfDay(to).getTime() + 86_400_000;
  const recs = recordsOf(db, userId).filter((r) => r.createdAt >= a && r.createdAt < b);
  let sec = 0;
  let q = 0;
  for (const r of recs) {
    sec += r.seconds;
    q += r.questions;
  }
  return { sec, n: recs.length, q, recs };
}

export function totalStats(db: AprovaDb, userId: string): RangeStats {
  return rangeStats(db, userId, new Date(2000, 0, 1), new Date());
}

export function daySeries(
  db: AprovaDb,
  userId: string,
  from: Date,
  to: Date,
): Array<{ key: string; date: Date; sec: number }> {
  const m = dayMap(db, userId);
  const out: Array<{ key: string; date: Date; sec: number }> = [];
  for (let d = startOfDay(from); d <= to; d = addDays(d, 1)) {
    const k = dayKey(d);
    out.push({ key: k, date: new Date(d), sec: m.get(k)?.sec ?? 0 });
  }
  return out;
}

export function bySubjectStats(
  db: AprovaDb,
  userId: string,
  from: Date,
  to: Date,
): Record<SubjectId, number> {
  const out: Record<SubjectId, number> = { mat: 0, red: 0, cn: 0, lin: 0, hum: 0 };
  for (const r of rangeStats(db, userId, from, to).recs) {
    out[r.subject] += r.seconds;
  }
  return out;
}

export interface StreakStats {
  current: number;
  best: number;
  studiedToday: boolean;
}

export function computeStreak(
  db: AprovaDb,
  userId: string,
): StreakStats {
  const m = dayMap(db, userId);
  const today = startOfDay(new Date());
  const studiedToday = m.has(dayKey(today));
  let cursor = studiedToday ? today : addDays(today, -1);
  let current = 0;
  while (m.has(dayKey(cursor))) {
    current += 1;
    cursor = addDays(cursor, -1);
  }
  const keys = Array.from(m.keys()).toSorted();
  let best = 0;
  let run = 0;
  let prev: Date | null = null;
  for (const k of keys) {
    const dt = parseDay(k);
    if (prev !== null && Math.round((dt.getTime() - prev.getTime()) / 86_400_000) === 1) {
      run += 1;
    } else {
      run = 1;
    }
    if (run > best) {
      best = run;
    }
    prev = dt;
  }
  return { current, best: Math.max(best, current), studiedToday };
}

export function goalAt(user: User, key: string): GoalLogEntry {
  let g = user.goalLog[0] ?? { from: key, daily: user.goals.dailyMin, weekly: user.goals.weeklyMin };
  for (const entry of user.goalLog) {
    if (entry.from <= key) {
      g = entry;
    }
  }
  return g;
}

const LEVEL_NAMES = [
  "Iniciante",
  "Dedicado",
  "Constante",
  "Focado",
  "Estrategista",
  "Mentor",
  "Mestre",
];

export function addXp(
  db: AprovaDb,
  userId: string,
  type: string,
  xp: number,
  label: string,
  ref = "",
  at = Date.now(),
): void {
  db.xp.push({ id: uid("x"), userId, type, xp, label, ref, at });
}

export function totalXp(db: AprovaDb, userId: string, since = 0, until = Infinity): number {
  let sum = 0;
  for (const e of db.xp) {
    if (e.userId === userId && e.at >= since && e.at < until) {
      sum += e.xp;
    }
  }
  return sum;
}

export function computeLevel(total: number): LevelInfo {
  const level = Math.floor(Math.sqrt(Math.max(0, total) / 60)) + 1;
  const base = 60 * (level - 1) ** 2;
  const next = 60 * level ** 2;
  const name = level >= 10 ? "Lenda" : (LEVEL_NAMES[Math.min(level, 7) - 1] ?? "Iniciante");
  return {
    level,
    name,
    base,
    next,
    pct: Math.round(((total - base) / (next - base)) * 100),
    toNext: next - total,
  };
}

function dailyXpCapFor(type: string): number | undefined {
  if (type === "session") {
    return 100;
  }
  if (type === "answer") {
    return 60;
  }
  if (type === "solution") {
    return 120;
  }
  if (type === "material") {
    return 60;
  }
  return undefined;
}

export function maxAllowedMinutesForMeasured(measuredSeconds: number): number {
  const measuredMin = Math.max(1, Math.round(measuredSeconds / 60));
  const margin = Math.max(5, Math.round(measuredMin * 0.1));
  return Math.min(960, measuredMin + margin);
}

export function splitRecordByMidnight(
  rec: StudyRecord,
  startedAt: number,
  endedAt: number,
): Array<StudyRecord> {
  if (endedAt <= startedAt || dayKey(startedAt) === dayKey(endedAt)) {
    return [rec];
  }
  const segments: Array<{ start: number; end: number }> = [];
  let cursor = startedAt;
  while (cursor < endedAt && segments.length < 7) {
    const nextMidnight = addDays(startOfDay(cursor), 1).getTime();
    const segEnd = Math.min(endedAt, nextMidnight);
    if (segEnd > cursor) {
      segments.push({ start: cursor, end: segEnd });
    }
    cursor = segEnd;
  }
  if (segments.length <= 1) {
    return [rec];
  }
  const totalSpan = segments.reduce((sum, s) => sum + (s.end - s.start), 0);
  let remSec = rec.seconds;
  let remQ = rec.questions;
  const out: Array<StudyRecord> = [];
  segments.forEach((seg, idx) => {
    const isLast = idx === segments.length - 1;
    const ratio = totalSpan > 0 ? (seg.end - seg.start) / totalSpan : 1 / segments.length;
    const segSec = isLast ? Math.max(60, remSec) : Math.max(60, Math.round(rec.seconds * ratio));
    const segQ = isLast ? Math.max(0, remQ) : Math.round(rec.questions * ratio);
    remSec = Math.max(0, remSec - segSec);
    remQ = Math.max(0, remQ - segQ);
    const createdAt = isLast ? endedAt : seg.end - 1000;
    out.push({
      ...rec,
      id: idx === 0 ? rec.id : uid("r"),
      seconds: segSec,
      questions: segQ,
      createdAt,
      likes: [],
      comments: [],
    });
  });
  return out;
}

export function grantXp(
  db: AprovaDb,
  userId: string,
  type: string,
  xp: number,
  label: string,
  ref = "",
  at = Date.now(),
): boolean {
  if (ref !== "" && db.xp.some((e) => e.userId === userId && e.ref === ref)) {
    return false;
  }
  const cap = dailyXpCapFor(type);
  let award = xp;
  if (cap !== undefined) {
    const k = dayKey(at);
    let usedToday = 0;
    for (const e of db.xp) {
      if (e.userId === userId && e.type === type && dayKey(e.at) === k) {
        usedToday += e.xp;
      }
    }
    const remaining = cap - usedToday;
    if (remaining <= 0) {
      return false;
    }
    award = Math.min(award, remaining);
  }
  const before = computeLevel(totalXp(db, userId)).level;
  addXp(db, userId, type, award, label, ref, at);
  const after = computeLevel(totalXp(db, userId));
  if (after.level > before) {
    pushNotify(
      db,
      userId,
      "xp",
      `Você subiu para o nível ${String(after.level)} — ${after.name}!`,
      "#ranking",
    );
  }
  return true;
}

export const ACHIEVEMENTS: ReadonlyArray<AchievementDef> = [
  { id: "first", name: "Primeiro passo", desc: "Registre sua primeira sessão de estudo.", icon: "play", test: (c) => c.sessions >= 1 },
  { id: "s7", name: "Semana firme", desc: "7 dias seguidos estudando.", icon: "flame", test: (c) => c.best >= 7 },
  { id: "s30", name: "Mês de ferro", desc: "30 dias seguidos estudando.", icon: "flame", test: (c) => c.best >= 30 },
  { id: "h50", name: "50 horas", desc: "Acumule 50 horas de estudo.", icon: "clock", test: (c) => c.hours >= 50 },
  { id: "h100", name: "100 horas", desc: "Acumule 100 horas de estudo.", icon: "clock", test: (c) => c.hours >= 100 },
  { id: "q500", name: "500 questões", desc: "Resolva 500 questões.", icon: "check", test: (c) => c.questions >= 500 },
  { id: "q1000", name: "1.000 questões", desc: "Resolva 1.000 questões.", icon: "target", test: (c) => c.questions >= 1000 },
  { id: "helper", name: "Colega prestativo", desc: "Responda 5 dúvidas de outros estudantes.", icon: "help", test: (c) => c.answers >= 5 },
  { id: "solver", name: "Solucionador", desc: "Tenha 3 respostas marcadas como solução.", icon: "award", test: (c) => c.solutions >= 3 },
  { id: "author", name: "Autor da biblioteca", desc: "Publique 3 materiais.", icon: "book", test: (c) => c.materials >= 3 },
  { id: "diary", name: "Diário aberto", desc: "Publique 10 registros de estudo.", icon: "camera", test: (c) => c.posts >= 10 },
  { id: "known", name: "Referência", desc: "Tenha 5 seguidores.", icon: "users", test: (c) => c.followers >= 5 },
];

export function achievementContext(db: AprovaDb, userId: string): AchievementContext {
  const t = totalStats(db, userId);
  const st = computeStreak(db, userId);
  let answers = 0;
  let solutions = 0;
  for (const q of db.questions) {
    for (const a of q.answers) {
      if (a.userId === userId) {
        answers += 1;
        if (a.id === q.solution) {
          solutions += 1;
        }
      }
    }
  }
  return {
    sessions: t.n,
    hours: t.sec / 3600,
    questions: t.q,
    best: st.best,
    streak: st.current,
    posts: db.records.filter((r) => r.userId === userId && r.visibility === "public").length,
    answers,
    solutions,
    materials: db.materials.filter((m) => m.userId === userId).length,
    followers: getFollowers(db, userId).length,
  };
}

export function checkAchievements(db: AprovaDb, userId: string): void {
  const u = getUser(db, userId);
  if (u === undefined) {
    return;
  }
  const ctx = achievementContext(db, userId);
  for (const badge of ACHIEVEMENTS) {
    if (badge.test(ctx) && !u.badges.some((x) => x.id === badge.id)) {
      u.badges.push({ id: badge.id, at: Date.now() });
      pushNotify(db, userId, "xp", `Nova conquista: ${badge.name}.`, "#ranking");
    }
  }
}

interface ChallengeDef {
  id: string;
  title: string;
  target: number;
  xp: number;
  metric: (db: AprovaDb, uid: string, a: Date, b: Date) => number;
}

const CHALLENGES: ReadonlyArray<ChallengeDef> = [
  {
    id: "days5",
    title: "Estude em 5 dias diferentes",
    target: 5,
    xp: 60,
    metric: (db, userId, a, b) =>
      new Set(rangeStats(db, userId, a, b).recs.map((r) => dayKey(r.createdAt))).size,
  },
  {
    id: "ans3",
    title: "Responda 3 dúvidas de colegas",
    target: 3,
    xp: 50,
    metric: (db, userId, a, b) => {
      const start = a.getTime();
      const end = b.getTime() + 86_400_000;
      let count = 0;
      for (const q of db.questions) {
        for (const ans of q.answers) {
          if (ans.userId === userId && ans.at >= start && ans.at < end) {
            count += 1;
          }
        }
      }
      return count;
    },
  },
  {
    id: "q60",
    title: "Resolva 60 questões",
    target: 60,
    xp: 40,
    metric: (db, userId, a, b) => rangeStats(db, userId, a, b).q,
  },
  {
    id: "mat1",
    title: "Publique 1 material na biblioteca",
    target: 1,
    xp: 40,
    metric: (db, userId, a, b) => {
      const start = a.getTime();
      const end = b.getTime() + 86_400_000;
      return db.materials.filter(
        (m) => m.userId === userId && m.createdAt >= start && m.createdAt < end,
      ).length;
    },
  },
  {
    id: "pub2",
    title: "Compartilhe 2 registros de estudo",
    target: 2,
    xp: 30,
    metric: (db, userId, a, b) =>
      rangeStats(db, userId, a, b).recs.filter((r) => r.visibility === "public").length,
  },
];

export function getChallengeStates(db: AprovaDb, userId: string): Array<ChallengeState> {
  const a = weekStart();
  const b = addDays(a, 6);
  const wk = dayKey(a);
  return CHALLENGES.map((c) => {
    const value = Math.min(c.target, c.metric(db, userId, a, b));
    const claimed = db.claims.some((x) => x.uid === userId && x.id === c.id && x.week === wk);
    return {
      id: c.id,
      title: c.title,
      target: c.target,
      xp: c.xp,
      value,
      done: value >= c.target,
      claimed,
    };
  });
}

function streakBonusFor(days: number): number | undefined {
  if (days === 7) {
    return 50;
  }
  if (days === 14) {
    return 100;
  }
  if (days === 30) {
    return 250;
  }
  if (days === 60) {
    return 400;
  }
  if (days === 100) {
    return 600;
  }
  return undefined;
}

export function onRecordSaved(db: AprovaDb, rec: StudyRecord): number {
  const userId = rec.userId;
  const user = getUser(db, userId);
  if (user === undefined) {
    return 0;
  }
  const key = dayKey(rec.createdAt);
  const mins = rec.seconds / 60;
  const sessionsToday = db.xp.filter(
    (e) => e.userId === userId && e.type === "session" && dayKey(e.at) === key,
  ).length;
  let gained = 0;
  if (sessionsToday < 3) {
    const rawXp = 20 + Math.min(12, Math.floor(mins / 10)) + Math.min(10, Math.floor(rec.questions / 5));
    const x = rec.manual === true ? Math.max(5, Math.floor(rawXp * 0.5)) : rawXp;
    const label = rec.manual === true ? "Sessão manual registrada" : "Sessão de estudo registrada";
    const beforeXp = totalXp(db, userId);
    if (grantXp(db, userId, "session", x, label, `rec-${rec.id}`, rec.createdAt)) {
      gained += totalXp(db, userId) - beforeXp;
    }
  }
  const firstToday = recordsOf(db, userId).filter((r) => dayKey(r.createdAt) === key).length === 1;
  if (firstToday) {
    if (grantXp(db, userId, "daily", 10, "Constância: estudou hoje", `daily-${key}`, rec.createdAt)) {
      gained += 10;
    }
    const st = computeStreak(db, userId).current;
    const bonus = streakBonusFor(st);
    if (
      bonus !== undefined &&
      grantXp(
        db,
        userId,
        "streak",
        bonus,
        `Sequência de ${String(st)} dias`,
        `streak-${String(st)}-${key}`,
        rec.createdAt,
      )
    ) {
      gained += bonus;
      pushNotify(
        db,
        userId,
        "xp",
        `Sequência de ${String(st)} dias! +${String(bonus)} XP.`,
        "#ranking",
      );
    }
  }
  const dayMins = rangeStats(db, userId, new Date(rec.createdAt), new Date(rec.createdAt)).sec / 60;
  const g = goalAt(user, key);
  if (dayMins >= g.daily && grantXp(db, userId, "goal", 15, "Meta diária cumprida", `goal-d-${key}`, rec.createdAt)) {
    gained += 15;
    pushNotify(db, userId, "system", "Meta diária cumprida! +15 XP.", "#inicio");
  }
  const ws = weekStart(rec.createdAt);
  const weekMins = rangeStats(db, userId, ws, addDays(ws, 6)).sec / 60;
  if (
    weekMins >= g.weekly &&
    grantXp(db, userId, "goal", 50, "Meta semanal cumprida", `goal-w-${dayKey(ws)}`, rec.createdAt)
  ) {
    gained += 50;
    pushNotify(db, userId, "system", "Meta semanal cumprida! +50 XP.", "#inicio");
  }
  checkAchievements(db, userId);
  return gained;
}

export function deleteStudyRecord(db: AprovaDb, recordId: string): boolean {
  const rec = db.records.find((r) => r.id === recordId);
  if (rec === undefined) {
    return false;
  }
  const userId = rec.userId;
  const key = dayKey(rec.createdAt);
  const ws = weekStart(rec.createdAt);
  const wk = dayKey(ws);
  db.records = db.records.filter((r) => r.id !== recordId);
  db.xp = db.xp.filter((e) => !(e.userId === userId && e.ref === `rec-${recordId}`));
  const remainingToday = recordsOf(db, userId).filter((r) => dayKey(r.createdAt) === key);
  if (remainingToday.length === 0) {
    db.xp = db.xp.filter((e) => !(e.userId === userId && e.ref === `daily-${key}`));
  }
  const user = getUser(db, userId);
  if (user !== undefined) {
    const g = goalAt(user, key);
    const dayMins = rangeStats(db, userId, new Date(rec.createdAt), new Date(rec.createdAt)).sec / 60;
    if (dayMins < g.daily) {
      db.xp = db.xp.filter((e) => !(e.userId === userId && e.ref === `goal-d-${key}`));
    }
    const weekMins = rangeStats(db, userId, ws, addDays(ws, 6)).sec / 60;
    if (weekMins < g.weekly) {
      db.xp = db.xp.filter((e) => !(e.userId === userId && e.ref === `goal-w-${wk}`));
    }
  }
  return true;
}

export function deleteUserAccount(db: AprovaDb, userId: string): void {
  db.users = db.users.filter((u) => u.id !== userId);
  db.records = db.records.filter((r) => r.userId !== userId);
  db.questions = db.questions.filter((q) => q.userId !== userId);
  db.materials = db.materials.filter((m) => m.userId !== userId);
  db.recs = db.recs.filter((r) => r.userId !== userId);
  db.follows = db.follows.filter((x) => x.a !== userId && x.b !== userId);
  db.followRequests = db.followRequests.filter((x) => x.from !== userId && x.to !== userId);
  db.blocks = db.blocks.filter((x) => x.a !== userId && x.b !== userId);
  db.mutes = db.mutes.filter((x) => x.a !== userId && x.b !== userId);
  db.reports = db.reports.filter((x) => x.reporterId !== userId && x.targetUserId !== userId);
  db.notifs = db.notifs.filter((n) => n.to !== userId && n.from !== userId);
  db.xp = db.xp.filter((x) => x.userId !== userId);
  db.claims = db.claims.filter((x) => x.uid !== userId);
  for (const r of db.records) {
    r.likes = r.likes.filter((x) => x !== userId);
    r.comments = r.comments.filter((c) => c.userId !== userId);
  }
  for (const m of db.materials) {
    m.saves = m.saves.filter((x) => x !== userId);
  }
  for (const q of db.questions) {
    q.answers = q.answers.filter((a) => a.userId !== userId);
    for (const a of q.answers) {
      a.likes = a.likes.filter((x) => x !== userId);
    }
    if (q.solution !== null && !q.answers.some((a) => a.id === q.solution)) {
      q.solution = null;
    }
  }
}

export function getLeagueTier(level: number): LeagueTierInfo {
  if (level <= 2) {
    return { tier: "bronze", name: "Liga Bronze", minLevel: 1, maxLevel: 2 };
  }
  if (level <= 4) {
    return { tier: "prata", name: "Liga Prata", minLevel: 3, maxLevel: 4 };
  }
  if (level <= 6) {
    return { tier: "ouro", name: "Liga Ouro", minLevel: 5, maxLevel: 6 };
  }
  return { tier: "diamante", name: "Liga Diamante", minLevel: 7, maxLevel: null };
}

export function computeWeeklyLeague(
  db: AprovaDb,
  viewerId: string,
  now: Date = new Date(),
): LeagueStandings {
  const viewerLevel = computeLevel(totalXp(db, viewerId)).level;
  const info = getLeagueTier(viewerLevel);
  const ws = weekStart(now);
  const prevWs = addDays(ws, -7);
  const wsMs = ws.getTime();
  const prevWsMs = prevWs.getTime();

  const eligible = db.users.filter((u) => {
    if (u.id !== viewerId && (u.privacy.profile === "private" || isBlocked(db, viewerId, u.id))) {
      return false;
    }
    const lv = computeLevel(totalXp(db, u.id)).level;
    return getLeagueTier(lv).tier === info.tier;
  });

  const unsorted: Array<LeagueRow> = eligible.map((u) => {
    const weeklyXp = totalXp(db, u.id, wsMs);
    const prevWeeklyXp = totalXp(db, u.id, prevWsMs, wsMs);
    const evolution = weeklyXp - prevWeeklyXp;
    const streak = computeStreak(db, u.id).current;
    const level = computeLevel(totalXp(db, u.id)).level;
    return { user: u, weeklyXp, prevWeeklyXp, evolution, streak, level, zone: "stay" };
  });

  const sorted = unsorted.toSorted(
    (a, b) => b.evolution - a.evolution || b.weeklyXp - a.weeklyXp || b.streak - a.streak,
  );

  const n = sorted.length;
  const promoteCount = info.tier === "diamante" || n < 2 ? 0 : Math.max(1, Math.floor(n * 0.3));
  const relegateCount = info.tier === "bronze" || n < 4 ? 0 : Math.max(1, Math.floor(n * 0.2));

  for (let idx = 0; idx < sorted.length; idx += 1) {
    const row = sorted[idx];
    if (row === undefined) {
      continue;
    }
    if (idx < promoteCount) {
      row.zone = "promote";
    } else if (relegateCount > 0 && idx >= n - relegateCount) {
      row.zone = "relegate";
    }
  }
  const rows = sorted;

  const myRank = rows.findIndex((r) => r.user.id === viewerId);
  return {
    tier: info.tier,
    name: info.name,
    minLevel: info.minLevel,
    maxLevel: info.maxLevel,
    rows,
    myRank,
  };
}

const artCache = new Map<string, string>();

export function photoSrc(photo: string, subj?: SubjectId): string {
  if (photo === "") {
    return "";
  }
  if (!photo.startsWith("demo:")) {
    return photo;
  }
  const cached = artCache.get(photo);
  if (cached !== undefined) {
    return cached;
  }
  const parts = photo.split(":");
  const kind = parts[1] ?? "mat";
  const r = createRng(hashStr(photo));
  const col = getSubject(subj ?? kind).color;
  const tones: ReadonlyArray<readonly [string, string]> = [
    ["#E8EEFF", "#C6D4FF"],
    ["#F4FFC9", "#DDF37F"],
    ["#DDE6FF", "#B3C5FF"],
    ["#EEF9D6", "#D0E98A"],
    ["#E3F0FF", "#BBD7FF"],
  ];
  const pair = tones[Math.floor(r() * tones.length)] ?? ["#E8EEFF", "#C6D4FF"];
  const [c1, c2] = pair;
  let s = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 640 480'><defs><linearGradient id='g' x1='0' y1='0' x2='1' y2='1'><stop offset='0' stop-color='${c1}'/><stop offset='1' stop-color='${c2}'/></linearGradient></defs><rect width='640' height='480' fill='url(#g)'/>`;
  s += `<g transform='rotate(${(r() * 8 - 4).toFixed(1)} 320 250)'><rect x='118' y='62' width='410' height='370' rx='10' fill='#00000014' transform='translate(6 8)'/><rect x='110' y='50' width='410' height='370' rx='10' fill='#FFFDF8'/>`;
  for (let i = 0; i < 9; i += 1) {
    s += `<path d='M130 ${String(100 + i * 38)}H500' stroke='#D5DBEE' stroke-width='2'/>`;
  }
  s += `<path d='M160 60V410' stroke='#F0A9B8' stroke-width='2'/>`;
  if (kind === "mat") {
    s += `<path d='M210 340V120M180 310H480' stroke='#33385F' stroke-width='3' fill='none'/><path d='M200 150Q340 450 460 140' stroke='${col}' stroke-width='5' fill='none' stroke-linecap='round'/>`;
    s += `<path d='M190 118l20 0M470 305v10' stroke='#33385F' stroke-width='3'/>`;
  } else if (kind === "cn") {
    for (let i = 0; i < 4; i += 1) {
      const x = 220 + i * 70;
      const y = 200 + (i % 2) * 60;
      s += `<circle cx='${String(x)}' cy='${String(y)}' r='${String(16 + (i % 2) * 6)}' fill='none' stroke='${col}' stroke-width='4'/>`;
      if (i > 0) {
        s += `<path d='M${String(x - 52)} ${String(200 + ((i - 1) % 2) * 60)}L${String(x - 18)} ${String(y)}' stroke='#33385F' stroke-width='3'/>`;
      }
    }
  }
  for (let i = 0; i < 7; i += 1) {
    if ((kind === "mat" && i < 5) || (kind === "cn" && i > 1 && i < 6)) {
      continue;
    }
    let x = 175;
    const y = 94 + i * 38;
    let d = `M${String(x)} ${String(y)}`;
    const len = 200 + r() * 170;
    for (let k = 0; k < len / 14; k += 1) {
      x += 14;
      d += `Q${String(x - 7)} ${String(y - 8 - r() * 6)} ${String(x)} ${String(y)}`;
    }
    s += `<path d='${d}' stroke='#2B2F6B' stroke-opacity='.72' stroke-width='2.6' fill='none' stroke-linecap='round'/>`;
  }
  s += `</g><g transform='rotate(-32 520 330)'><rect x='470' y='318' width='150' height='16' rx='8' fill='#070E52'/><rect x='470' y='318' width='34' height='16' rx='8' fill='${col}'/></g><circle cx='560' cy='86' r='34' fill='#fff' fill-opacity='.7'/><circle cx='560' cy='86' r='22' fill='#6B4A3A'/></svg>`;
  const uri = `data:image/svg+xml;utf8,${encodeURIComponent(s)}`;
  artCache.set(photo, uri);
  return uri;
}

export interface ExportedUserData {
  exportedAt: string;
  user: Pick<
    User,
    | "id"
    | "name"
    | "username"
    | "email"
    | "bio"
    | "favorites"
    | "createdAt"
    | "goals"
    | "enemDate"
    | "enemName"
    | "privacy"
    | "settings"
    | "badges"
  > | null;
  records: Array<StudyRecord>;
  questions: AprovaDb["questions"];
  materials: AprovaDb["materials"];
  xp: AprovaDb["xp"];
}

export function exportUserData(db: AprovaDb, userId: string): ExportedUserData {
  const user = getUser(db, userId);
  const safeUser =
    user === undefined
      ? null
      : {
          id: user.id,
          name: user.name,
          username: user.username,
          email: user.email,
          bio: user.bio,
          favorites: user.favorites,
          createdAt: user.createdAt,
          goals: user.goals,
          enemDate: user.enemDate,
          enemName: user.enemName,
          privacy: user.privacy,
          settings: user.settings,
          badges: user.badges,
        };
  return {
    exportedAt: new Date().toISOString(),
    user: safeUser,
    records: recordsOf(db, userId),
    questions: db.questions.filter((q) => q.userId === userId),
    materials: db.materials.filter((m) => m.userId === userId),
    xp: db.xp.filter((e) => e.userId === userId),
  };
}

export function applyDomTheme(mode: ThemeMode): void {
  const root = document.documentElement;
  const resolved =
    mode === "dark" || (mode !== "light" && window.matchMedia("(prefers-color-scheme: dark)").matches)
      ? "dark"
      : "light";
  root.dataset["theme"] = resolved;
  root.dataset["themeMode"] = mode;
  lsSetJson(THEME_KEY, mode);
}

export function isDomDark(): boolean {
  const attr = document.documentElement.dataset["theme"];
  if (attr === "dark") {
    return true;
  }
  if (attr === "light") {
    return false;
  }
  return window.matchMedia("(prefers-color-scheme: dark)").matches;
}
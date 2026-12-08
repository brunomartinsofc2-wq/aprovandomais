export type SubjectId = "mat" | "red" | "cn" | "lin" | "hum";

export type Difficulty = "facil" | "media" | "dificil";

export type Visibility = "public" | "private";

export type ProfilePrivacy = "public" | "followers" | "private";

export type ThemeMode = "light" | "dark" | "system";

export type MaterialCategory =
  | "resumo"
  | "mapa"
  | "flash"
  | "formula"
  | "anot"
  | "questoes"
  | "revisao";

export type StudyMode = "free" | "pomodoro" | "custom";

export type SoundId = "lofi" | "instr" | "rain" | "forest" | "white" | "cafe" | "nature";

export type NotifType =
  | "like"
  | "comment"
  | "follow"
  | "follow_request"
  | "answer"
  | "solution"
  | "system"
  | "xp";

export type RouteName =
  | "entrar"
  | "cadastro"
  | "recuperar"
  | "privacidade"
  | "inicio"
  | "estudar"
  | "comunidade"
  | "mensagens"
  | "post"
  | "duvidas"
  | "duvida"
  | "biblioteca"
  | "ranking"
  | "perfil"
  | "busca"
  | "configuracoes";

export interface ParsedRoute {
  name: RouteName | null;
  arg: string;
}

export interface SubjectInfo {
  id: SubjectId;
  name: string;
  short: string;
  color: string;
  topics: ReadonlyArray<string>;
}

export interface UserGoals {
  dailyMin: number;
  weeklyMin: number;
}

export interface GoalLogEntry {
  from: string;
  daily: number;
  weekly: number;
}

export interface UserPrivacy {
  profile: ProfilePrivacy;
  showStats: boolean;
  showFollowLists: boolean;
  defaultVisibility: Visibility;
}

export interface UserNotifSettings {
  social: boolean;
  answers: boolean;
  system: boolean;
}

export interface UserSettings {
  theme: ThemeMode;
  notif: UserNotifSettings;
}

export interface UserBadge {
  id: string;
  at: number;
}

export interface PasswordResetToken {
  code: string;
  exp: number;
  tries: number;
}

export interface User {
  id: string;
  name: string;
  username: string;
  email: string;
  bio: string;
  avatar: string;
  favorites: Array<SubjectId>;
  createdAt: number;
  demo: boolean;
  level: number;
  badges: Array<UserBadge>;
  goals: UserGoals;
  goalLog: Array<GoalLogEntry>;
  enemDate: string | null;
  enemName: string;
  privacy: UserPrivacy;
  settings: UserSettings;
  /** Selo de agradecimento, marcado pela própria pessoa depois de um PIX. O app não confirma o pagamento. */
  supporter?: boolean;
  salt?: string;
  pw?: string;
  pwIter?: number;
  reset?: PasswordResetToken;
}

export interface RecordComment {
  id: string;
  userId: string;
  text: string;
  at: number;
}

export interface StudyRecord {
  id: string;
  userId: string;
  subject: SubjectId;
  topic: string;
  seconds: number;
  questions: number;
  difficulty: Difficulty;
  summary: string;
  notes: string;
  photo: string;
  visibility: Visibility;
  createdAt: number;
  editedAt?: number;
  likes: Array<string>;
  comments: Array<RecordComment>;
  shares: number;
  demo: boolean;
  manual?: boolean;
  measuredSeconds?: number;
}

export interface FollowEdge {
  a: string;
  b: string;
  at: number;
}

export interface FollowRequest {
  from: string;
  to: string;
  at: number;
}

export interface BlockEdge {
  a: string;
  b: string;
  at: number;
}

export interface MuteEdge {
  a: string;
  b: string;
  at: number;
}

export type ReportTargetKind = "post" | "comment" | "question" | "answer" | "profile";

export type ReportReason = "spam" | "ofensa" | "improprio" | "fraude" | "outro";

export interface ReportItem {
  id: string;
  reporterId: string;
  targetKind: ReportTargetKind;
  targetId: string;
  targetUserId: string;
  reason: ReportReason;
  note: string;
  at: number;
}

export type FollowActionResult = "followed" | "unfollowed" | "requested" | "cancelled" | "blocked";

export type LeagueTierId = "bronze" | "prata" | "ouro" | "diamante";

export interface LeagueTierInfo {
  tier: LeagueTierId;
  name: string;
  minLevel: number;
  maxLevel: number | null;
}

export interface LeagueRow {
  user: User;
  weeklyXp: number;
  prevWeeklyXp: number;
  evolution: number;
  streak: number;
  level: number;
  zone: "promote" | "relegate" | "stay";
}

export interface LeagueStandings {
  tier: LeagueTierId;
  name: string;
  minLevel: number;
  maxLevel: number | null;
  rows: Array<LeagueRow>;
  myRank: number;
}

export interface QuestionAnswer {
  id: string;
  userId: string;
  text: string;
  at: number;
  likes: Array<string>;
}

export interface QuestionItem {
  id: string;
  userId: string;
  subject: SubjectId;
  topic: string;
  text: string;
  photo: string;
  createdAt: number;
  answers: Array<QuestionAnswer>;
  solution: string | null;
  demo: boolean;
}

export interface MaterialItem {
  id: string;
  userId: string;
  category: MaterialCategory;
  subject: SubjectId;
  topic: string;
  title: string;
  description: string;
  content: string;
  keywords: Array<string>;
  image?: string;
  createdAt: number;
  saves: Array<string>;
  demo: boolean;
}

export interface RecommendationItem {
  id: string;
  userId: string;
  materialId: string;
  text: string;
  createdAt: number;
  demo?: boolean;
}

export interface NotificationItem {
  id: string;
  to: string;
  type: NotifType;
  text: string;
  link: string;
  from: string | null;
  at: number;
  read: boolean;
  demo?: boolean;
}

export interface XpEvent {
  id: string;
  userId: string;
  type: string;
  xp: number;
  label: string;
  ref: string;
  at: number;
}

export interface ChallengeClaim {
  uid: string;
  id: string;
  week: string;
}

export interface AprovaDb {
  version: number;
  users: Array<User>;
  records: Array<StudyRecord>;
  follows: Array<FollowEdge>;
  followRequests: Array<FollowRequest>;
  blocks: Array<BlockEdge>;
  mutes: Array<MuteEdge>;
  reports: Array<ReportItem>;
  questions: Array<QuestionItem>;
  materials: Array<MaterialItem>;
  recs: Array<RecommendationItem>;
  notifs: Array<NotificationItem>;
  xp: Array<XpEvent>;
  claims: Array<ChallengeClaim>;
}

export interface TimerState {
  mode: StudyMode;
  subject: SubjectId;
  topic: string;
  focusMin: number;
  breakMin: number;
  longMin: number;
  cycles: number;
  phase: "focus" | "break";
  phaseMs: number;
  studiedMs: number;
  resumedAt: number | null;
  cycle: number;
  startedAt: number;
  lastBeat: number;
  recovered?: boolean;
}

export interface PendingSession {
  seconds: number;
  subject: SubjectId;
  topic: string;
  mode: StudyMode;
  startedAt: number;
  endedAt: number;
}

export interface StudyConfig {
  mode: StudyMode;
  subject: SubjectId | "";
  topic: string;
  focusMin: number;
  breakMin: number;
  longMin: number;
  cycles: number;
}

export interface LevelInfo {
  level: number;
  name: string;
  base: number;
  next: number;
  pct: number;
  toNext: number;
}

export interface AchievementDef {
  id: string;
  name: string;
  desc: string;
  icon: string;
  test: (ctx: AchievementContext) => boolean;
}

export interface AchievementContext {
  sessions: number;
  hours: number;
  questions: number;
  best: number;
  streak: number;
  posts: number;
  answers: number;
  solutions: number;
  materials: number;
  followers: number;
}

export interface ChallengeState {
  id: string;
  title: string;
  target: number;
  xp: number;
  value: number;
  done: boolean;
  claimed: boolean;
}

export interface AudioPrefs {
  master: number;
  vol: Partial<Record<SoundId, number>>;
}
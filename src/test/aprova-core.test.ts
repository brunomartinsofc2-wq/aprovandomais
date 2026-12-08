import { describe, expect, it } from "vitest";

import {
  AUTH_KEY,
  LEGACY_PBKDF2_ITERATIONS,
  PBKDF2_ITERATIONS,
  approveFollowRequest,
  blockUser,
  canDiscoverUser,
  canSeeFollowLists,
  canSeeProfile,
  canSeeRecord,
  clearAuthId,
  computeLevel,
  computeWeeklyLeague,
  createUserBase,
  deleteStudyRecord,
  deleteUserAccount,
  emptyDb,
  grantXp,
  hashPassword,
  hasPendingFollowRequest,
  isBlocked,
  isMuted,
  maxAllowedMinutesForMeasured,
  onRecordSaved,
  pushNotify,
  readAuthId,
  rejectFollowRequest,
  splitRecordByMidnight,
  toggleFollowEdge,
  toggleMuteUser,
  writeAuthId,
  totalXp,
  validateEmail,
  validatePassword,
  validateUsername,
  verifyPassword,
} from "@/aprova/core";
import { createSeedDb } from "@/aprova/seed";

describe("APROVA core business rules", () => {
  it("computes levels and XP thresholds consistently", () => {
    expect(computeLevel(0)).toMatchObject({ level: 1, name: "Iniciante", toNext: 60 });
    expect(computeLevel(60)).toMatchObject({ level: 2, name: "Dedicado" });
    expect(computeLevel(60 * 9 * 9)).toMatchObject({ level: 10, name: "Lenda" });
  });

  it("enforces profile and record privacy boundaries", () => {
    const db = emptyDb();
    const owner = createUserBase({ name: "Gabriel", username: "gab", email: "g@example.com" });
    const viewer = createUserBase({ name: "Lucas", username: "lucas", email: "l@example.com" });
    const privateOwner = createUserBase({ name: "Júlia", username: "ju", email: "j@example.com" });
    owner.privacy.profile = "followers";
    privateOwner.privacy.profile = "private";
    db.users.push(owner, viewer, privateOwner);

    expect(owner.privacy.defaultVisibility).toBe("private");
    expect(canDiscoverUser(db, viewer.id, privateOwner)).toBe(false);
    expect(canSeeFollowLists(db, viewer.id, privateOwner)).toBe(false);

    const publicRec = {
      id: "r1",
      userId: owner.id,
      subject: "mat" as const,
      topic: "Funções",
      seconds: 1800,
      questions: 10,
      difficulty: "media" as const,
      summary: "Resumo",
      notes: "",
      photo: "demo:mat:1",
      visibility: "public" as const,
      createdAt: Date.now(),
      likes: [],
      comments: [],
      shares: 0,
      demo: false,
    };
    const privateRec = { ...publicRec, id: "r2", visibility: "private" as const };

    expect(canSeeProfile(db, viewer.id, owner)).toBe(false);
    expect(canSeeRecord(db, viewer.id, publicRec)).toBe(false);
    expect(canSeeRecord(db, owner.id, privateRec)).toBe(true);

    expect(toggleFollowEdge(db, viewer.id, owner.id)).toBe("requested");
    expect(hasPendingFollowRequest(db, viewer.id, owner.id)).toBe(true);
    expect(db.notifs.find((n) => n.type === "follow_request")?.link).toBe(
      `#perfil-${viewer.id.replace("_", "-")}`,
    );
    expect(canSeeProfile(db, viewer.id, owner)).toBe(false);

    expect(rejectFollowRequest(db, owner.id, viewer.id)).toBe(true);
    expect(hasPendingFollowRequest(db, viewer.id, owner.id)).toBe(false);

    expect(toggleFollowEdge(db, viewer.id, owner.id)).toBe("requested");
    expect(approveFollowRequest(db, owner.id, viewer.id)).toBe(true);
    expect(canSeeProfile(db, viewer.id, owner)).toBe(true);
    expect(canSeeRecord(db, viewer.id, publicRec)).toBe(true);
    expect(canSeeRecord(db, viewer.id, privateRec)).toBe(false);
  });

  it("enforces bidirectional blocks, mutes, and deduplicates like notifications", () => {
    const db = emptyDb();
    const a = createUserBase({ name: "Ana", username: "ana", email: "a@example.com" });
    const b = createUserBase({ name: "Bruno", username: "bruno", email: "b@example.com" });
    db.users.push(a, b);

    expect(toggleFollowEdge(db, a.id, b.id)).toBe("followed");
    pushNotify(db, b.id, "like", "Ana curtiu", "#post-1", a.id);
    pushNotify(db, b.id, "like", "Ana curtiu", "#post-1", a.id);
    expect(db.notifs.filter((n) => n.type === "like").length).toBe(1);

    expect(toggleMuteUser(db, a.id, b.id)).toBe(true);
    expect(isMuted(db, a.id, b.id)).toBe(true);

    blockUser(db, a.id, b.id);
    expect(isBlocked(db, a.id, b.id)).toBe(true);
    expect(isBlocked(db, b.id, a.id)).toBe(true);
    expect(canSeeProfile(db, a.id, b)).toBe(false);
    expect(canSeeProfile(db, b.id, a)).toBe(false);
    expect(toggleFollowEdge(db, b.id, a.id)).toBe("blocked");
  });

  it("caps measured minutes, reduces manual XP, enforces daily XP caps, and cleans XP on delete", () => {
    expect(maxAllowedMinutesForMeasured(25 * 60)).toBe(30);
    expect(maxAllowedMinutesForMeasured(100 * 60)).toBe(110);

    const db = emptyDb();
    const user = createUserBase({ name: "Carlos", username: "carlos", email: "c@example.com" });
    db.users.push(user);

    const manualRec = {
      id: "r_man1",
      userId: user.id,
      subject: "mat" as const,
      topic: "Funções",
      seconds: 1800,
      questions: 10,
      difficulty: "media" as const,
      summary: "",
      notes: "",
      photo: "",
      visibility: "private" as const,
      createdAt: Date.now(),
      likes: [],
      comments: [],
      shares: 0,
      demo: false,
      manual: true,
    };
    db.records.push(manualRec);
    const manualGained = onRecordSaved(db, manualRec);
    // floor(25 * 0.5) = 12 manual session XP + 10 daily XP = 22
    expect(manualGained).toBe(22);

    expect(deleteStudyRecord(db, manualRec.id)).toBe(true);
    expect(totalXp(db, user.id)).toBe(0);

    // Daily cap for answer is 60 XP (4 answers x 15 = 60, 5th returns false)
    for (let i = 1; i <= 4; i += 1) {
      expect(grantXp(db, user.id, "answer", 15, "Resp", `a-${String(i)}`)).toBe(true);
    }
    expect(grantXp(db, user.id, "answer", 15, "Resp", "a-5")).toBe(false);
    expect(totalXp(db, user.id)).toBe(60);
  });

  it("splits sessions crossing midnight across calendar days", () => {
    const start = new Date(2026, 4, 10, 23, 30, 0).getTime();
    const end = new Date(2026, 4, 11, 0, 30, 0).getTime();
    const rec = {
      id: "r_mid",
      userId: "u1",
      subject: "mat" as const,
      topic: "Probabilidade",
      seconds: 3600,
      questions: 10,
      difficulty: "media" as const,
      summary: "",
      notes: "",
      photo: "",
      visibility: "private" as const,
      createdAt: end,
      likes: [],
      comments: [],
      shares: 0,
      demo: false,
    };
    const parts = splitRecordByMidnight(rec, start, end);
    expect(parts.length).toBe(2);
    expect((parts[0]?.seconds ?? 0) + (parts[1]?.seconds ?? 0)).toBe(3600);
    expect(new Date(parts[0]?.createdAt ?? 0).getDate()).toBe(10);
    expect(new Date(parts[1]?.createdAt ?? 0).getDate()).toBe(11);
  });

  it("cleans up orphan solutions, answer likes, and material saves when deleting an account", () => {
    const db = emptyDb();
    const author = createUserBase({ name: "Ana", username: "ana", email: "a@example.com" });
    const helper = createUserBase({ name: "Bia", username: "bia", email: "b@example.com" });
    db.users.push(author, helper);
    db.questions.push({
      id: "q1",
      userId: author.id,
      subject: "mat",
      topic: "Funções",
      text: "Como resolver?",
      photo: "",
      createdAt: Date.now(),
      answers: [{ id: "ans1", userId: helper.id, text: "Assim", at: Date.now(), likes: [helper.id] }],
      solution: "ans1",
      demo: false,
    });
    db.materials.push({
      id: "m1",
      userId: author.id,
      category: "resumo",
      subject: "mat",
      topic: "Funções",
      title: "Resumo",
      description: "Desc",
      content: "Conteúdo",
      keywords: [],
      createdAt: Date.now(),
      saves: [helper.id],
      demo: false,
    });

    deleteUserAccount(db, helper.id);
    expect(db.questions[0]?.answers.length).toBe(0);
    expect(db.questions[0]?.solution).toBeNull();
    expect(db.materials[0]?.saves.length).toBe(0);
  });

  it("computes weekly leagues grouped by level and ranked by weekly evolution", () => {
    const db = emptyDb();
    const u1 = createUserBase({ name: "Um", username: "u1", email: "u1@example.com" });
    const u2 = createUserBase({ name: "Dois", username: "u2", email: "u2@example.com" });
    db.users.push(u1, u2);
    const now = Date.now();
    // u1 earned 40 XP this week (evolution +40), u2 earned 10 XP this week (evolution +10)
    db.xp.push(
      { id: "x1", userId: u1.id, type: "session", xp: 40, label: "s", ref: "r1", at: now },
      { id: "x2", userId: u2.id, type: "session", xp: 10, label: "s", ref: "r2", at: now },
    );
    const league = computeWeeklyLeague(db, u1.id, new Date(now));
    expect(league.tier).toBe("bronze");
    expect(league.rows[0]?.user.id).toBe(u1.id);
    expect(league.rows[0]?.zone).toBe("promote");
  });

  it("verifies legacy 60k PBKDF2 hashes and flags them for 600k upgrade", async () => {
    const u = createUserBase({ name: "Teste", username: "teste", email: "t@example.com" });
    u.salt = "s1";
    u.pw = await hashPassword("aprova123", "s1", LEGACY_PBKDF2_ITERATIONS);
    const checkLegacy = await verifyPassword("aprova123", u);
    expect(checkLegacy).toEqual({ ok: true, needsUpgrade: true });

    u.pw = await hashPassword("aprova123", "s1", PBKDF2_ITERATIONS);
    u.pwIter = PBKDF2_ITERATIONS;
    const checkModern = await verifyPassword("aprova123", u);
    expect(checkModern).toEqual({ ok: true, needsUpgrade: false });
  });

  it("grants session, daily, and goal XP when saving a study record", () => {
    const db = emptyDb();
    const user = createUserBase({ name: "Ana", username: "ana", email: "ana@example.com" });
    user.goals = { dailyMin: 30, weeklyMin: 120 };
    user.goalLog = [{ from: "2020-01-01", daily: 30, weekly: 120 }];
    db.users.push(user);

    const rec = {
      id: "r_xp1",
      userId: user.id,
      subject: "cn" as const,
      topic: "Genética",
      seconds: 1800,
      questions: 10,
      difficulty: "media" as const,
      summary: "",
      notes: "",
      photo: "",
      visibility: "private" as const,
      createdAt: Date.now(),
      likes: [],
      comments: [],
      shares: 0,
      demo: false,
    };
    db.records.push(rec);
    const gained = onRecordSaved(db, rec);

    // 20 base + 3 (30min/10) + 2 (10q/5) = 25 session + 10 daily + 15 daily goal = 50 XP
    expect(gained).toBe(50);
    expect(totalXp(db, user.id)).toBe(50);
  });

  it("validates account fields and seeds demo user demo@aprova.app", async () => {
    expect(validateEmail("demo@aprova.app")).toBeNull();
    expect(validateEmail("invalido")).not.toBeNull();
    expect(validateUsername("lucas")).toBeNull();
    expect(validateUsername("A!")).not.toBeNull();
    expect(validatePassword("aprova123")).toBeNull();
    expect(validatePassword("curta")).not.toBeNull();

    const seeded = await createSeedDb();
    expect(seeded.users.length).toBe(9);
    expect(seeded.users.some((u) => u.email === "demo@aprova.app")).toBe(true);
    expect(seeded.materials.length).toBe(13);
    expect(seeded.questions.length).toBe(8);
  });
});

describe("APROVA auth session preferences", () => {
  it("stores a remembered login in persistent browser storage", () => {
    clearAuthId();
    expect(writeAuthId("user_remembered", true)).toBe(true);
    expect(window.localStorage.getItem(AUTH_KEY)).toBe('"user_remembered"');
    expect(window.sessionStorage.getItem(AUTH_KEY)).toBeNull();
    expect(readAuthId()).toBe("user_remembered");
    clearAuthId();
  });

  it("keeps a non-remembered login only for the browser tab session", () => {
    clearAuthId();
    expect(writeAuthId("user_temporary", false)).toBe(true);
    expect(window.localStorage.getItem(AUTH_KEY)).toBeNull();
    expect(window.sessionStorage.getItem(AUTH_KEY)).toBe('"user_temporary"');
    expect(readAuthId()).toBe("user_temporary");
    clearAuthId();
    expect(readAuthId()).toBeNull();
  });
});
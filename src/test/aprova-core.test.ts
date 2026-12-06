import { describe, expect, it } from "vitest";

import {
  AUTH_KEY,
  canSeeProfile,
  canSeeRecord,
  clearAuthId,
  computeLevel,
  createUserBase,
  emptyDb,
  onRecordSaved,
  readAuthId,
  toggleFollowEdge,
  writeAuthId,
  totalXp,
  validateEmail,
  validatePassword,
  validateUsername,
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
    owner.privacy.profile = "followers";
    db.users.push(owner, viewer);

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

    toggleFollowEdge(db, viewer.id, owner.id);
    expect(canSeeProfile(db, viewer.id, owner)).toBe(true);
    expect(canSeeRecord(db, viewer.id, publicRec)).toBe(true);
    expect(canSeeRecord(db, viewer.id, privateRec)).toBe(false);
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
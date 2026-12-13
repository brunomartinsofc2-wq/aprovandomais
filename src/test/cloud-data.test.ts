import { afterEach, describe, expect, it } from "vitest";

import { mergeLocalAccount, privateAccountDb } from "@/aprova/cloudData";
import { activateCloudLocalState, clearCloudLocalState, cloudLocalSnapshot } from "@/aprova/cloudLocalState";
import { createUserBase, emptyDb, lsDel, lsGetJson, lsSetJson } from "@/aprova/core";
import type { StudyRecord } from "@/aprova/types";

afterEach(() => {
  clearCloudLocalState();
  window.localStorage.clear();
});

function accountFixture(): ReturnType<typeof emptyDb> {
  const db = emptyDb();
  const owner = createUserBase({ name: "Ana", username: "ana", email: "ana@example.com" });
  owner.id = "owner";
  owner.pw = "legacy-hash";
  owner.salt = "legacy-salt";
  owner.reset = { code: "123456", exp: 100, tries: 0 };
  const other = createUserBase({ name: "Bia", username: "bia", email: "bia@example.com" });
  other.id = "other";
  db.users = [owner, other];
  const record: StudyRecord = { id: "own-session", userId: owner.id, subject: "mat", topic: "Funções", seconds: 600, questions: 3, difficulty: "media", summary: "Revisão", notes: "Minhas notas", photo: "", visibility: "public", createdAt: 1, likes: [owner.id, other.id], comments: [], shares: 0, demo: false };
  db.records = [record, { ...record, id: "other-session", userId: other.id }, { ...record, id: "demo-session", demo: true }];
  db.questions = [owner, other].map((u) => ({ id: `${u.id}-question`, userId: u.id, subject: "mat", topic: "Funções", text: "Como resolver?", photo: "", createdAt: 1, answers: [], solution: null, demo: false }));
  db.materials = [owner, other].map((u) => ({ id: `${u.id}-material`, userId: u.id, category: "resumo", subject: "mat", topic: "Funções", title: "Resumo", description: "", content: "Conteúdo", keywords: [], createdAt: 1, saves: [], demo: false }));
  return db;
}

describe("private cloud account data", () => {
  it("imports missing local content without duplicating or overwriting existing cloud studies", () => {
    const local = accountFixture();
    const owner = local.users[0];
    if (owner === undefined) {
      throw new Error("Missing fixture owner");
    }
    const cloud = privateAccountDb(local, owner);
    const record = cloud.records[0];
    if (record === undefined) {
      throw new Error("Missing fixture record");
    }
    record.summary = "Newer cloud summary";
    cloud.questions = [];
    const merged = mergeLocalAccount(cloud, local, owner);
    expect(merged.records).toHaveLength(1);
    expect(merged.records[0]?.summary).toBe("Newer cloud summary");
    expect(merged.questions.map((q) => q.id)).toEqual(["owner-question"]);
    expect(mergeLocalAccount(merged, local, owner).questions).toHaveLength(1);
  });
  it("migrates only studies belonging to the signed-in user, never other users or demos", () => {
    const db = accountFixture();
    const owner = db.users[0];
    if (owner === undefined) {
      throw new Error("Missing fixture owner");
    }
    expect(privateAccountDb(db, owner).records.map((r) => r.id)).toEqual(["own-session"]);
  });

  it("keeps questions and library private to their owner", () => {
    const db = accountFixture();
    const owner = db.users[0];
    if (owner === undefined) {
      throw new Error("Missing fixture owner");
    }
    const privateDb = privateAccountDb(db, owner);
    expect(privateDb.questions.map((q) => q.id)).toEqual(["owner-question"]);
    expect(privateDb.materials.map((m) => m.id)).toEqual(["owner-material"]);
  });

  it("keeps formerly public posts private without changing the local backup", () => {
    const db = accountFixture();
    const owner = db.users[0];
    if (owner === undefined) {
      throw new Error("Missing fixture owner");
    }
    expect(privateAccountDb(db, owner).records[0]?.visibility).toBe("private");
    expect(db.records[0]?.visibility).toBe("public");
  });

  it("stores name and profile but never local password hashes or reset codes", () => {
    const db = accountFixture();
    const owner = db.users[0];
    if (owner === undefined) {
      throw new Error("Missing fixture owner");
    }
    const privateDb = privateAccountDb(db, owner);
    expect(privateDb.users.map((u) => u.name)).toEqual(["Ana"]);
    expect(JSON.stringify(privateDb)).not.toContain("legacy-hash");
    expect(JSON.stringify(privateDb)).not.toContain("legacy-salt");
    expect(JSON.stringify(privateDb)).not.toContain("123456");
  });

  it("keeps cloud timer changes in account memory rather than browser storage", () => {
    let changes = 0;
    activateCloudLocalState("owner", {}, () => { changes += 1; });
    lsSetJson("aprova.timer.owner", 600);
    expect(lsGetJson("aprova.timer.owner", 0)).toBe(600);
    expect(window.localStorage.getItem("aprova.timer.owner")).toBeNull();
    expect(cloudLocalSnapshot()["aprova.timer.owner"]).toBe(600);
    expect(changes).toBe(1);
    lsDel("aprova.timer.owner");
    expect(lsGetJson("aprova.timer.owner", 0)).toBe(0);
  });

  it("does not expose study state when switching accounts", () => {
    activateCloudLocalState("owner", { "aprova.timer.owner": 600 }, () => {});
    clearCloudLocalState();
    activateCloudLocalState("other", {}, () => {});
    expect(cloudLocalSnapshot()["aprova.timer.owner"]).toBeUndefined();
    expect(lsGetJson("aprova.timer.other", 0)).toBe(0);
  });
});
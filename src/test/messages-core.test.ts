import { describe, expect, it } from "vitest";

import {
  MAX_MESSAGE_LENGTH,
  buildConversations,
  isValidUserId,
  mergeMessages,
  relationOf,
  validateMessageBody,
} from "@/aprova/messagesCore";
import type { MessageRow } from "@/aprova/messagesCore";

function msg(id: string, from: string, to: string, at: string, readAt: string | null): MessageRow {
  return { id, sender_id: from, recipient_id: to, body: id, created_at: at, read_at: readAt };
}

describe("messages core", () => {
  it("groups messages by partner, newest first, counting only my unread", () => {
    const rows = [
      msg("1", "b", "a", "2026-01-01T10:00:00Z", null),
      msg("2", "a", "b", "2026-01-01T11:00:00Z", null),
      msg("3", "c", "a", "2026-01-02T09:00:00Z", null),
      msg("4", "b", "a", "2026-01-01T12:00:00Z", "2026-01-01T13:00:00Z"),
    ];
    const result = buildConversations(rows, "a");
    expect(result.map((c) => c.partnerId)).toEqual(["c", "b"]);
    expect(result[0]?.unread).toBe(1);
    expect(result[1]?.last.id).toBe("4");
    expect(result[1]?.unread).toBe(1);
  });

  it("does not count messages I sent as unread", () => {
    const rows = [msg("1", "a", "b", "2026-01-01T10:00:00Z", null)];
    expect(buildConversations(rows, "a")[0]?.unread).toBe(0);
  });

  it("merges by id and keeps chronological order", () => {
    const first = msg("1", "a", "b", "2026-01-01T10:00:00Z", null);
    const second = msg("2", "b", "a", "2026-01-01T11:00:00Z", null);
    expect(mergeMessages([second], [first, second]).map((m) => m.id)).toEqual(["1", "2"]);
  });

  it("derives the relation from both follow rows", () => {
    expect(relationOf("accepted", "accepted")).toBe("mutual");
    expect(relationOf("pending", null)).toBe("requested");
    expect(relationOf(null, "pending")).toBe("incoming");
    expect(relationOf("accepted", null)).toBe("following");
    expect(relationOf(null, "accepted")).toBe("follower");
    expect(relationOf(null, null)).toBe("none");
  });

  it("validates message bodies", () => {
    expect(validateMessageBody("   ")).not.toBeNull();
    expect(validateMessageBody("oi")).toBeNull();
    expect(validateMessageBody("x".repeat(MAX_MESSAGE_LENGTH + 1))).not.toBeNull();
  });

  it("accepts only uuid-shaped user ids in the route", () => {
    expect(isValidUserId("123e4567-e89b-12d3-a456-426614174000")).toBe(true);
    expect(isValidUserId("../../etc")).toBe(false);
    expect(isValidUserId("")).toBe(false);
  });
});

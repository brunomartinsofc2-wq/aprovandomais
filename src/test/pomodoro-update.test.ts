import { afterEach, describe, expect, it, vi } from "vitest";

import { lsSetJson } from "@/aprova/core";
import { getTimerSnapshot, tickTimer, timerKey } from "@/aprova/pages/StudyPage";
import type { TimerState } from "@/aprova/types";

afterEach(() => {
  vi.restoreAllMocks();
  window.localStorage.removeItem(timerKey("timer-test"));
});

describe("Pomodoro background catch-up", () => {
  it("sends a single alert after multiple stages without losing focus time", () => {
    const startedAt = 1_000_000;
    vi.spyOn(Date, "now").mockReturnValue(startedAt + 61 * 60_000);
    const timer: TimerState = {
      mode: "pomodoro", subject: "mat", topic: "Funções",
      focusMin: 25, breakMin: 5, longMin: 15, cycles: 4,
      phase: "focus", phaseMs: 0, studiedMs: 0,
      resumedAt: startedAt, cycle: 1, startedAt, lastBeat: startedAt,
    };
    lsSetJson(timerKey("timer-test"), timer);
    const announce = vi.fn<(message: string) => void>();
    tickTimer("timer-test", announce);
    expect(announce).toHaveBeenCalledTimes(1);
    const snapshot = getTimerSnapshot("timer-test");
    expect(snapshot?.phase).toBe("focus");
    expect(snapshot?.t.cycle).toBe(3);
    expect(snapshot?.studied).toBe(51 * 60_000);
    expect(snapshot?.shown).toBe(24 * 60_000);
  });
});
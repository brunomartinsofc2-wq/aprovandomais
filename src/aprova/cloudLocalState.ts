import type { Json } from "@/integrations/supabase/types";

let owner: string | null = null;
let values: Record<string, Json> = {};
let onChange: (() => void) | null = null;

export function isCloudLocalKey(key: string): boolean {
  return owner !== null && (key === `aprova.timer.${owner}` || key === `aprova.pending.${owner}` || ["aprova.studycfg", "aprova.pomodoro.alerts", "aprova.period", "aprova.audio"].includes(key));
}

export function activateCloudLocalState(userId: string, state: Record<string, Json>, changed: () => void): void {
  owner = userId;
  values = structuredClone(state);
  onChange = changed;
}

export function clearCloudLocalState(): void {
  owner = null;
  values = {};
  onChange = null;
}

export function readCloudLocalState(key: string): string | null {
  const value = values[key];
  return value === undefined ? null : JSON.stringify(value);
}

export function writeCloudLocalState(key: string, raw: string | null): void {
  const parse: (text: string) => Json = JSON.parse;
  const next = raw === null ? null : parse(raw);
  if (JSON.stringify(values[key] ?? null) === JSON.stringify(next)) {
    return;
  }
  values = { ...values, [key]: next };
  onChange?.();
}

export function cloudLocalSnapshot(): Record<string, Json> {
  return structuredClone(values);
}
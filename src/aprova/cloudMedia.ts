import { supabase } from "@/integrations/supabase/client";
import type { Json } from "@/integrations/supabase/types";

const PREFIX = "aprova-file:";
const BUCKET = "aprova-private";
const urls = new Map<string, string>();

function isJsonString(value: Json): value is string {
  return typeof value === "string";
}

function isJsonObject(value: Json): value is { [key: string]: Json | undefined } {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

export async function resolveCloudPhoto(value: string): Promise<string> {
  if (!value.startsWith(PREFIX)) {
    return value;
  }
  const { data, error } = await supabase.storage.from(BUCKET).createSignedUrl(value.slice(PREFIX.length), 3600);
  if (error !== null) {
    throw new Error("Não foi possível carregar sua foto.");
  }
  urls.set(data.signedUrl, value);
  return data.signedUrl;
}

export async function storeCloudPhoto(value: string, userId: string): Promise<string> {
  const reference = urls.get(value);
  if (reference !== undefined) {
    return reference;
  }
  if (!value.startsWith("data:image/")) {
    return value;
  }
  const blob = await (await fetch(value)).blob();
  const path = `${userId}/${crypto.randomUUID()}`;
  const { error } = await supabase.storage.from(BUCKET).upload(path, blob, { contentType: blob.type });
  if (error !== null) {
    throw new Error("Não foi possível salvar a foto na nuvem. Tente novamente.");
  }
  const pointer = `${PREFIX}${path}`;
  urls.set(value, pointer);
  return pointer;
}

export async function mapCloudPhotos(value: Json, transform: (photo: string) => Promise<string>): Promise<Json> {
  if (isJsonString(value)) {
    return transform(value);
  }
  if (Array.isArray(value)) {
    return Promise.all(value.map((entry) => mapCloudPhotos(entry, transform)));
  }
  if (isJsonObject(value)) {
    const result: { [key: string]: Json | undefined } = {};
    await Promise.all(Object.entries(value).map(async ([key, entry]) => {
      result[key] = entry === undefined ? null : await mapCloudPhotos(entry, transform);
    }));
    return result;
  }
  return value;
}
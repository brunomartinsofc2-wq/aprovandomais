import { useQueryClient } from "@tanstack/react-query";
import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import type { ReactElement, ReactNode } from "react";

import { supabase } from "@/integrations/supabase/client";

import { audioEngine } from "./audio";
import { loadCloudAccount, migrateLocalStudyState, privateAccountDb, saveCloudAccount } from "./cloudData";
import type { CloudAccountData } from "./cloudData";
import { activateCloudLocalState, clearCloudLocalState, cloudLocalSnapshot } from "./cloudLocalState";
import {
  fetchCloudUserProfile,
  subscribeAuthEvent,
  syncCloudProfile,
  usernameChangeNotice,
} from "./cloudAuth";
import {
  DB_KEY,
  THEME_KEY,
  applyDomTheme,
  clearAuthId,
  emptyDb,
  getUser,
  isDomDark,
  lsGetJson,
  lsSetJson,
  parseStoredDb,
  readAuthId,
  writeAuthId,
} from "./core";
import { createSeedDb } from "./seed";
import type { AprovaDb, ParsedRoute, RouteName, ThemeMode, User } from "./types";

export interface ToastItem {
  id: number;
  msg: string;
  type: "ok" | "error" | "";
}

export interface ModalSpec {
  title: string;
  size?: "" | "narrow" | "wide";
  content: ReactNode;
  onClose?: () => void;
}

export interface ConfirmSpec {
  title: string;
  text: string;
  ok?: string;
  danger?: boolean;
}

interface AprovaContextValue {
  ready: boolean;
  db: AprovaDb;
  me: User | undefined;
  isCloudUser: boolean;
  route: ParsedRoute;
  query: string;
  dark: boolean;
  toasts: ReadonlyArray<ToastItem>;
  modal: ModalSpec | null;
  corruptedBackup: string | null;
  dismissCorruptedBackup: () => void;
  mutate: (fn: (db: AprovaDb) => void) => boolean;
  loginUser: (userId: string, remember?: boolean) => void;
  logout: () => void;
  navigate: (hash: string) => void;
  setQuery: (q: string) => void;
  setTheme: (mode: ThemeMode) => void;
  toggleTheme: () => void;
  toast: (msg: string, type?: "ok" | "error" | "") => void;
  openModal: (spec: ModalSpec) => void;
  closeModal: () => void;
  confirm: (spec: ConfirmSpec) => Promise<boolean>;
  version: number;
  bump: () => void;
}

const AprovaContext = createContext<AprovaContextValue | null>(null);

const VALID_ROUTES: ReadonlySet<string> = new Set<RouteName>([
  "entrar",
  "cadastro",
  "recuperar",
  "privacidade",
  "inicio",
  "estudar",
  "comunidade",
  "mensagens",
  "post",
  "duvidas",
  "duvida",
  "biblioteca",
  "ranking",
  "perfil",
  "busca",
  "configuracoes",
]);

function isRouteName(value: string): value is RouteName {
  return VALID_ROUTES.has(value);
}

export function parseHashRoute(rawHash: string): ParsedRoute {
  const h = rawHash.replace(/^#\/?/u, "");
  if (h === "") {
    return { name: null, arg: "" };
  }
  let first = h;
  let rest = "";
  if (h.includes("/")) {
    const idx = h.indexOf("/");
    first = h.slice(0, idx);
    rest = h.slice(idx + 1);
  } else {
    const idx = h.indexOf("-");
    if (idx >= 0) {
      first = h.slice(0, idx);
      rest = h.slice(idx + 1);
    }
  }
  if (isRouteName(first)) {
    return { name: first, arg: rest };
  }
  return { name: null, arg: "" };
}

let nextToastId = 1;

function readRawDb(): string | null {
  try {
    return window.localStorage.getItem(DB_KEY);
  } catch {
    return null;
  }
}

function profileSignature(user: User): string {
  return JSON.stringify({
    name: user.name,
    username: user.username,
    bio: user.bio,
    avatar: user.avatar,
    favorites: user.favorites,
    goals: user.goals,
    enemDate: user.enemDate,
    enemName: user.enemName,
    privacy: user.privacy,
    settings: user.settings,
  });
}

export function AprovaProvider({ children }: { children: ReactNode }): ReactElement {
  const queryClient = useQueryClient();
  const [ready, setReady] = useState(false);
  const [db, setDb] = useState<AprovaDb>(() => emptyDb());
  const [authId, setAuthId] = useState<string | null>(null);
  const [cloudUserId, setCloudUserId] = useState<string | null>(null);
  const [route, setRoute] = useState<ParsedRoute>({ name: null, arg: "" });
  const [query, setQueryState] = useState("");
  const [dark, setDark] = useState(false);
  const [toasts, setToasts] = useState<Array<ToastItem>>([]);
  const [modal, setModal] = useState<ModalSpec | null>(null);
  const [corruptedBackup, setCorruptedBackup] = useState<string | null>(null);
  const [version, setVersion] = useState(0);
  const dbRef = useRef(db);
  const cloudIdRef = useRef<string | null>(null);
  const revisionRef = useRef(0);
  const confirmedRef = useRef<CloudAccountData | null>(null);
  const saveQueue = useRef<Promise<boolean>>(Promise.resolve(true));
  const generationRef = useRef(0);
  const pendingRef = useRef(0);
  const localSaveTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);

  const toast = useCallback((msg: string, type: "ok" | "error" | "" = "") => {
    const id = nextToastId;
    nextToastId += 1;
    setToasts((prev) => [...prev, { id, msg, type }]);
    setTimeout(
      () => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      },
      type === "error" ? 6000 : 3200,
    );
  }, []);

  const closeModal = useCallback(() => {
    setModal((prev) => {
      prev?.onClose?.();
      return null;
    });
  }, []);

  const openModal = useCallback((spec: ModalSpec) => {
    setModal(spec);
  }, []);

  const confirm = useCallback(
    (spec: ConfirmSpec): Promise<boolean> =>
      new Promise((resolve) => {
        let settled = false;
        const finish = (result: boolean): void => {
          if (!settled) {
            settled = true;
            resolve(result);
          }
        };
        setModal({
          title: spec.title,
          size: "narrow",
          onClose: () => {
            finish(false);
          },
          content: (
            <div>
              <p className="muted">{spec.text}</p>
              <div className="modal-f">
                <button
                  type="button"
                  className="btn ghost"
                  onClick={() => {
                    finish(false);
                    setModal(null);
                  }}
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  className={spec.danger === true ? "btn danger" : "btn"}
                  onClick={() => {
                    finish(true);
                    setModal(null);
                  }}
                >
                  {spec.ok ?? "Confirmar"}
                </button>
              </div>
            </div>
          ),
        });
      }),
    [],
  );

  const queueCloudSave = useCallback((target: AprovaDb): void => {
    const userId = cloudIdRef.current;
    const user = getUser(target, userId);
    if (userId === null || user === undefined) {
      return;
    }
    const generation = generationRef.current;
    const local = cloudLocalSnapshot();
    pendingRef.current += 1;
    saveQueue.current = saveQueue.current.then(async () => {
      try {
        if (generation !== generationRef.current) {
          return false;
        }
        const previous = getUser(confirmedRef.current?.db ?? emptyDb(), userId);
        if (previous === undefined || profileSignature(previous) !== profileSignature(user)) {
          const result = await syncCloudProfile(user);
          if (!result.ok) {
            throw new Error(result.error ?? "Não foi possível salvar seu perfil.");
          }
        }
        const revision = await saveCloudAccount(target, user, local, revisionRef.current);
        if (generation !== generationRef.current) {
          return false;
        }
        revisionRef.current = revision;
        confirmedRef.current = { db: target, local, revision };
        return true;
      } catch (error) {
        if (generation !== generationRef.current) {
          return false;
        }
        generationRef.current += 1;
        const confirmed = confirmedRef.current;
        if (confirmed !== null) {
          dbRef.current = confirmed.db;
          setDb(confirmed.db);
          activateCloudLocalState(userId, confirmed.local, scheduleLocalSave);
          setVersion((v) => v + 1);
        }
        toast(error instanceof Error ? error.message : "Não foi possível salvar na nuvem. Recarregue e tente novamente.", "error");
        return false;
      } finally {
        pendingRef.current = Math.max(0, pendingRef.current - 1);
      }
    });
    // The callback is resolved only when a timer or preference changes, after initialization.
    function scheduleLocalSave(): void {
      if (localSaveTimeout.current !== null) {
        clearTimeout(localSaveTimeout.current);
      }
      localSaveTimeout.current = setTimeout(() => { localSaveTimeout.current = null; queueCloudSave(dbRef.current); }, 300);
    }
  }, [toast]);

  const initializeCloud = useCallback(async (user: User, localDb: AprovaDb): Promise<CloudAccountData> => {
    let account = await loadCloudAccount(user);
    if (account === null) {
      const imported = privateAccountDb(localDb, user);
      const local = migrateLocalStudyState(user.id);
      const profile = await syncCloudProfile(user);
      if (!profile.ok) {
        throw new Error(profile.error ?? "Não foi possível salvar seu perfil.");
      }
      const revision = await saveCloudAccount(imported, user, local, 0);
      account = { db: imported, local, revision };
      // Remove only successfully migrated account data, leaving other accounts untouched.
      const remaining = structuredClone(localDb);
      remaining.users = remaining.users.filter((u) => u.id !== user.id);
      remaining.records = remaining.records.filter((r) => r.userId !== user.id);
      remaining.questions = remaining.questions.filter((q) => q.userId !== user.id);
      remaining.materials = remaining.materials.filter((m) => m.userId !== user.id);
      remaining.recs = remaining.recs.filter((r) => r.userId !== user.id);
      remaining.xp = remaining.xp.filter((x) => x.userId !== user.id);
      remaining.claims = remaining.claims.filter((c) => c.uid !== user.id);
      remaining.notifs = remaining.notifs.filter((n) => n.to !== user.id);
      lsSetJson(DB_KEY, remaining);
      for (const key of Object.keys(local)) {
        window.localStorage.removeItem(key);
      }
    }
    return account;
  }, []);

  const adoptCloud = useCallback((account: CloudAccountData, userId: string): void => {
    generationRef.current += 1;
    cloudIdRef.current = userId;
    revisionRef.current = account.revision;
    confirmedRef.current = account;
    dbRef.current = account.db;
    activateCloudLocalState(userId, account.local, () => {
      if (localSaveTimeout.current !== null) {
        clearTimeout(localSaveTimeout.current);
      }
      localSaveTimeout.current = setTimeout(() => { localSaveTimeout.current = null; queueCloudSave(dbRef.current); }, 300);
    });
    setDb(account.db);
    setCloudUserId(userId);
    setAuthId(userId);
    const current = getUser(account.db, userId);
    if (current !== undefined) {
      applyDomTheme(current.settings.theme);
      setDark(isDomDark());
    }
  }, [queueCloudSave]);

  useEffect(() => {
    let active = true;
    const boot = async (): Promise<void> => {
      try {
        const raw = readRawDb();
        let loaded = raw === null ? null : parseStoredDb(raw);
        if (raw !== null && loaded === null) {
          setCorruptedBackup(raw);
        }
        loaded ??= import.meta.env.DEV ? await createSeedDb() : emptyDb();
        const { data: authData, error } = await supabase.auth.getUser();
        if (!active) {
          return;
        }
        if (authData.user === null) {
          if (error !== null && error.name !== "AuthSessionMissingError") {
            throw new Error("Não foi possível verificar sua conta. Recarregue para tentar novamente.");
          }
          const candidate = getUser(loaded, readAuthId());
          dbRef.current = loaded;
          setDb(loaded);
          setAuthId(import.meta.env.DEV && candidate?.demo === true ? candidate.id : null);
          applyDomTheme(lsGetJson<ThemeMode>(THEME_KEY, "system"));
          setDark(isDomDark());
        } else {
          const profile = await fetchCloudUserProfile(authData.user, getUser(loaded, authData.user.id));
          if (profile === null) {
            throw new Error("Não foi possível carregar seu perfil.");
          }
          const account = await initializeCloud(profile, loaded);
          if (!active) {
            return;
          }
          adoptCloud(account, profile.id);
          const notice = usernameChangeNotice(authData.user, profile);
          if (notice !== null) {
            toast(notice, "ok");
          }
        }
        setRoute(parseHashRoute(window.location.hash));
      } catch (error) {
        if (active) {
          toast(error instanceof Error ? error.message : "Não foi possível carregar seus dados. Tente novamente.", "error");
        }
      } finally {
        if (active) {
          setReady(true);
        }
      }
    };
    void boot();
    return () => { active = false; };
  }, [adoptCloud, initializeCloud, toast]);

  useEffect(() => {
    let active = true;
    const unsubscribe = subscribeAuthEvent((event) => {
      if (event === "SIGNED_OUT") {
        generationRef.current += 1;
        cloudIdRef.current = null;
        clearCloudLocalState();
        setCloudUserId(null);
        dbRef.current = emptyDb();
        setDb(emptyDb());
        setAuthId(null);
        return;
      }
      if (event === "SIGNED_IN" || event === "USER_UPDATED") {
        void (async () => {
          try {
            const { data: authData } = await supabase.auth.getUser();
            if (!active || authData.user === null || cloudIdRef.current === authData.user.id) {
              return;
            }
            setReady(false);
            const localDb = parseStoredDb(readRawDb() ?? "null") ?? emptyDb();
            const profile = await fetchCloudUserProfile(authData.user, getUser(localDb, authData.user.id));
            if (profile === null) {
              throw new Error("Não foi possível carregar seu perfil.");
            }
            const account = await initializeCloud(profile, localDb);
            if (!active) {
              return;
            }
            adoptCloud(account, profile.id);
            const parsed = parseHashRoute(window.location.hash);
            if (parsed.name === null || ["entrar", "cadastro", "recuperar"].includes(parsed.name)) {
              window.location.hash = "#inicio";
              setRoute({ name: "inicio", arg: "" });
            }
          } catch (error) {
            if (active) {
              toast(error instanceof Error ? error.message : "Não foi possível carregar seus dados.", "error");
            }
          } finally {
            if (active) {
              setReady(true);
            }
          }
        })();
      }
    });
    const beforeUnload = (event: BeforeUnloadEvent): void => {
      if (pendingRef.current > 0 || localSaveTimeout.current !== null) {
        event.preventDefault();
      }
    };
    window.addEventListener("beforeunload", beforeUnload);
    return () => {
      active = false;
      unsubscribe();
      window.removeEventListener("beforeunload", beforeUnload);
      if (localSaveTimeout.current !== null) {
        clearTimeout(localSaveTimeout.current);
      }
      clearCloudLocalState();
    };
  }, [adoptCloud, initializeCloud, toast]);

  useEffect(() => {
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const onChange = (): void => {
      if (document.documentElement.dataset["themeMode"] === "system") {
        document.documentElement.dataset["theme"] = media.matches ? "dark" : "light";
        setDark(media.matches);
      }
    };
    media.addEventListener("change", onChange);
    return () => {
      media.removeEventListener("change", onChange);
    };
  }, []);

  useEffect(() => {
    const onHash = (): void => {
      setRoute(parseHashRoute(window.location.hash));
      setModal(null);
      window.scrollTo(0, 0);
    };
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === "Escape") {
        setModal((prev) => {
          prev?.onClose?.();
          return null;
        });
      }
    };
    window.addEventListener("hashchange", onHash);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("hashchange", onHash);
      window.removeEventListener("keydown", onKey);
    };
  }, []);

  const persistDb = useCallback(
    (target: AprovaDb): boolean => {
      const ok = lsSetJson(DB_KEY, target);
      if (!ok) {
        toast(
          "Armazenamento do navegador cheio. Exclua publicações com fotos antigas e tente de novo.",
          "error",
        );
      }
      return ok;
    },
    [toast],
  );

  const mutate = useCallback(
    (fn: (draft: AprovaDb) => void): boolean => {
      const draft = structuredClone(dbRef.current);
      fn(draft);
      const cloudOwner = getUser(draft, cloudIdRef.current);
      const next = cloudOwner === undefined ? draft : privateAccountDb(draft, cloudOwner);
      if (cloudIdRef.current === null && !persistDb(next)) {
        return false;
      }
      dbRef.current = next;
      setDb(next);
      setVersion((v) => v + 1);
      if (cloudIdRef.current !== null) {
        queueCloudSave(next);
      }
      return true;
    },
    [persistDb, queueCloudSave],
  );

  const navigate = useCallback((hash: string) => {
    const normalized = hash.startsWith("#") ? hash : `#${hash}`;
    if (window.location.hash === normalized) {
      setRoute(parseHashRoute(normalized));
      setVersion((v) => v + 1);
    } else {
      window.location.hash = normalized;
    }
  }, []);

  const loginUser = useCallback(
    (userId: string, remember = true) => {
      writeAuthId(userId, remember);
      setAuthId(userId);
      const u = getUser(db, userId);
      if (u !== undefined) {
        applyDomTheme(u.settings.theme);
        setDark(isDomDark());
      }
      window.location.hash = "#inicio";
      setRoute({ name: "inicio", arg: "" });
    },
    [db],
  );

  const logout = useCallback(() => {
    audioEngine.stopAll();
    if (localSaveTimeout.current !== null) {
      clearTimeout(localSaveTimeout.current);
      localSaveTimeout.current = null;
      queueCloudSave(dbRef.current);
    }
    void (async () => {
      await saveQueue.current;
      generationRef.current += 1;
      cloudIdRef.current = null;
      clearCloudLocalState();
      dbRef.current = emptyDb();
      setDb(emptyDb());
      clearAuthId();
      setAuthId(null);
      setCloudUserId(null);
      document.body.classList.remove("focus-mode");
      await queryClient.cancelQueries();
      queryClient.clear();
      await supabase.auth.signOut();
      window.location.replace("#entrar");
      setRoute({ name: "entrar", arg: "" });
    })();
  }, [queryClient, queueCloudSave]);

  const setQuery = useCallback((q: string) => {
    setQueryState(q);
    try {
      window.sessionStorage.setItem("aprova.q", q);
    } catch {
      // ignore
    }
  }, []);

  const me = getUser(db, authId);

  const setTheme = useCallback(
    (mode: ThemeMode) => {
      applyDomTheme(mode);
      setDark(isDomDark());
      if (me === undefined) {
        lsSetJson(THEME_KEY, mode);
      } else {
        mutate((draft) => {
          const u = getUser(draft, me.id);
          if (u !== undefined) {
            u.settings.theme = mode;
          }
        });
      }
    },
    [me, mutate],
  );

  const toggleTheme = useCallback(() => {
    setTheme(isDomDark() ? "light" : "dark");
  }, [setTheme]);

  const bump = useCallback(() => {
    setVersion((v) => v + 1);
  }, []);

  const dismissCorruptedBackup = useCallback(() => {
    setCorruptedBackup(null);
  }, []);

  return (
    <AprovaContext.Provider
      value={{
        ready,
        db,
        me,
        isCloudUser: cloudUserId !== null && me !== undefined && me.id === cloudUserId,
        route,
        query,
        dark,
        toasts,
        modal,
        corruptedBackup,
        dismissCorruptedBackup,
        mutate,
        loginUser,
        logout,
        navigate,
        setQuery,
        setTheme,
        toggleTheme,
        toast,
        openModal,
        closeModal,
        confirm,
        version,
        bump,
      }}
    >
      {children}
    </AprovaContext.Provider>
  );
}

export function useAprova(): AprovaContextValue {
  const ctx = useContext(AprovaContext);
  if (ctx === null) {
    throw new Error("useAprova must be used inside AprovaProvider");
  }
  return ctx;
}
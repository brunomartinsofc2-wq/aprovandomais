import { useQueryClient } from "@tanstack/react-query";
import { createContext, useCallback, useContext, useEffect, useState } from "react";
import type { ReactElement, ReactNode } from "react";

import { supabase } from "@/integrations/supabase/client";

import { audioEngine } from "./audio";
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

function upsertUser(db: AprovaDb, user: User): void {
  const idx = db.users.findIndex((u) => u.id === user.id);
  if (idx >= 0) {
    db.users[idx] = user;
  } else {
    db.users.push(user);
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

  useEffect(() => {
    let active = true;
    const boot = async (): Promise<void> => {
      const raw = readRawDb();
      let loaded: AprovaDb | null = null;
      if (raw !== null) {
        loaded = parseStoredDb(raw);
        if (loaded === null) {
          try {
            window.localStorage.setItem(`aprova.db.corrupted.${String(Date.now())}`, raw);
          } catch {
            // ignore quota errors when saving backup
          }
          if (active) {
            setCorruptedBackup(raw);
          }
        }
      }
      if (loaded === null) {
        loaded = await createSeedDb();
        if (raw === null) {
          lsSetJson(DB_KEY, loaded);
        }
      }
      if (!active) {
        return;
      }
      const savedTheme = lsGetJson<ThemeMode>(THEME_KEY, "system");
      let currentUser: User | undefined;
      let activeCloudId: string | null = null;
      let notice: string | null = null;

      const { data: authData } = await supabase.auth.getUser();
      if (!active) {
        return;
      }
      if (authData.user === null) {
        const savedAuth = readAuthId();
        const localCandidate = getUser(loaded, savedAuth);
        if (localCandidate !== undefined) {
          currentUser = localCandidate;
        }
      } else {
        const existing = getUser(loaded, authData.user.id);
        const cloudProfile = await fetchCloudUserProfile(authData.user, existing);
        if (!active) {
          return;
        }
        if (cloudProfile !== null) {
          upsertUser(loaded, cloudProfile);
          lsSetJson(DB_KEY, loaded);
          currentUser = cloudProfile;
          activeCloudId = cloudProfile.id;
          notice = usernameChangeNotice(authData.user, cloudProfile);
        }
      }

      applyDomTheme(currentUser === undefined ? savedTheme : currentUser.settings.theme);
      setDark(isDomDark());
      setDb(loaded);
      setAuthId(currentUser?.id ?? null);
      setCloudUserId(activeCloudId);
      setRoute(parseHashRoute(window.location.hash));
      try {
        setQueryState(window.sessionStorage.getItem("aprova.q") ?? "");
      } catch {
        // ignore
      }
      setReady(true);
      if (notice !== null) {
        toast(notice, "ok");
      }
    };
    void boot();
    return () => {
      active = false;
    };
  }, [toast]);

  useEffect(() => {
    return subscribeAuthEvent((event) => {
      if (event === "SIGNED_OUT") {
        setCloudUserId(null);
        setAuthId((prev) => (prev === cloudUserId ? null : prev));
        return;
      }
      if (event === "SIGNED_IN" || event === "USER_UPDATED") {
        void (async () => {
          const { data: authData } = await supabase.auth.getUser();
          if (authData.user === null) {
            return;
          }
          const existing = getUser(db, authData.user.id);
          const cloudProfile = await fetchCloudUserProfile(authData.user, existing);
          if (cloudProfile === null) {
            return;
          }
          const notice = usernameChangeNotice(authData.user, cloudProfile);
          if (notice !== null) {
            toast(notice, "ok");
          }
          setDb((prev) => {
            const next = structuredClone(prev);
            upsertUser(next, cloudProfile);
            lsSetJson(DB_KEY, next);
            return next;
          });
          applyDomTheme(cloudProfile.settings.theme);
          setDark(isDomDark());
          setCloudUserId(cloudProfile.id);
          setAuthId(cloudProfile.id);
          const parsed = parseHashRoute(window.location.hash);
          if (
            parsed.name === null ||
            parsed.name === "entrar" ||
            parsed.name === "cadastro" ||
            parsed.name === "recuperar"
          ) {
            window.location.hash = "#inicio";
            setRoute({ name: "inicio", arg: "" });
          }
        })();
      }
    });
  }, [cloudUserId, db, toast]);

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
      const prevCloud = cloudUserId === null ? undefined : getUser(db, cloudUserId);
      const next = structuredClone(db);
      fn(next);
      const ok = persistDb(next);
      if (!ok) {
        return false;
      }
      setDb(next);
      setVersion((v) => v + 1);
      if (cloudUserId !== null) {
        const nextCloud = getUser(next, cloudUserId);
        if (
          nextCloud !== undefined &&
          (prevCloud === undefined || profileSignature(prevCloud) !== profileSignature(nextCloud))
        ) {
          void (async () => {
            const res = await syncCloudProfile(nextCloud);
            if (!res.ok && res.error !== undefined) {
              toast(res.error, "error");
            }
          })();
        }
      }
      return true;
    },
    [cloudUserId, db, persistDb, toast],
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
    clearAuthId();
    setAuthId(null);
    setCloudUserId(null);
    document.body.classList.remove("focus-mode");
    void (async () => {
      await queryClient.cancelQueries();
      queryClient.clear();
      await supabase.auth.signOut();
    })();
    window.location.replace("#entrar");
    setRoute({ name: "entrar", arg: "" });
  }, [queryClient]);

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
import { createContext, useCallback, useContext, useEffect, useState } from "react";
import type { ReactElement, ReactNode } from "react";

import { audioEngine } from "./audio";
import {
  DB_KEY,
  THEME_KEY,
  applyDomTheme,
  clearAuthId,
  emptyDb,
  getUser,
  isDomDark,
  isValidDbShape,
  lsGetJson,
  lsSetJson,
  normalizeDb,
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

export function AprovaProvider({ children }: { children: ReactNode }): ReactElement {
  const [ready, setReady] = useState(false);
  const [db, setDb] = useState<AprovaDb>(() => emptyDb());
  const [authId, setAuthId] = useState<string | null>(null);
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
      let raw: string | null = null;
      try {
        raw = window.localStorage.getItem(DB_KEY);
      } catch {
        raw = null;
      }
      let loaded: AprovaDb | null = null;
      if (raw !== null) {
        try {
          const parseUnknown: (text: string) => unknown = JSON.parse;
          const parsed = parseUnknown(raw);
          if (isValidDbShape(parsed)) {
            loaded = normalizeDb(parsed);
          } else {
            throw new Error("Invalid DB shape");
          }
        } catch {
          try {
            window.localStorage.setItem(`aprova.db.corrupted.${String(Date.now())}`, raw);
          } catch {
            // ignore quota errors when saving backup
          }
          if (active) {
            setCorruptedBackup(raw);
          }
          loaded = null;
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
      const savedAuth = readAuthId();
      const savedTheme = lsGetJson<ThemeMode>(THEME_KEY, "system");
      const currentUser = getUser(loaded, savedAuth);
      applyDomTheme(currentUser === undefined ? savedTheme : currentUser.settings.theme);
      setDark(isDomDark());
      setDb(loaded);
      setAuthId(currentUser?.id ?? null);
      setRoute(parseHashRoute(window.location.hash));
      try {
        setQueryState(window.sessionStorage.getItem("aprova.q") ?? "");
      } catch {
        // ignore
      }
      setReady(true);
    };
    void boot();
    return () => {
      active = false;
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
      const next = structuredClone(db);
      fn(next);
      const ok = persistDb(next);
      if (!ok) {
        return false;
      }
      setDb(next);
      setVersion((v) => v + 1);
      return true;
    },
    [db, persistDb],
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
    document.body.classList.remove("focus-mode");
    window.location.hash = "#entrar";
    setRoute({ name: "entrar", arg: "" });
  }, []);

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
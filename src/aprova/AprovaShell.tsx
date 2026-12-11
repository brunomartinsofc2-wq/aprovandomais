import { useEffect, useState } from "react";
import type { ReactElement } from "react";

import { audioEngine } from "./audio";
import { DemoTag, ModalHost, ToastHost } from "./components/UiPrimitives";
import {
  POMODORO_ALERTS_KEY,
  approveFollowRequest,
  computeLevel,
  fmtAgo,
  fmtClock,
  fmtNum,
  getUser,
  hasPendingFollowRequest,
  lsGetJson,
  rejectFollowRequest,
  totalXp,
} from "./core";
import { AprovaLogo, Icon, UserAvatar } from "./icons";
import { MESSAGES_CHANGED_EVENT, countUnread, subscribeToMessages } from "./messagesApi";
import { LoginPage, RecoverPage, SignupPage } from "./pages/AuthPages";
import { HomePage } from "./pages/HomePage";
import { LibraryPage } from "./pages/LibraryPage";
import { MessagesPage } from "./pages/MessagesPage";
import { PrivacyPage } from "./pages/PrivacyPage";
import { QaDetailPage, QaListPage } from "./pages/QaPages";
import { RankingPage } from "./pages/RankingPage";
import { SettingsPage } from "./pages/SettingsPage";
import { CommunityPage, PostDetailPage, ProfilePage, SearchPage } from "./pages/SocialPages";
import { StudyPage, getTimerSnapshot, tickTimer } from "./pages/StudyPage";
import { AprovaProvider, useAprova } from "./store";
import { openSupportModal } from "./support";
import type { RouteName } from "./types";

const NAV_ITEMS: ReadonlyArray<readonly [RouteName, string, string]> = [
  ["inicio", "Início", "home"],
  ["estudar", "Estudar", "timer"],
  ["comunidade", "Comunidade", "users"],
  ["mensagens", "Mensagens", "mail"],
  ["duvidas", "Dúvidas", "help"],
  ["biblioteca", "Biblioteca", "book"],
  ["ranking", "Ranking", "trophy"],
  ["perfil", "Meu perfil", "user"],
];

const AUTH_ROUTES: ReadonlySet<RouteName> = new Set(["entrar", "cadastro", "recuperar"]);
const ROUTE_TITLES: Record<RouteName, string> = {
  entrar: "Entrar",
  cadastro: "Criar conta",
  recuperar: "Recuperar senha",
  privacidade: "Política de Privacidade e Termos de Uso",
  inicio: "Início",
  estudar: "Central de estudos",
  comunidade: "Comunidade",
  mensagens: "Mensagens",
  post: "Publicação",
  duvidas: "Dúvidas",
  duvida: "Detalhes da dúvida",
  biblioteca: "Biblioteca",
  ranking: "Ranking",
  perfil: "Perfil",
  busca: "Busca",
  configuracoes: "Configurações",
};

function navKeyFor(name: RouteName): RouteName | null {
  if (name === "post") {
    return "comunidade";
  }
  if (name === "duvida") {
    return "duvidas";
  }
  if (name === "busca") {
    return null;
  }
  return name;
}

function AprovaInner(): ReactElement {
  const {
    ready,
    db,
    me,
    isCloudUser,
    cloudStatus,
    route,
    query,
    dark,
    corruptedBackup,
    dismissCorruptedBackup,
    mutate,
    navigate,
    setQuery,
    toggleTheme,
    logout,
    toast,
    openModal,
  } = useAprova();
  const [searchText, setSearchText] = useState(query);
  const [bellOpen, setBellOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [timerPillText, setTimerPillText] = useState("");
  const [routeAnnouncement, setRouteAnnouncement] = useState("");
  const [unreadMsgs, setUnreadMsgs] = useState(0);
  const cloudMeId = isCloudUser && me !== undefined ? me.id : null;

  useEffect(() => {
    if (cloudMeId === null) {
      setUnreadMsgs(0);
      return () => {
        // noop
      };
    }
    let active = true;
    const update = (): void => {
      void (async () => {
        const n = await countUnread(cloudMeId);
        if (active) {
          setUnreadMsgs(n);
        }
      })();
    };
    update();
    const unsubscribe = subscribeToMessages(cloudMeId, "nav", update);
    const timer = window.setInterval(() => {
      if (!document.hidden) {
        update();
      }
    }, 30_000);
    window.addEventListener(MESSAGES_CHANGED_EVENT, update);
    return () => {
      active = false;
      unsubscribe();
      window.clearInterval(timer);
      window.removeEventListener(MESSAGES_CHANGED_EVENT, update);
    };
  }, [cloudMeId]);

  useEffect(() => {
    setSearchText(query);
  }, [query]);

  useEffect(() => {
    setSheetOpen(false);
    setBellOpen(false);
    setUserMenuOpen(false);
  }, [route.name, route.arg]);

  useEffect(() => {
    if (!sheetOpen) {
      return () => {
        // No menu listener while closed.
      };
    }
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === "Escape") {
        setSheetOpen(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
    };
  }, [sheetOpen]);

  const baseTitle = route.name === null ? "APROVA" : `${ROUTE_TITLES[route.name]} · APROVA`;

  useEffect(() => {
    if (me === undefined) {
      document.title = baseTitle;
    }
  }, [me, baseTitle]);

  useEffect(() => {
    if (!ready) {
      return;
    }
    if (me === undefined && (route.name === null || (!AUTH_ROUTES.has(route.name) && route.name !== "privacidade"))) {
      window.location.replace("#entrar");
      return;
    }
    if (me !== undefined && (route.name === null || AUTH_ROUTES.has(route.name))) {
      window.location.replace("#inicio");
    }
  }, [ready, me, route.name]);

  useEffect(() => {
    if (!ready || route.name === null) {
      return;
    }
    setRouteAnnouncement(`Página ${ROUTE_TITLES[route.name]} carregada.`);
  }, [ready, route.name, route.arg]);

  useEffect(() => {
    if (me === undefined) {
      setTimerPillText("");
      return () => {
        // noop
      };
    }
    let blinkMsg = "";
    let blinkToggle = false;
    const onVisibility = (): void => {
      if (!document.hidden) {
        blinkMsg = "";
      }
    };
    document.addEventListener("visibilitychange", onVisibility);
    const id = setInterval(() => {
      tickTimer(me.id, (msg) => {
        audioEngine.chime();
        toast(msg);
        const alertsEnabled = lsGetJson<boolean>(POMODORO_ALERTS_KEY, true);
        if (alertsEnabled) {
          if (document.hidden) {
            blinkMsg = msg;
          }
          if ("Notification" in window && Notification.permission === "granted") {
            try {
              const notif = new Notification("APROVA · Pomodoro", { body: msg });
              notif.addEventListener("click", () => {
                window.focus();
              });
            } catch {
              // ignore notification constructor errors
            }
          }
        }
      });
      const snap = getTimerSnapshot(me.id);
      if (blinkMsg !== "" && document.hidden) {
        blinkToggle = !blinkToggle;
        document.title = blinkToggle ? `⏰ ${blinkMsg}` : baseTitle;
      } else if (snap !== null && !snap.paused) {
        document.title = `${fmtClock(snap.shown)} · Aprova`;
      } else {
        document.title = baseTitle;
      }
      if (snap === null || route.name === "estudar") {
        setTimerPillText("");
      } else {
        setTimerPillText(
          `${snap.phase === "focus" ? "Foco" : "Pausa"} · ${fmtClock(snap.shown)}${snap.paused ? " (pausado)" : ""}`,
        );
      }
    }, 500);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [me, route.name, toast, baseTitle]);

  useEffect(() => {
    const onDocClick = (e: MouseEvent): void => {
      const inMenu = e.composedPath().some((node) => {
        if (!("className" in node)) {
          return false;
        }
        return String(node.className).includes("menu-wrap");
      });
      if (!inMenu) {
        setBellOpen(false);
        setUserMenuOpen(false);
      }
    };
    document.addEventListener("click", onDocClick);
    return () => {
      document.removeEventListener("click", onDocClick);
    };
  }, []);

  if (!ready) {
    return (
      <div
        style={{
          display: "grid",
          placeItems: "center",
          minHeight: "60vh",
          color: "var(--ink)",
          fontWeight: 700,
          fontFamily: "system-ui",
        }}
      >
        Carregando o APROVA…
      </div>
    );
  }

  if (me === undefined) {
    const authPage = route.name === "privacidade" ? (
      <PrivacyPage />
    ) : route.name === "cadastro" ? (
      <SignupPage />
    ) : route.name === "recuperar" ? (
      <RecoverPage />
    ) : (
      <LoginPage />
    );
    return (
      <>
        <div className="sr" role="status" aria-live="polite">{routeAnnouncement}</div>
        {authPage}
        <ModalHost />
        <ToastHost />
      </>
    );
  }

  const activeRoute: RouteName = route.name !== null && !AUTH_ROUTES.has(route.name) ? route.name : "inicio";
  const navCurrent = navKeyFor(activeRoute);
  const myXp = totalXp(db, me.id);
  const lv = computeLevel(myXp);
  const myNotifs = db.notifs.filter((n) => n.to === me.id).toSorted((a, b) => b.at - a.at).slice(0, 25);
  const unreadCount = db.notifs.filter((n) => n.to === me.id && !n.read).length;

  const renderView = (): ReactElement => {
    if (activeRoute === "estudar") {
      return <StudyPage />;
    }
    if (activeRoute === "comunidade") {
      return <CommunityPage />;
    }
    if (activeRoute === "mensagens") {
      return <MessagesPage arg={route.arg} />;
    }
    if (activeRoute === "post") {
      return <PostDetailPage arg={route.arg} />;
    }
    if (activeRoute === "duvidas") {
      return <QaListPage />;
    }
    if (activeRoute === "duvida") {
      return <QaDetailPage arg={route.arg} />;
    }
    if (activeRoute === "biblioteca") {
      return <LibraryPage />;
    }
    if (activeRoute === "ranking") {
      return <RankingPage />;
    }
    if (activeRoute === "perfil") {
      return <ProfilePage arg={route.arg} />;
    }
    if (activeRoute === "busca") {
      return <SearchPage />;
    }
    if (activeRoute === "configuracoes") {
      return <SettingsPage />;
    }
    if (activeRoute === "privacidade") {
      return <PrivacyPage />;
    }
    return <HomePage />;
  };

  return (
    <div className="app">
      <aside className="sidebar" aria-label="Navegação principal">
        <a className="brand" href="#inicio" aria-label="APROVA, início">
          <AprovaLogo size={38} />
          <span>Aprova</span>
        </a>
        <nav className="nav">
          {NAV_ITEMS.map(([id, label, ic]) => (
            <a key={id} href={`#${id}`} aria-current={navCurrent === id ? "page" : undefined}>
              <Icon name={ic} />
              <span>{label}</span>
              {id === "mensagens" && unreadMsgs > 0 ? (
                <span className="nav-badge" aria-label={`${String(unreadMsgs)} mensagens não lidas`}>
                  {unreadMsgs > 99 ? "99+" : unreadMsgs}
                </span>
              ) : null}
            </a>
          ))}
        </nav>
        <div className="side-card">
          <Icon name="trophy" />
          <b>Continue firme!</b>
          <span className="small muted">
            Nível {lv.level} · {lv.name}.
            <br />
            Faltam {fmtNum(lv.toNext)} XP para o próximo.
          </span>
          <a className="btn sm" href="#ranking">
            Ver conquistas <Icon name="arrow" />
          </a>
        </div>
        <nav className="nav">
          <a href="#configuracoes" aria-current={navCurrent === "configuracoes" ? "page" : undefined}>
            <Icon name="sliders" />
            <span className="small">Configurações</span>
          </a>
        </nav>
      </aside>

      <main className="main">
        {isCloudUser ? <div className="small muted" role="status" aria-live="polite">{cloudStatus === "saving" ? "Salvando na nuvem…" : cloudStatus === "error" ? "Falha ao salvar. A alteração foi desfeita; recarregue para tentar novamente." : "Dados privados · Salvos na nuvem"}</div> : null}
        <div className="sr" role="status" aria-live="polite">{routeAnnouncement}</div>
        {corruptedBackup === null ? null : (
          <div className="note" role="alert" style={{ marginBottom: 16 }}>
            <div className="row wrap between" style={{ gap: 10 }}>
              <span>
                Os dados salvos neste navegador estavam corrompidos. Guardamos uma cópia de segurança sem sobrescrever.
              </span>
              <div className="row wrap">
                <button
                  type="button"
                  className="btn soft sm"
                  onClick={() => {
                    void (async () => {
                      try {
                        await navigator.clipboard.writeText(corruptedBackup);
                        toast("Cópia dos dados corrompidos copiada.", "ok");
                      } catch {
                        toast("Não foi possível copiar automaticamente.", "error");
                      }
                    })();
                  }}
                >
                  Copiar cópia de segurança
                </button>
                <button type="button" className="btn ghost sm" onClick={dismissCorruptedBackup}>
                  Fechar aviso
                </button>
              </div>
            </div>
          </div>
        )}
        <header className="topbar">
          <form
            className="search"
            role="search"
            onSubmit={(e) => {
              e.preventDefault();
              setQuery(searchText.trim());
              navigate("#busca");
            }}
          >
            <label className="sr" htmlFor="gsearch">Pesquisar estudantes e conteúdos</label>
            <Icon name="search" />
            <input
              id="gsearch"
              type="search"
              placeholder="Pesquisar estudantes e conteúdos"
              autoComplete="off"
              value={searchText}
              onChange={(e) => {
                setSearchText(e.target.value);
              }}
            />
          </form>
          <div className="top-actions">
            <button
              type="button"
              className="icon-btn mobile-search-btn"
              aria-label="Pesquisar estudantes e conteúdos"
              onClick={() => {
                navigate("#busca");
              }}
            >
              <Icon name="search" />
            </button>
            {timerPillText === "" ? null : (
              <a className="btn soft sm" href="#estudar">
                <Icon name="timer" /> {timerPillText}
              </a>
            )}
            <button
              type="button"
              className="icon-btn"
              aria-label="Alternar tema claro e escuro"
              onClick={toggleTheme}
            >
              <Icon name={dark ? "sun" : "moon"} />
            </button>
            <div className="menu-wrap">
              <button
                type="button"
                className="icon-btn"
                aria-label="Notificações"
                aria-haspopup="true"
                onClick={() => {
                  setUserMenuOpen(false);
                  setBellOpen((v) => !v);
                }}
              >
                <Icon name="bell" />
                {unreadCount > 0 ? (
                  <span className="dot">{unreadCount > 9 ? "9+" : unreadCount}</span>
                ) : null}
              </button>
              {bellOpen ? (
                <div className="pop">
                  <div className="row between" style={{ padding: "8px 12px" }}>
                    <h3>Notificações</h3>
                    <button
                      type="button"
                      className="link small"
                      onClick={() => {
                        mutate((draft) => {
                          for (const n of draft.notifs) {
                            if (n.to === me.id) {
                              n.read = true;
                            }
                          }
                        });
                        setBellOpen(false);
                      }}
                    >
                      Marcar como lidas
                    </button>
                  </div>
                  {myNotifs.length > 0 ? (
                    myNotifs.map((n) => {
                      const isPendingReq =
                        n.type === "follow_request" &&
                        n.from !== null &&
                        hasPendingFollowRequest(db, n.from, me.id);
                      return (
                        <div key={n.id} className={n.read ? "" : "unread"} style={{ borderRadius: 12 }}>
                          <a
                            href={n.link === "" ? "#inicio" : n.link}
                            onClick={() => {
                              mutate((draft) => {
                                const target = draft.notifs.find((x) => x.id === n.id);
                                if (target !== undefined) {
                                  target.read = true;
                                }
                              });
                              setBellOpen(false);
                            }}
                          >
                            {n.from === null ? (
                              <div className="avatar sm" style={{ background: "var(--primary)" }}>
                                <Icon name="zap" />
                              </div>
                            ) : (
                              <UserAvatar user={getUser(db, n.from)} size="sm" />
                            )}
                            <div className="grow small">
                              {n.text} <DemoTag demo={n.demo} />
                              <div className="tiny muted">{fmtAgo(n.at)}</div>
                            </div>
                          </a>
                          {isPendingReq && n.from !== null ? (
                            <div className="row" style={{ padding: "0 12px 10px 52px", gap: 8 }}>
                              <button
                                type="button"
                                className="btn sm"
                                onClick={() => {
                                  const requesterId = n.from;
                                  if (requesterId === null) {
                                    return;
                                  }
                                  const ok = mutate((draft) => {
                                    approveFollowRequest(draft, me.id, requesterId);
                                    const target = draft.notifs.find((x) => x.id === n.id);
                                    if (target !== undefined) {
                                      target.read = true;
                                    }
                                  });
                                  if (ok) {
                                    toast("Pedido aceito.", "ok");
                                  }
                                }}
                              >
                                Aceitar
                              </button>
                              <button
                                type="button"
                                className="btn ghost sm"
                                onClick={() => {
                                  const requesterId = n.from;
                                  if (requesterId === null) {
                                    return;
                                  }
                                  const ok = mutate((draft) => {
                                    rejectFollowRequest(draft, me.id, requesterId);
                                    const target = draft.notifs.find((x) => x.id === n.id);
                                    if (target !== undefined) {
                                      target.read = true;
                                    }
                                  });
                                  if (ok) {
                                    toast("Pedido recusado.");
                                  }
                                }}
                              >
                                Recusar
                              </button>
                            </div>
                          ) : null}
                        </div>
                      );
                    })
                  ) : (
                    <div className="empty small">Nada por aqui ainda.</div>
                  )}
                </div>
              ) : null}
            </div>
            <div className="menu-wrap">
              <button
                type="button"
                className="icon-btn"
                style={{ padding: 0, border: 0 }}
                aria-label="Menu da conta"
                onClick={() => {
                  setBellOpen(false);
                  setUserMenuOpen((v) => !v);
                }}
              >
                <UserAvatar user={me} />
              </button>
              {userMenuOpen ? (
                <div className="pop" style={{ width: 220 }}>
                  <a
                    href="#perfil"
                    onClick={() => {
                      setUserMenuOpen(false);
                    }}
                  >
                    <Icon name="user" /> Meu perfil
                  </a>
                  <a
                    href="#configuracoes"
                    onClick={() => {
                      setUserMenuOpen(false);
                    }}
                  >
                    <Icon name="sliders" /> Configurações
                  </a>
                  <button
                    type="button"
                    className="item"
                    onClick={() => {
                      setUserMenuOpen(false);
                      openSupportModal(openModal);
                    }}
                  >
                    <Icon name="heart" /> Apoiar
                  </button>
                  <button
                    type="button"
                    className="item"
                    onClick={() => {
                      setUserMenuOpen(false);
                      logout();
                    }}
                  >
                    <Icon name="logout" /> Sair
                  </button>
                </div>
              ) : null}
            </div>
          </div>
        </header>
        <div className="view" key={`${activeRoute}-${route.arg}`}>
          {renderView()}
        </div>
      </main>

      <nav className="bottomnav" aria-label="Navegação principal">
        <a href="#inicio" aria-current={navCurrent === "inicio" ? "page" : undefined}>
          <Icon name="home" /><span>Início</span>
        </a>
        <a href="#comunidade" aria-current={navCurrent === "comunidade" ? "page" : undefined}>
          <Icon name="users" /><span>Comunidade</span>
        </a>
        <a href="#estudar" className="mid" aria-current={navCurrent === "estudar" ? "page" : undefined}>
          <span className="c"><Icon name="timer" /></span><span>Estudar</span>
        </a>
        <a href="#duvidas" aria-current={navCurrent === "duvidas" ? "page" : undefined}>
          <Icon name="help" /><span>Dúvidas</span>
        </a>
        <button
          type="button"
          aria-haspopup="dialog"
          onClick={() => {
            setSheetOpen(true);
          }}
        >
          <Icon name="menu" /><span>Mais{unreadMsgs > 0 ? " •" : ""}</span>
        </button>
      </nav>

      {sheetOpen ? (
        <div
          className="sheet-bg"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setSheetOpen(false);
            }
          }}
        >
          <div className="sheet" role="dialog" aria-modal="true" aria-label="Mais opções">
            {([
              ["mensagens", "Mensagens", "mail"],
              ["biblioteca", "Biblioteca", "book"],
              ["ranking", "Ranking", "trophy"],
              ["perfil", "Meu perfil", "user"],
              ["configuracoes", "Configurações", "sliders"],
            ] as const).map(([id, lbl, ic]) => (
              <a
                key={id}
                href={`#${id}`}
                onClick={() => {
                  setSheetOpen(false);
                }}
              >
                <Icon name={ic} /> {lbl}
              </a>
            ))}
            <button
              type="button"
              onClick={() => {
                toggleTheme();
                setSheetOpen(false);
              }}
            >
              <Icon name="moon" /> Alternar tema
            </button>
            <button
              type="button"
              onClick={() => {
                setSheetOpen(false);
                openSupportModal(openModal);
              }}
            >
              <Icon name="heart" /> Apoiar o APROVA
            </button>
            <button
              type="button"
              onClick={() => {
                setSheetOpen(false);
                logout();
              }}
            >
              <Icon name="logout" /> Sair
            </button>
          </div>
        </div>
      ) : null}

      <ModalHost />
      <ToastHost />
    </div>
  );
}

export function AprovaApp(): ReactElement {
  return (
    <AprovaProvider>
      <AprovaInner />
    </AprovaProvider>
  );
}
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useState } from "react";
import type { ReactElement } from "react";

import { supabase } from "@/integrations/supabase/client";
import { deleteMyAccount } from "@/lib/account.functions";

import { syncCloudProfile, translateAuthError } from "../cloudAuth";
import {
  PBKDF2_ITERATIONS,
  deleteUserAccount,
  exportUserData,
  getUser,
  hashPassword,
  lsDel,
  recordsOf,
  toggleMuteUser,
  uid,
  unblockUser,
  validateName,
  validatePassword,
  validateUsername,
  verifyPassword,
} from "../core";
import { Icon } from "../icons";
import { useAprova } from "../store";
import { openSupportModal } from "../support";
import type { ThemeMode } from "../types";
import { openExamDateModal } from "./HomePage";
import { openPrivacyModal } from "./SocialPages";
import { pendingKey, timerKey } from "./StudyPage";

interface AccountErrors {
  name?: string;
  username?: string;
}

interface PasswordErrors {
  current?: string;
  next?: string;
  confirm?: string;
}

function DeleteAccountForm({
  user,
  isCloudUser,
  mutate,
  closeModal,
  logout,
}: {
  user: NonNullable<ReturnType<typeof useAprova>["me"]>;
  isCloudUser: boolean;
  mutate: ReturnType<typeof useAprova>["mutate"];
  closeModal: ReturnType<typeof useAprova>["closeModal"];
  logout: ReturnType<typeof useAprova>["logout"];
}): ReactElement {
  const deleteAccountFn = useServerFn(deleteMyAccount);
  const [pw, setPw] = useState("");
  const [confirmText, setConfirmText] = useState("");
  const [needsPassword, setNeedsPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  useEffect(() => {
    if (!isCloudUser) {
      return () => {
        // noop
      };
    }
    let active = true;
    void (async () => {
      const { data } = await supabase.auth.getUser();
      const providers: unknown = data.user?.app_metadata["providers"];
      if (active) {
        setNeedsPassword(Array.isArray(providers) && providers.includes("email"));
      }
    })();
    return () => {
      active = false;
    };
  }, [isCloudUser]);

  const removeCloudAccount = async (): Promise<boolean> => {
    if (confirmText.trim().toUpperCase() !== "EXCLUIR") {
      setErr("Digite EXCLUIR para confirmar.");
      return false;
    }
    if (needsPassword) {
      if (pw === "") {
        setErr("Informe sua senha para confirmar.");
        return false;
      }
      const { error: signInErr } = await supabase.auth.signInWithPassword({
        email: user.email,
        password: pw,
      });
      if (signInErr !== null) {
        setErr("Senha incorreta.");
        return false;
      }
    }
    try {
      await deleteAccountFn();
    } catch {
      setErr("Não foi possível excluir a conta agora. Tente novamente em instantes.");
      return false;
    }
    return true;
  };

  return (
    <form
      className="stack"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        if (busy) {
          return;
        }
        void (async () => {
          setBusy(true);
          setErr("");
          if (isCloudUser) {
            const removed = await removeCloudAccount();
            if (!removed) {
              setBusy(false);
              return;
            }
          } else {
            const check = await verifyPassword(pw, user);
            if (!check.ok) {
              setErr("Senha incorreta.");
              setBusy(false);
              return;
            }
          }
          const id = user.id;
          mutate((draft) => {
            deleteUserAccount(draft, id);
          });
          lsDel(timerKey(id));
          lsDel(pendingKey(id));
          closeModal();
          logout();
        })();
      }}
    >
      <div className="note">
        Esta ação é permanente: sua conta e seu login são removidos e não podem ser recuperados.
      </div>
      {isCloudUser ? (
        <div className="field">
          <label htmlFor="f-del-confirm">Digite EXCLUIR para confirmar</label>
          <input
            className="input"
            id="f-del-confirm"
            type="text"
            autoComplete="off"
            placeholder="EXCLUIR"
            value={confirmText}
            onChange={(e) => {
              setConfirmText(e.target.value);
            }}
          />
        </div>
      ) : null}
      {!isCloudUser || needsPassword ? (
        <div className={err === "" ? "field" : "field bad"}>
          <label htmlFor="f-del-pw">Confirme sua senha</label>
          <input
            className="input"
            id="f-del-pw"
            type="password"
            autoComplete="current-password"
            value={pw}
            onChange={(e) => {
              setPw(e.target.value);
            }}
          />
        </div>
      ) : null}
      {err === "" ? null : (
        <div className="err" role="alert">
          {err}
        </div>
      )}
      <div className="modal-f">
        <button className="btn danger" type="submit" disabled={busy}>
          {busy ? "Excluindo..." : "Excluir definitivamente"}
        </button>
      </div>
    </form>
  );
}

export function SettingsPage(): ReactElement {
  const { db, me, isCloudUser, mutate, setTheme, openModal, closeModal, toast, confirm, logout } =
    useAprova();
  const [name, setName] = useState(me?.name ?? "");
  const [username, setUsername] = useState(me?.username ?? "");
  const [accErrs, setAccErrs] = useState<AccountErrors>({});

  const [curPw, setCurPw] = useState("");
  const [nextPw, setNextPw] = useState("");
  const [confPw, setConfPw] = useState("");
  const [pwErrs, setPwErrs] = useState<PasswordErrors>({});
  const [pwBusy, setPwBusy] = useState(false);

  const [nSocial, setNSocial] = useState(me?.settings.notif.social !== false);
  const [nAnswers, setNAnswers] = useState(me?.settings.notif.answers !== false);
  const [nSystem, setNSystem] = useState(me?.settings.notif.system !== false);

  if (me === undefined) {
    return <div />;
  }

  const hasDemo = recordsOf(db, me.id).some((r) => r.demo);
  const p = me.privacy;
  const th = me.settings.theme;
  const profileVisLabel =
    p.profile === "public" ? "todos" : p.profile === "followers" ? "só seguidores" : "só você";
  const blockedUsers = db.blocks
    .filter((b) => b.a === me.id)
    .map((b) => getUser(db, b.b))
    .filter((u) => u !== undefined);
  const mutedUsers = db.mutes
    .filter((m) => m.a === me.id)
    .map((m) => getUser(db, m.b))
    .filter((u) => u !== undefined);

  const saveAccount = async (e: React.SyntheticEvent<HTMLFormElement>): Promise<void> => {
    e.preventDefault();
    const cleanUn = username.trim().toLowerCase();
    const errs: AccountErrors = {};
    const ne = validateName(name);
    if (ne !== null) {
      errs.name = ne;
    }
    const ue = validateUsername(cleanUn);
    if (ue !== null) {
      errs.username = ue;
    } else if (db.users.some((x) => x.username === cleanUn && x.id !== me.id)) {
      errs.username = "Este nome de usuário já está em uso.";
    }
    setAccErrs(errs);
    if (errs.name !== undefined || errs.username !== undefined) {
      return;
    }
    if (isCloudUser) {
      const res = await syncCloudProfile({ ...me, name: name.trim(), username: cleanUn });
      if (!res.ok) {
        setAccErrs({ username: res.error ?? "Não foi possível salvar." });
        return;
      }
    }
    mutate((draft) => {
      const u = getUser(draft, me.id);
      if (u !== undefined) {
        u.name = name.trim();
        u.username = cleanUn;
      }
    });
    toast("Conta atualizada.", "ok");
  };

  const savePassword = async (e: React.SyntheticEvent<HTMLFormElement>): Promise<void> => {
    e.preventDefault();
    const errs: PasswordErrors = {};
    if (isCloudUser) {
      if (curPw.trim() === "") {
        errs.current = "Informe sua senha atual.";
      }
    } else {
      const curCheck = await verifyPassword(curPw, me);
      if (!curCheck.ok) {
        errs.current = me.pw === undefined ? "Conta sem senha." : "Senha atual incorreta.";
      }
    }
    const pe = validatePassword(nextPw);
    if (pe !== null) {
      errs.next = pe;
    } else if (nextPw !== confPw) {
      errs.confirm = "As senhas não coincidem.";
    }
    setPwErrs(errs);
    if (errs.current !== undefined || errs.next !== undefined || errs.confirm !== undefined) {
      return;
    }
    setPwBusy(true);
    try {
      if (isCloudUser) {
        const { error } = await supabase.auth.updateUser({
          password: nextPw,
          current_password: curPw,
        });
        if (error !== null) {
          setPwErrs({ current: translateAuthError(error.message) });
          return;
        }
        setCurPw("");
        setNextPw("");
        setConfPw("");
        toast("Senha alterada.", "ok");
        return;
      }
      const salt = uid("s");
      const hashed = await hashPassword(nextPw, salt, PBKDF2_ITERATIONS);
      mutate((draft) => {
        const u = getUser(draft, me.id);
        if (u !== undefined) {
          u.salt = salt;
          u.pw = hashed;
          u.pwIter = PBKDF2_ITERATIONS;
        }
      });
      setCurPw("");
      setNextPw("");
      setConfPw("");
      toast("Senha alterada.", "ok");
    } catch {
      setPwErrs({ current: "Não foi possível alterar a senha agora. Tente novamente." });
    } finally {
      setPwBusy(false);
    }
  };

  const copyData = async (): Promise<void> => {
    const txt = JSON.stringify(exportUserData(db, me.id), null, 2);
    try {
      await navigator.clipboard.writeText(txt);
      toast("Dados copiados para a área de transferência.", "ok");
    } catch {
      openModal({
        title: "Seus dados",
        size: "wide",
        content: (
          <div className="stack">
            <textarea
              className="input"
              rows={16}
              readOnly
              value={txt}
              style={{ fontFamily: "monospace", fontSize: ".78rem" }}
            />
            <p className="small muted">Selecione tudo e copie.</p>
          </div>
        ),
      });
    }
  };

  const openDeleteModal = (): void => {
    openModal({
      title: "Excluir conta",
      size: "narrow",
      content: (
        <DeleteAccountForm
          user={me}
          isCloudUser={isCloudUser}
          mutate={mutate}
          closeModal={closeModal}
          logout={logout}
        />
      ),
    });
  };

  const themeOptions: ReadonlyArray<readonly [ThemeMode, string, string]> = [
    ["light", "sun", "Claro"],
    ["dark", "moon", "Escuro"],
    ["system", "globe", "Automático"],
  ];

  return (
    <div>
      <div className="page-head">
        <div>
          <h1>Configurações</h1>
          <p>Conta, aparência, privacidade e dados.</p>
        </div>
      </div>
      <div className="stack lg" style={{ maxWidth: 760 }}>
        <section className="card">
          <div className="card-h">
            <h2><Icon name="heart" /> Apoiar o APROVA</h2>
            {me.supporter === true ? <span className="pill"><Icon name="heart" fill /> Apoiador</span> : null}
          </div>
          <p className="small muted">
            O app é grátis. Se ele ajuda nos seus estudos, um PIX direto mantém o projeto no ar.
          </p>
          <button
            type="button"
            className="btn"
            style={{ marginTop: 10 }}
            onClick={() => {
              openSupportModal(openModal);
            }}
          >
            <Icon name="heart" /> Apoiar com PIX
          </button>
        </section>
        <section className="card">
          <div className="card-h">
            <h2><Icon name="user" /> Conta</h2>
          </div>
          <form className="stack" noValidate onSubmit={(e) => void saveAccount(e)}>
            <div className="form-grid">
              <div className={accErrs.name === undefined ? "field" : "field bad"}>
                <label htmlFor="f-set-name">Nome</label>
                <input className="input" id="f-set-name" maxLength={50} value={name} onChange={(e) => { setName(e.target.value); }} />
                {accErrs.name === undefined ? null : <div className="err" role="alert">{accErrs.name}</div>}
              </div>
              <div className={accErrs.username === undefined ? "field" : "field bad"}>
                <label htmlFor="f-set-un">Nome de usuário</label>
                <input className="input" id="f-set-un" maxLength={20} value={username} onChange={(e) => { setUsername(e.target.value); }} />
                {accErrs.username === undefined ? null : <div className="err" role="alert">{accErrs.username}</div>}
              </div>
              <div className="field full">
                <label htmlFor="f-set-email">E-mail</label>
                <input className="input" id="f-set-email" type="email" value={me.email} disabled />
              </div>
            </div>
            <div>
              <button className="btn" type="submit">Salvar conta</button>
            </div>
          </form>
        </section>

        <section className="card">
          <div className="card-h">
            <h2><Icon name="lock" /> Alterar senha</h2>
          </div>
          <form className="stack" noValidate onSubmit={(e) => void savePassword(e)}>
            <div className="form-grid">
              <div className={pwErrs.current === undefined ? "field full" : "field full bad"}>
                <label htmlFor="f-pw-cur">Senha atual</label>
                <input className="input" id="f-pw-cur" type="password" autoComplete="current-password" value={curPw} onChange={(e) => { setCurPw(e.target.value); }} />
                {pwErrs.current === undefined ? null : <div className="err" role="alert">{pwErrs.current}</div>}
              </div>
              <div className={pwErrs.next === undefined ? "field" : "field bad"}>
                <label htmlFor="f-pw-next">Nova senha</label>
                <input className="input" id="f-pw-next" type="password" autoComplete="new-password" value={nextPw} onChange={(e) => { setNextPw(e.target.value); }} />
                {pwErrs.next === undefined ? null : <div className="err" role="alert">{pwErrs.next}</div>}
              </div>
              <div className={pwErrs.confirm === undefined ? "field" : "field bad"}>
                <label htmlFor="f-pw-conf">Confirmar nova senha</label>
                <input className="input" id="f-pw-conf" type="password" autoComplete="new-password" value={confPw} onChange={(e) => { setConfPw(e.target.value); }} />
                {pwErrs.confirm === undefined ? null : <div className="err" role="alert">{pwErrs.confirm}</div>}
              </div>
            </div>
            <div>
              <button className="btn" type="submit" disabled={pwBusy}>
                {pwBusy ? "Alterando..." : "Alterar senha"}
              </button>
            </div>
          </form>
        </section>

        <section className="card">
          <div className="card-h">
            <h2><Icon name="sun" /> Aparência</h2>
          </div>
          <div className="seg" role="radiogroup" aria-label="Tema">
            {themeOptions.map(([v, ic, lbl]) => (
              <button
                key={v}
                type="button"
                className="chip"
                aria-pressed={th === v}
                onClick={() => {
                  setTheme(v);
                }}
              >
                <Icon name={ic} /> {lbl}
              </button>
            ))}
          </div>
        </section>

        <section className="card">
          <div className="card-h">
            <h2><Icon name="shield" /> Privacidade</h2>
          </div>
          <p className="small muted">
            Registros privados nunca aparecem para outros estudantes. As opções abaixo controlam o perfil e os novos registros.
          </p>
          <button
            type="button"
            className="btn soft"
            style={{ marginTop: 10 }}
            onClick={() => {
              openPrivacyModal(me, openModal, closeModal, mutate, toast);
            }}
          >
            Ajustar privacidade do perfil
          </button>
          <p className="small muted" style={{ marginTop: 10 }}>
            Visibilidade atual: <b>{profileVisLabel}</b>. Novos registros:{" "}
            <b>{p.defaultVisibility === "public" ? "públicos" : "privados"}</b>.
          </p>
          <div style={{ marginTop: 10 }}>
            <a className="link small" href="#privacidade">
              <Icon name="file" /> Ler política de privacidade e termos de uso
            </a>
          </div>
        </section>

        <section className="card">
          <div className="card-h">
            <h2><Icon name="users" /> Moderação e bloqueios</h2>
          </div>
          <div className="stack">
            <div>
              <b className="small">Usuários bloqueados ({blockedUsers.length})</b>
              {blockedUsers.length > 0 ? (
                <div className="stack" style={{ marginTop: 8 }}>
                  {blockedUsers.map((u) => (
                    <div className="row between" key={u.id}>
                      <span className="small">
                        <b>{u.name}</b> <span className="muted">@{u.username}</span>
                      </span>
                      <button
                        type="button"
                        className="btn ghost sm"
                        onClick={() => {
                          const ok = mutate((draft) => {
                            unblockUser(draft, me.id, u.id);
                          });
                          if (ok) {
                            toast(`${u.name} desbloqueado.`, "ok");
                          }
                        }}
                      >
                        Desbloquear
                      </button>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="small muted" style={{ marginTop: 4 }}>Nenhum usuário bloqueado.</p>
              )}
            </div>
            <div>
              <b className="small">Usuários silenciados ({mutedUsers.length})</b>
              {mutedUsers.length > 0 ? (
                <div className="stack" style={{ marginTop: 8 }}>
                  {mutedUsers.map((u) => (
                    <div className="row between" key={u.id}>
                      <span className="small">
                        <b>{u.name}</b> <span className="muted">@{u.username}</span>
                      </span>
                      <button
                        type="button"
                        className="btn ghost sm"
                        onClick={() => {
                          const ok = mutate((draft) => {
                            toggleMuteUser(draft, me.id, u.id);
                          });
                          if (ok) {
                            toast(`${u.name} reativado no feed.`, "ok");
                          }
                        }}
                      >
                        Reativar no feed
                      </button>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="small muted" style={{ marginTop: 4 }}>Nenhum usuário silenciado.</p>
              )}
            </div>
          </div>
        </section>

        <section className="card">
          <div className="card-h">
            <h2><Icon name="bell" /> Notificações</h2>
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              mutate((draft) => {
                const u = getUser(draft, me.id);
                if (u !== undefined) {
                  u.settings.notif = { social: nSocial, answers: nAnswers, system: nSystem };
                }
              });
              toast("Preferências salvas.", "ok");
            }}
          >
            <label className="switch">
              <span>
                Interações sociais
                <div className="small muted">Curtidas, comentários e novos seguidores</div>
              </span>
              <input type="checkbox" checked={nSocial} onChange={(e) => { setNSocial(e.target.checked); }} />
            </label>
            <label className="switch">
              <span>
                Dúvidas e respostas
                <div className="small muted">Respostas e soluções marcadas</div>
              </span>
              <input type="checkbox" checked={nAnswers} onChange={(e) => { setNAnswers(e.target.checked); }} />
            </label>
            <label className="switch">
              <span>
                Sistema e conquistas
                <div className="small muted">Metas, níveis e medalhas</div>
              </span>
              <input type="checkbox" checked={nSystem} onChange={(e) => { setNSystem(e.target.checked); }} />
            </label>
            <button className="btn" type="submit" style={{ marginTop: 8 }}>
              Salvar preferências
            </button>
          </form>
        </section>

        <section className="card">
          <div className="card-h">
            <h2><Icon name="calendar" /> Prova</h2>
          </div>
          <p className="small muted">
            A data do ENEM é configurada por você, a partir do calendário oficial do Inep.
          </p>
          <button
            type="button"
            className="btn soft"
            style={{ marginTop: 10 }}
            onClick={() => {
              openExamDateModal(me, openModal, closeModal, mutate, toast);
            }}
          >
            Definir data da prova
          </button>
        </section>

        <section className="card">
          <div className="card-h">
            <h2><Icon name="download" /> Meus dados</h2>
          </div>
          <div className="stack">
            <p className="small muted">
              {isCloudUser ? "Seus estudos, perguntas, biblioteca e publicações ficam na nuvem, privados para sua conta e disponíveis em outros dispositivos." : "Os dados de demonstração ficam apenas neste navegador."}
            </p>
            <div className="row wrap">
              <button
                type="button"
                className="btn soft"
                onClick={() => {
                  void copyData();
                }}
              >
                <Icon name="file" /> Copiar meus dados (JSON)
              </button>
              {hasDemo ? (
                <button
                  type="button"
                  className="btn ghost"
                  onClick={() => {
                  void (async () => {
                    const yes = await confirm({
                      title: "Remover dados de demonstração?",
                      text: "As sessões fictícias do seu painel serão apagadas. Seus registros reais continuam.",
                      ok: "Remover",
                    });
                      if (yes) {
                        mutate((draft) => {
                          draft.records = draft.records.filter((r) => !(r.userId === me.id && r.demo));
                          draft.xp = draft.xp.filter(
                            (x) =>
                              !(
                                x.userId === me.id &&
                                /^(?:rec-|daily-)/u.test(x.ref) &&
                                !draft.records.some((r) => `rec-${r.id}` === x.ref) &&
                                x.type !== "goal"
                              ),
                          );
                        });
                        toast("Dados de demonstração removidos.", "ok");
                      }
                  })();
                  }}
                >
                  Remover meus dados de demonstração
                </button>
              ) : null}
            </div>
          </div>
        </section>

        <section className="card">
          <div className="card-h">
            <h2 style={{ color: "var(--bad)" }}>Zona de risco</h2>
          </div>
          <div className="row wrap between">
            <span className="small muted" style={{ maxWidth: "46ch" }}>
              Excluir a conta apaga seu perfil, fotos, registros, dúvidas e materiais da nuvem.
            </span>
            <button type="button" className="btn danger" onClick={openDeleteModal}>
              Excluir minha conta
            </button>
          </div>
        </section>

        <section className="card flat">
          <h3>Sobre o APROVA</h3>
          <ul className="small muted" style={{ paddingLeft: 18, margin: "8px 0 0" }}>
            <li>Contas na nuvem guardam dados e fotos com acesso privado por usuário. Alterações precisam de conexão para serem salvas.</li>
            <li>Senhas são protegidas pelo serviço de autenticação; a recuperação é feita por e-mail.</li>
            <li>Os sons são sintetizados no navegador, não são gravações.</li>
            <li>Dados fictícios de demonstração não são importados para sua conta na nuvem.</li>
          </ul>
        </section>
      </div>
    </div>
  );
}
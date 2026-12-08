import { useState } from "react";
import type { ReactElement, ReactNode } from "react";

import { supabase } from "@/integrations/supabase/client";

import { startOAuthSignIn, translateAuthError } from "../cloudAuth";
import {
  PBKDF2_ITERATIONS,
  getUser,
  hashPassword,
  validateEmail,
  validateName,
  validatePassword,
  validateUsername,
  verifyPassword,
} from "../core";
import { AuthArtwork } from "../components/AuthArtwork";
import { Icon } from "../icons";
import { useAprova } from "../store";

const HIGHLIGHTS: ReadonlyArray<readonly [string, string]> = [
  ["bar", "Acompanhe seu progresso"],
  ["target", "Estude com foco e produtividade"],
  ["trophy", "Registre dúvidas e monte sua biblioteca"],
  ["gradCap", "Conquiste medalhas e acumule XP"],
];

function OAuthButtons({
  busy,
  onBusyChange,
  onError,
}: {
  busy: boolean;
  onBusyChange: (next: boolean) => void;
  onError: (msg: string) => void;
}): ReactElement {
  const runProvider = async (provider: "google" | "lovable"): Promise<void> => {
    onError("");
    onBusyChange(true);
    const res = await startOAuthSignIn(provider);
    if (!res.ok) {
      onBusyChange(false);
      onError(res.error ?? "Não foi possível entrar com este provedor.");
    }
  };

  return (
    <>
      <div className="auth-divider">ou continue com</div>
      <div className="auth-oauth-row">
        <button
          className="auth-oauth-btn"
          type="button"
          disabled={busy}
          onClick={() => {
            void runProvider("google");
          }}
        >
          <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
            <path
              fill="#4285F4"
              d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.4h6.5a5.5 5.5 0 0 1-2.4 3.6v3h3.9c2.3-2.1 3.5-5.2 3.5-8.7z"
            />
            <path
              fill="#34A853"
              d="M12 24c3.2 0 6-1.1 8-3l-3.9-3c-1.1.7-2.5 1.2-4.1 1.2-3.2 0-5.8-2.1-6.8-5H1.2v3.1A12 12 0 0 0 12 24z"
            />
            <path
              fill="#FBBC05"
              d="M5.2 14.2a7.2 7.2 0 0 1 0-4.4V6.7H1.2a12 12 0 0 0 0 10.6l4-3.1z"
            />
            <path
              fill="#EA4335"
              d="M12 4.8c1.8 0 3.4.6 4.6 1.8l3.5-3.5A12 12 0 0 0 1.2 6.7l4 3.1c1-2.9 3.6-5 6.8-5z"
            />
          </svg>
          <span>Google</span>
        </button>
        <button
          className="auth-oauth-btn"
          type="button"
          disabled={busy}
          onClick={() => {
            void runProvider("lovable");
          }}
        >
          <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
            <path
              fill="currentColor"
              d="M12 21.35 10.55 20.03C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"
            />
          </svg>
          <span>Lovable</span>
        </button>
      </div>
    </>
  );
}

function AuthFrame({ children }: { children: ReactNode }): ReactElement {
  const { dark, toggleTheme } = useAprova();

  return (
    <div className="auth">
      <AuthArtwork />
      <button
        className="auth-theme"
        type="button"
        aria-label={dark ? "Mudar para tema claro" : "Mudar para tema escuro"}
        title={dark ? "Mudar para tema claro" : "Mudar para tema escuro"}
        onClick={toggleTheme}
      >
        <span className={dark ? "" : "is-active"}><Icon name="sun" /></span>
        <span className={dark ? "is-active" : ""}><Icon name="moon" /></span>
      </button>
      <section className="auth-art">
        <a className="brand" href="#entrar" aria-label="Aprova, página de entrada">
          <svg className="auth-brand-check" viewBox="0 0 36 36" aria-hidden="true">
            <path
              d="M5 19.5 13.5 28 31 8"
              fill="none"
              stroke="currentColor"
              strokeWidth="5.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
          <span>Aprova</span>
        </a>
        <div className="auth-copy">
          <h1>Estude melhor.<span>Conquiste mais.</span></h1>
          <p>
            Sua jornada rumo ao ENEM começa aqui. Organize seus estudos, acompanhe sua evolução e mantenha o foco até o dia da prova.
          </p>
        </div>
        <ul>
          {HIGHLIGHTS.map(([ic, text]) => (
            <li key={ic}>
              <span className="auth-feature-icon"><Icon name={ic} /></span>
              <span>{text}</span>
            </li>
          ))}
        </ul>
      </section>
      <section className="auth-form">{children}</section>
    </div>
  );
}

// The demo account is for local development and previews only; real users sign in with e-mail or OAuth.
const SHOW_DEMO = import.meta.env.DEV || import.meta.env["VITE_ENABLE_DEMO"] === "true";

export function LoginPage(): ReactElement {
  const { db, mutate, loginUser, toast } = useAprova();
  const [id, setId] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [remember, setRemember] = useState(true);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const doCloudLogin = async (rawEmail: string, rawPw: string): Promise<void> => {
    const cleanEmail = rawEmail.trim().toLowerCase();
    const emailErr = validateEmail(cleanEmail);
    if (emailErr !== null) {
      setError(emailErr);
      return;
    }
    if (rawPw.trim() === "") {
      setError("Informe sua senha.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const { error: signInErr } = await supabase.auth.signInWithPassword({
        email: cleanEmail,
        password: rawPw,
      });
      if (signInErr !== null) {
        setError(translateAuthError(signInErr.message));
      }
    } catch {
      setError("Não foi possível entrar agora. Tente de novo.");
    } finally {
      setBusy(false);
    }
  };

  const doDemoLogin = async (): Promise<void> => {
    setBusy(true);
    setError("");
    try {
      const user = db.users.find((u) => u.email === "demo@aprova.app");
      if (user !== undefined && user.salt !== undefined && user.pw !== undefined) {
        const check = await verifyPassword("aprova123", user);
        if (check.ok) {
          if (check.needsUpgrade) {
            const upgraded = await hashPassword("aprova123", user.salt, PBKDF2_ITERATIONS);
            mutate((draft) => {
              const target = getUser(draft, user.id);
              if (target !== undefined) {
                target.pw = upgraded;
                target.pwIter = PBKDF2_ITERATIONS;
              }
            });
          }
          loginUser(user.id, remember);
          return;
        }
      }
      toast("Erro ao entrar na conta de demonstração.", "error");
    } catch {
      toast("Erro ao entrar na conta de demonstração.", "error");
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthFrame>
      <div className="auth-form-stack">
        <form
          className="login-card"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            void doCloudLogin(id, password);
          }}
        >
          <header className="auth-card-head">
            <h1>Bem-vindo de volta</h1>
            <p>Faça login para continuar sua jornada</p>
          </header>
          <div className="field auth-field">
            <label htmlFor="f-id">E-mail</label>
            <div className="auth-input-wrap">
              <Icon name="mail" />
              <input
                className="input"
                id="f-id"
                name="id"
                type="email"
                autoComplete="email"
                placeholder="seu@email.com"
                maxLength={254}
                required
                value={id}
                onChange={(e) => {
                  setId(e.target.value);
                }}
              />
            </div>
          </div>
          <div className="field auth-field">
            <label htmlFor="f-password">Senha</label>
            <div className="auth-input-wrap">
              <Icon name="lock" />
              <input
                className="input"
                id="f-password"
                name="password"
                type={showPassword ? "text" : "password"}
                autoComplete="current-password"
                placeholder="Sua senha"
                maxLength={128}
                required
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                }}
              />
              <button
                className="auth-password-toggle"
                type="button"
                aria-label={showPassword ? "Ocultar senha" : "Mostrar senha"}
                aria-pressed={showPassword}
                onClick={() => {
                  setShowPassword((current) => !current);
                }}
              >
                <Icon name={showPassword ? "eyeOff" : "eye"} />
              </button>
            </div>
          </div>
          <div className="auth-login-options">
            <label className="auth-remember">
              <input
                type="checkbox"
                checked={remember}
                onChange={(e) => {
                  setRemember(e.target.checked);
                }}
              />
              <span className="auth-check" aria-hidden="true"><Icon name="check" /></span>
              <span>Lembrar de mim</span>
            </label>
            <a className="link" href="#recuperar">Esqueceu sua senha?</a>
          </div>
          {error === "" ? null : (
            <div className="err auth-login-error" role="alert">{error}</div>
          )}
          <button className="btn lg auth-submit" type="submit" disabled={busy}>
            {busy ? "Entrando..." : "Entrar"}
          </button>
          <OAuthButtons busy={busy} onBusyChange={setBusy} onError={setError} />
          <p className="auth-signup-prompt">
            Não tem uma conta? <a className="link" href="#cadastro">Cadastre-se</a>
          </p>
        </form>
        {SHOW_DEMO ? (
        <div className="auth-demo-bar">
          <button
            className="auth-demo-link"
            type="button"
            disabled={busy}
            onClick={() => {
              void doDemoLogin().catch(() => {
                toast("Erro ao entrar na conta de demonstração.", "error");
              });
            }}
          >
            <Icon name="zap" /> {busy ? "Entrando..." : "Entrar na conta demo"}
          </button>
          <span className="auth-demo-creds">Modo demonstração local</span>
        </div>
        ) : null}
      </div>
    </AuthFrame>
  );
}

export function SignupPage(): ReactElement {
  const { toast } = useAprova();
  const [name, setName] = useState("");
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPw, setConfirmPw] = useState("");
  const [terms, setTerms] = useState(false);
  const [errors, setErrors] = useState<Partial<Record<string, string>>>({});
  const [formError, setFormError] = useState("");
  const [pendingEmail, setPendingEmail] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const onSubmit = async (e: React.SyntheticEvent<HTMLFormElement>): Promise<void> => {
    e.preventDefault();
    setFormError("");
    const errs: Partial<Record<string, string>> = {};
    const cleanUser = username.trim().toLowerCase();
    const cleanEmail = email.trim().toLowerCase();
    const nameErr = validateName(name);
    if (nameErr !== null) {
      errs["name"] = nameErr;
    }
    const userErr = validateUsername(cleanUser);
    if (userErr !== null) {
      errs["username"] = userErr;
    }
    const emailErr = validateEmail(cleanEmail);
    if (emailErr !== null) {
      errs["email"] = emailErr;
    }
    const pwErr = validatePassword(password);
    if (pwErr !== null) {
      errs["password"] = pwErr;
    } else if (password !== confirmPw) {
      errs["confirm"] = "As senhas não coincidem.";
    }
    if (!terms) {
      errs["terms"] = "Aceite a política de privacidade para continuar.";
    }
    setErrors(errs);
    if (Object.keys(errs).length > 0) {
      return;
    }
    setBusy(true);
    try {
      const { data, error: signUpErr } = await supabase.auth.signUp({
        email: cleanEmail,
        password,
        options: {
          emailRedirectTo: window.location.origin,
          data: {
            name: name.trim(),
            username: cleanUser,
          },
        },
      });
      if (signUpErr !== null) {
        setFormError(translateAuthError(signUpErr.message));
        return;
      }
      if (data.user !== null && data.user.identities !== undefined && data.user.identities.length === 0) {
        setFormError(
          "Já existe uma conta com este e-mail. Entre com Google/Lovable ou use \"Esqueceu sua senha?\" na tela de login.",
        );
        return;
      }
      if (data.session === null) {
        setPendingEmail(cleanEmail);
        return;
      }
      toast("Conta criada! Defina a data da sua prova no painel.", "ok");
    } catch {
      setFormError("Não foi possível criar a conta agora. Tente de novo.");
    } finally {
      setBusy(false);
    }
  };

  if (pendingEmail !== null) {
    return (
      <AuthFrame>
        <div className="auth-form-stack">
          <form className="login-card" noValidate>
            <header className="auth-card-head">
              <h1>Confirme seu e-mail</h1>
              <p>Quase lá! Falta apenas ativar sua conta.</p>
            </header>
            <div className="note info">
              Enviamos um link de confirmação para <b>{pendingEmail}</b>. Abra seu e-mail (confira também a pasta de spam) e clique no link para entrar no APROVA.
            </div>
            <a className="btn lg auth-submit" href="#entrar">
              Voltar para entrar
            </a>
          </form>
        </div>
      </AuthFrame>
    );
  }

  return (
    <AuthFrame>
      <form noValidate onSubmit={(e) => void onSubmit(e)}>
        <h1>Criar conta</h1>
        <p className="muted">Leva menos de um minuto.</p>
        <div className={errors["name"] === undefined ? "field" : "field bad"}>
          <label htmlFor="f-name">Nome completo</label>
          <input
            className="input"
            id="f-name"
            autoComplete="name"
            maxLength={50}
            value={name}
            onChange={(e) => {
              setName(e.target.value);
            }}
          />
          {errors["name"] === undefined ? null : <div className="err" role="alert">{errors["name"]}</div>}
        </div>
        <div className="form-grid">
          <div className={errors["username"] === undefined ? "field" : "field bad"}>
            <label htmlFor="f-username">Usuário</label>
            <input
              className="input"
              id="f-username"
              autoComplete="username"
              maxLength={20}
              placeholder="seu.usuario"
              value={username}
              onChange={(e) => {
                setUsername(e.target.value);
              }}
            />
            <div className="hint">Letras minúsculas, números, ponto ou sublinhado.</div>
            {errors["username"] === undefined ? null : <div className="err" role="alert">{errors["username"]}</div>}
          </div>
          <div className={errors["email"] === undefined ? "field" : "field bad"}>
            <label htmlFor="f-email">E-mail</label>
            <input
              className="input"
              id="f-email"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
              }}
            />
            {errors["email"] === undefined ? null : <div className="err" role="alert">{errors["email"]}</div>}
          </div>
        </div>
        <div className="form-grid">
          <div className={errors["password"] === undefined ? "field" : "field bad"}>
            <label htmlFor="f-password">Senha</label>
            <input
              className="input"
              id="f-password"
              type="password"
              autoComplete="new-password"
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
              }}
            />
            <div className="hint">Mínimo de 8 caracteres, com letras e números.</div>
            {errors["password"] === undefined ? null : <div className="err" role="alert">{errors["password"]}</div>}
          </div>
          <div className={errors["confirm"] === undefined ? "field" : "field bad"}>
            <label htmlFor="f-confirm">Confirmar senha</label>
            <input
              className="input"
              id="f-confirm"
              type="password"
              autoComplete="new-password"
              value={confirmPw}
              onChange={(e) => {
                setConfirmPw(e.target.value);
              }}
            />
            {errors["confirm"] === undefined ? null : <div className="err" role="alert">{errors["confirm"]}</div>}
          </div>
        </div>
        <div className={errors["terms"] === undefined ? "field" : "field bad"}>
          <label className="switch" style={{ padding: 0 }}>
            <span className="small">
              Li e aceito a{" "}
              <a className="link" href="#privacidade">
                política de privacidade e termos de uso
              </a>
              . Declaro ter 18 anos ou mais e entendo que meus registros começam privados.
            </span>
            <input
              type="checkbox"
              checked={terms}
              onChange={(e) => {
                setTerms(e.target.checked);
              }}
            />
          </label>
          {errors["terms"] === undefined ? null : <div className="err" role="alert">{errors["terms"]}</div>}
        </div>
        {formError === "" ? null : (
          <div className="err auth-login-error" role="alert">{formError}</div>
        )}
        <button className="btn lg auth-submit" type="submit" disabled={busy}>
          {busy ? "Criando conta..." : "Criar conta"}
        </button>
        <OAuthButtons busy={busy} onBusyChange={setBusy} onError={setFormError} />
        <p className="auth-signup-prompt">
          Já tem conta?{" "}
          <a className="link" href="#entrar">
            Entrar
          </a>
        </p>
      </form>
    </AuthFrame>
  );
}

export function RecoverPage(): ReactElement {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (e: React.SyntheticEvent<HTMLFormElement>): Promise<void> => {
    e.preventDefault();
    const clean = email.trim().toLowerCase();
    const err = validateEmail(clean);
    if (err !== null) {
      setError(err);
      return;
    }
    setError("");
    setBusy(true);
    const { error: resetErr } = await supabase.auth.resetPasswordForEmail(clean, {
      redirectTo: `${window.location.origin}/reset-password`,
    });
    setBusy(false);
    if (resetErr !== null) {
      setError(translateAuthError(resetErr.message));
      return;
    }
    setSent(true);
  };

  if (sent) {
    return (
      <AuthFrame>
        <div className="auth-form-stack">
          <form className="login-card" noValidate>
            <header className="auth-card-head">
              <h1>Verifique seu e-mail</h1>
              <p>Enviamos as instruções de recuperação.</p>
            </header>
            <div className="note info">
              Se existir uma conta com <b>{email.trim().toLowerCase()}</b>, você receberá um link para criar uma nova senha.
            </div>
            <a className="btn lg auth-submit" href="#entrar">
              Voltar para entrar
            </a>
            <button
              className="link small"
              type="button"
              onClick={() => {
                setSent(false);
                setError("");
              }}
            >
              Usar outro e-mail
            </button>
          </form>
        </div>
      </AuthFrame>
    );
  }

  return (
    <AuthFrame>
      <div className="auth-form-stack">
        <form
          className="login-card"
          noValidate
          onSubmit={(e) => {
            void handleSubmit(e);
          }}
        >
          <header className="auth-card-head">
            <h1>Recuperar senha</h1>
            <p>Informe o e-mail da conta para receber o link de redefinição.</p>
          </header>
          <div className={error === "" ? "field auth-field" : "field auth-field bad"}>
            <label htmlFor="f-rec-email">E-mail</label>
            <div className="auth-input-wrap">
              <Icon name="mail" />
              <input
                className="input"
                id="f-rec-email"
                type="email"
                autoComplete="email"
                placeholder="seu@email.com"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                }}
              />
            </div>
            {error === "" ? null : <div className="err" role="alert">{error}</div>}
          </div>
          <button className="btn lg auth-submit" type="submit" disabled={busy}>
            {busy ? "Enviando..." : "Enviar link de redefinição"}
          </button>
          <p className="auth-signup-prompt">
            <a className="link" href="#entrar">
              Voltar para entrar
            </a>
          </p>
        </form>
      </div>
    </AuthFrame>
  );
}
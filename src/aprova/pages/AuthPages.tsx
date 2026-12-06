import { useState } from "react";
import type { ReactElement, ReactNode } from "react";

import {
  createUserBase,
  hashPassword,
  pushNotify,
  uid,
  validateEmail,
  validateName,
  validatePassword,
  validateUsername,
} from "../core";
import { AprovaLogo, Icon } from "../icons";
import { seedUserDemo } from "../seed";
import { useAprova } from "../store";

const lockState = { tries: 0, until: 0 };

const HIGHLIGHTS: ReadonlyArray<readonly [string, string]> = [
  ["timer", "Cronômetro, Pomodoro e sons de concentração"],
  ["bar", "Painel com horas, metas e evolução por matéria"],
  ["users", "Comunidade para compartilhar a jornada e tirar dúvidas"],
  ["trophy", "XP e conquistas que valorizam constância e colaboração"],
];

function AuthFrame({ children }: { children: ReactNode }): ReactElement {
  return (
    <div className="auth">
      <section className="auth-art">
        <a className="brand" href="#entrar">
          <AprovaLogo size={44} />
          <span>Aprova</span>
        </a>
        <div>
          <h1 style={{ color: "#fff", fontSize: "clamp(1.8rem, 1.2rem + 2vw, 2.6rem)", marginBottom: 12 }}>
            Organize seus estudos. Evolua com quem busca o mesmo objetivo.
          </h1>
          <p style={{ opacity: 0.85, maxWidth: "44ch" }}>
            O caminho até o ENEM fica mais leve com metas claras, registro de cada sessão e uma comunidade que ajuda.
          </p>
        </div>
        <ul>
          {HIGHLIGHTS.map(([ic, text]) => (
            <li key={ic}>
              <Icon name={ic} />
              <span>{text}</span>
            </li>
          ))}
        </ul>
      </section>
      <section className="auth-form">{children}</section>
    </div>
  );
}

const PROTO_NOTE = (
  <div className="note info">
    Protótipo: as contas e os registros ficam salvos apenas neste navegador. Não há servidor, e-mail real ou sincronização entre aparelhos.
  </div>
);

export function LoginPage(): ReactElement {
  const { db, loginUser, toast } = useAprova();
  const [id, setId] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const doLogin = async (rawId: string, rawPw: string): Promise<void> => {
    if (Date.now() < lockState.until) {
      setError(`Muitas tentativas. Aguarde ${String(Math.ceil((lockState.until - Date.now()) / 1000))}s.`);
      return;
    }
    setBusy(true);
    setError("");
    const clean = rawId.trim().toLowerCase().replace(/^@/u, "");
    const user = db.users.find(
      (u) => u.pw !== undefined && (u.email === clean || u.username === clean),
    );
    if (user !== undefined && user.salt !== undefined && user.pw !== undefined) {
      const hashed = await hashPassword(rawPw, user.salt);
      if (hashed === user.pw) {
        lockState.tries = 0;
        setBusy(false);
        loginUser(user.id);
        return;
      }
    }
    lockState.tries += 1;
    if (lockState.tries >= 5) {
      lockState.until = Date.now() + 30_000;
      lockState.tries = 0;
    }
    setBusy(false);
    setError("E-mail, usuário ou senha incorretos.");
  };

  return (
    <AuthFrame>
      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void doLogin(id, password);
        }}
      >
        <h1>Entrar</h1>
        <p className="muted">Bem-vindo de volta! Continue sua jornada.</p>
        <div className="field">
          <label htmlFor="f-id">E-mail ou usuário</label>
          <input
            className="input"
            id="f-id"
            name="id"
            autoComplete="username"
            required
            value={id}
            onChange={(e) => {
              setId(e.target.value);
            }}
          />
        </div>
        <div className="field">
          <label htmlFor="f-password">Senha</label>
          <input
            className="input"
            id="f-password"
            name="password"
            type="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(e) => {
              setPassword(e.target.value);
            }}
          />
        </div>
        {error === "" ? null : (
          <div className="err" role="alert" style={{ color: "var(--bad)", fontWeight: 600 }}>
            {error}
          </div>
        )}
        <button className="btn lg" type="submit" disabled={busy}>
          Entrar
        </button>
        <button
          className="btn soft"
          type="button"
          disabled={busy}
          onClick={() => {
            void doLogin("demo@aprova.app", "aprova123").catch(() => {
              toast("Erro ao entrar na conta de demonstração.", "error");
            });
          }}
        >
          <Icon name="zap" /> Entrar com a conta de demonstração
        </button>
        <div className="row between small">
          <a className="link" href="#recuperar">
            Esqueci minha senha
          </a>
          <a className="link" href="#cadastro">
            Criar conta
          </a>
        </div>
        <div className="small muted">
          Conta de demonstração: <b>demo@aprova.app</b> · senha <b>aprova123</b> (dados fictícios).
        </div>
        {PROTO_NOTE}
      </form>
    </AuthFrame>
  );
}

export function SignupPage(): ReactElement {
  const { db, mutate, loginUser, toast } = useAprova();
  const [name, setName] = useState("");
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPw, setConfirmPw] = useState("");
  const [demoData, setDemoData] = useState(false);
  const [terms, setTerms] = useState(false);
  const [errors, setErrors] = useState<Partial<Record<string, string>>>({});
  const [busy, setBusy] = useState(false);

  const onSubmit = async (e: React.SyntheticEvent<HTMLFormElement>): Promise<void> => {
    e.preventDefault();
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
    } else if (db.users.some((u) => u.username === cleanUser)) {
      errs["username"] = "Este nome de usuário já está em uso.";
    }
    const emailErr = validateEmail(cleanEmail);
    if (emailErr !== null) {
      errs["email"] = emailErr;
    } else if (db.users.some((u) => u.email === cleanEmail)) {
      errs["email"] = "Já existe uma conta com este e-mail.";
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
    const salt = uid("s");
    const pw = await hashPassword(password, salt);
    const newUser = createUserBase({ name: name.trim(), username: cleanUser, email: cleanEmail });
    newUser.salt = salt;
    newUser.pw = pw;
    mutate((draft) => {
      draft.users.push(newUser);
      if (demoData) {
        seedUserDemo(draft, newUser);
      }
      pushNotify(
        draft,
        newUser.id,
        "system",
        "Bem-vindo ao APROVA! Comece uma sessão na aba Estudar e defina a data da sua prova no painel.",
        "#estudar",
      );
    });
    setBusy(false);
    loginUser(newUser.id);
    toast("Conta criada! Defina a data da sua prova no painel.", "ok");
  };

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
        <label className="switch" style={{ padding: 0 }}>
          <span className="small">
            Preencher meu painel com <b>dados fictícios de demonstração</b> (só você vê; dá para remover depois).
          </span>
          <input
            type="checkbox"
            checked={demoData}
            onChange={(e) => {
              setDemoData(e.target.checked);
            }}
          />
        </label>
        <div className={errors["terms"] === undefined ? "field" : "field bad"}>
          <label className="switch" style={{ padding: 0 }}>
            <span className="small">
              Li e aceito a política de privacidade. Meus dados ficam somente neste navegador e meus registros são privados até eu publicá-los.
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
        <button className="btn lg" type="submit" disabled={busy}>
          Criar conta
        </button>
        <div className="small">
          Já tem conta?{" "}
          <a className="link" href="#entrar">
            Entrar
          </a>
        </div>
        {PROTO_NOTE}
      </form>
    </AuthFrame>
  );
}

export function RecoverPage(): ReactElement {
  const { db, mutate, navigate, toast } = useAprova();
  const [step, setStep] = useState<1 | 2>(1);
  const [email, setEmail] = useState("");
  const [generatedCode, setGeneratedCode] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [nextPw, setNextPw] = useState("");
  const [error, setError] = useState("");

  const handleStep1 = (e: React.SyntheticEvent<HTMLFormElement>): void => {
    e.preventDefault();
    const err = validateEmail(email.trim());
    if (err !== null) {
      setError(err);
      return;
    }
    setError("");
    const clean = email.trim().toLowerCase();
    const user = db.users.find((u) => u.pw !== undefined && u.email === clean);
    if (user === undefined) {
      setGeneratedCode(null);
      setStep(2);
      return;
    }
    const newCode = String(Math.floor(100_000 + Math.random() * 900_000));
    mutate((draft) => {
      const target = draft.users.find((u) => u.id === user.id);
      if (target !== undefined) {
        target.reset = { code: newCode, exp: Date.now() + 15 * 60_000, tries: 0 };
      }
    });
    setGeneratedCode(newCode);
    setStep(2);
  };

  const handleStep2 = async (e: React.SyntheticEvent<HTMLFormElement>): Promise<void> => {
    e.preventDefault();
    const clean = email.trim().toLowerCase();
    const user = db.users.find((u) => u.pw !== undefined && u.email === clean);
    if (
      user === undefined ||
      user.reset === undefined ||
      user.reset.exp < Date.now() ||
      user.reset.tries >= 5
    ) {
      setError("Código inválido ou expirado. Solicite um novo.");
      return;
    }
    if (user.reset.code !== code.trim()) {
      mutate((draft) => {
        const target = draft.users.find((u) => u.id === user.id);
        if (target?.reset !== undefined) {
          target.reset.tries += 1;
        }
      });
      setError("Código incorreto.");
      return;
    }
    const pwErr = validatePassword(nextPw);
    if (pwErr !== null) {
      setError(pwErr);
      return;
    }
    const salt = uid("s");
    const hashed = await hashPassword(nextPw, salt);
    mutate((draft) => {
      const target = draft.users.find((u) => u.id === user.id);
      if (target !== undefined) {
        target.salt = salt;
        target.pw = hashed;
        delete target.reset;
      }
    });
    toast("Senha alterada. Entre com a nova senha.", "ok");
    navigate("#entrar");
  };

  if (step === 1) {
    return (
      <AuthFrame>
        <form noValidate onSubmit={handleStep1}>
          <h1>Recuperar senha</h1>
          <p className="muted">Informe o e-mail da conta para gerar um código de redefinição.</p>
          <div className={error === "" ? "field" : "field bad"}>
            <label htmlFor="f-rec-email">E-mail</label>
            <input
              className="input"
              id="f-rec-email"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
              }}
            />
            {error === "" ? null : <div className="err" role="alert">{error}</div>}
          </div>
          <button className="btn lg" type="submit">
            Gerar código
          </button>
          <a className="link small" href="#entrar">
            Voltar para entrar
          </a>
          {PROTO_NOTE}
        </form>
      </AuthFrame>
    );
  }

  return (
    <AuthFrame>
      <form noValidate onSubmit={(e) => void handleStep2(e)}>
        <h1>Nova senha</h1>
        {generatedCode === null ? (
          <div className="note info">
            Se existir uma conta com esse e-mail, um código foi gerado. Como não há envio de e-mails neste protótipo, o código só aparece para contas existentes neste navegador.
          </div>
        ) : (
          <div className="note">
            Este protótipo não envia e-mails. Seu código (válido por 15 minutos) é:{" "}
            <b style={{ fontSize: "1.2rem", letterSpacing: ".15em" }}>{generatedCode}</b>
          </div>
        )}
        <div className="field">
          <label htmlFor="f-code">Código de 6 dígitos</label>
          <input
            className="input"
            id="f-code"
            inputMode="numeric"
            maxLength={6}
            autoComplete="one-time-code"
            value={code}
            onChange={(e) => {
              setCode(e.target.value);
            }}
          />
        </div>
        <div className="field">
          <label htmlFor="f-new-pw">Nova senha</label>
          <input
            className="input"
            id="f-new-pw"
            type="password"
            autoComplete="new-password"
            value={nextPw}
            onChange={(e) => {
              setNextPw(e.target.value);
            }}
          />
          <div className="hint">Mínimo de 8 caracteres, com letras e números.</div>
        </div>
        {error === "" ? null : (
          <div className="err" role="alert" style={{ color: "var(--bad)", fontWeight: 600 }}>
            {error}
          </div>
        )}
        <button className="btn lg" type="submit">
          Redefinir senha
        </button>
        <button
          className="link small"
          type="button"
          onClick={() => {
            setStep(1);
            setError("");
            setGeneratedCode(null);
          }}
        >
          Usar outro e-mail
        </button>
      </form>
    </AuthFrame>
  );
}
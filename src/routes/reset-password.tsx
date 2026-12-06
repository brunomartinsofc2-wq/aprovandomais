import { Link, createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import type { ReactElement } from "react";

import { AuthArtwork } from "@/aprova/components/AuthArtwork";
import { subscribeAuthEvent, translateAuthError } from "@/aprova/cloudAuth";
import { validatePassword } from "@/aprova/core";
import { Icon } from "@/aprova/icons";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/reset-password")({
  head: () => ({
    meta: [
      { title: "Redefinir senha — APROVA" },
      {
        name: "description",
        content: "Defina uma nova senha para acessar sua conta no APROVA.",
      },
      { property: "og:title", content: "Redefinir senha — APROVA" },
      {
        property: "og:description",
        content: "Defina uma nova senha para acessar sua conta no APROVA.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: ResetPasswordPage,
});

function ResetPasswordPage(): ReactElement {
  const navigate = useNavigate();
  const [ready, setReady] = useState(false);
  const [hasRecovery, setHasRecovery] = useState(false);
  const [password, setPassword] = useState("");
  const [confirmPw, setConfirmPw] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    const hashHasRecovery = window.location.hash.includes("type=recovery");
    if (hashHasRecovery) {
      setHasRecovery(true);
    }

    const unsubscribe = subscribeAuthEvent((event) => {
      if (event === "PASSWORD_RECOVERY") {
        setHasRecovery(true);
        setReady(true);
      }
    });

    const checkSession = async (): Promise<void> => {
      const { data } = await supabase.auth.getSession();
      if (!active) {
        return;
      }
      if (data.session !== null) {
        setHasRecovery(true);
      }
      setReady(true);
    };
    void checkSession();

    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  const handleSubmit = async (e: React.SyntheticEvent<HTMLFormElement>): Promise<void> => {
    e.preventDefault();
    const pwErr = validatePassword(password);
    if (pwErr !== null) {
      setError(pwErr);
      return;
    }
    if (password !== confirmPw) {
      setError("As senhas não coincidem.");
      return;
    }
    setError("");
    setBusy(true);
    const { error: updateErr } = await supabase.auth.updateUser({ password });
    setBusy(false);
    if (updateErr !== null) {
      setError(translateAuthError(updateErr.message));
      return;
    }
    setDone(true);
  };

  return (
    <div className="auth">
      <AuthArtwork />
      <section className="auth-art">
        <Link className="brand" to="/" aria-label="Aprova, página inicial">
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
        </Link>
        <div className="auth-copy">
          <h1>
            Recupere seu acesso.<span>Volte aos estudos.</span>
          </h1>
          <p>Escolha uma senha forte com pelo menos 8 caracteres, letras e números.</p>
        </div>
      </section>
      <section className="auth-form">
        <div className="auth-form-stack">
          {done ? (
            <form
              className="login-card"
              onSubmit={(e) => {
                e.preventDefault();
                void navigate({ to: "/" });
              }}
            >
              <header className="auth-card-head">
                <h1>Senha atualizada</h1>
                <p>Sua nova senha já está ativa.</p>
              </header>
              <div className="note ok">Você já pode continuar seus estudos no APROVA.</div>
              <button className="btn lg auth-submit" type="submit">
                Ir para o APROVA
              </button>
            </form>
          ) : ready ? (
            hasRecovery ? (
            <form
              className="login-card"
              noValidate
              onSubmit={(e) => {
                void handleSubmit(e);
              }}
            >
              <header className="auth-card-head">
                <h1>Definir nova senha</h1>
                <p>Digite e confirme sua nova senha abaixo.</p>
              </header>
              <div className="field auth-field">
                <label htmlFor="f-reset-pw">Nova senha</label>
                <div className="auth-input-wrap">
                  <Icon name="lock" />
                  <input
                    className="input"
                    id="f-reset-pw"
                    type={showPw ? "text" : "password"}
                    autoComplete="new-password"
                    placeholder="Mínimo 8 caracteres"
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
                    aria-label={showPw ? "Ocultar senha" : "Mostrar senha"}
                    aria-pressed={showPw}
                    onClick={() => {
                      setShowPw((cur) => !cur);
                    }}
                  >
                    <Icon name={showPw ? "eyeOff" : "eye"} />
                  </button>
                </div>
                <div className="hint">Mínimo de 8 caracteres, com letras e números.</div>
              </div>
              <div className="field auth-field">
                <label htmlFor="f-reset-conf">Confirmar nova senha</label>
                <div className="auth-input-wrap">
                  <Icon name="lock" />
                  <input
                    className="input"
                    id="f-reset-conf"
                    type={showPw ? "text" : "password"}
                    autoComplete="new-password"
                    placeholder="Repita a nova senha"
                    maxLength={128}
                    required
                    value={confirmPw}
                    onChange={(e) => {
                      setConfirmPw(e.target.value);
                    }}
                  />
                </div>
              </div>
              {error === "" ? null : (
                <div className="err auth-login-error" role="alert">
                  {error}
                </div>
              )}
              <button className="btn lg auth-submit" type="submit" disabled={busy}>
                {busy ? "Salvando..." : "Salvar nova senha"}
              </button>
            </form>
            ) : (
              <form className="login-card">
                <header className="auth-card-head">
                  <h1>Link inválido ou expirado</h1>
                  <p>Solicite um novo link de recuperação de senha para continuar.</p>
                </header>
                <a className="btn lg auth-submit" href="/#recuperar">
                  Solicitar novo link
                </a>
                <p className="auth-signup-prompt">
                  <Link className="link" to="/">
                    Voltar para entrar
                  </Link>
                </p>
              </form>
            )
          ) : (
            <form className="login-card">
              <header className="auth-card-head">
                <h1>Verificando link...</h1>
                <p>Aguarde um instante.</p>
              </header>
            </form>
          )}
        </div>
      </section>
    </div>
  );
}
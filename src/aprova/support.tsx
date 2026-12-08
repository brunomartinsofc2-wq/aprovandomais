import { useState } from "react";
import type { ReactElement } from "react";
import { QRCodeSVG } from "qrcode.react";

import { Button } from "@/components/ui/button";

import { getUser } from "./core";
import { Icon } from "./icons";
import { PIX_AMOUNTS, PIX_SUPPORT, formatBrl, pixConfigured, supportPayload } from "./pix";
import { useAprova } from "./store";
import type { ModalSpec } from "./store";

type AmountChoice = number | "livre";

function SupportPanel(): ReactElement {
  const { me, mutate, toast } = useAprova();
  const [choice, setChoice] = useState<AmountChoice>(10);
  const configured = pixConfigured();
  const amount = choice === "livre" ? null : choice;
  const payload = configured ? supportPayload(amount) : null;
  const already = me?.supporter === true;

  const copy = (text: string, ok: string): void => {
    void (async () => {
      try {
        await navigator.clipboard.writeText(text);
        toast(ok, "ok");
      } catch {
        toast("Não foi possível copiar. Copie manualmente o código abaixo.", "error");
      }
    })();
  };

  const markSupporter = (): void => {
    if (me === undefined) {
      return;
    }
    const ok = mutate((draft) => {
      const user = getUser(draft, me.id);
      if (user !== undefined) {
        user.supporter = true;
      }
    });
    if (ok) {
      toast("Obrigado. O selo de apoiador ficou no seu perfil neste navegador.", "ok");
    }
  };

  return (
    <div className="stack support-panel">
      <p className="small">
        O APROVA continua grátis. O PIX vai direto para quem mantém o projeto;
        o app não guarda nem confirma o pagamento.
      </p>
      {configured && payload !== null ? (
        <>
          <div className="seg" role="group" aria-label="Valor do apoio">
            {PIX_AMOUNTS.map((value) => (
              <Button key={value} type="button" className="chip" variant="ghost"
                aria-pressed={choice === value} onClick={() => { setChoice(value); }}>
                {formatBrl(value)}
              </Button>
            ))}
            <Button type="button" className="chip" variant="ghost"
              aria-pressed={choice === "livre"} onClick={() => { setChoice("livre"); }}>
              Outro valor
            </Button>
          </div>
          <div className="pix-box">
            <div className="pix-qr">
              <QRCodeSVG value={payload} size={180} level="M" marginSize={1}
                title="QR Code para apoiar o APROVA por PIX" />
            </div>
            <div className="stack support-details">
              <div>
                <b>{amount === null ? "Você escolhe o valor no banco" : formatBrl(amount)}</b>
                <div className="tiny muted support-recipient">
                  {PIX_SUPPORT.merchantName} · {PIX_SUPPORT.key.trim()}
                </div>
              </div>
              <p className="small muted">Confira o nome do recebedor no banco antes de pagar.</p>
              <div className="row wrap">
                <Button type="button" className="btn sm" onClick={() => { copy(payload, "Código PIX copiado."); }}>
                  <Icon name="file" /> Copiar código
                </Button>
                <Button type="button" className="btn soft sm" onClick={() => { copy(PIX_SUPPORT.key.trim(), "Chave PIX copiada."); }}>
                  <Icon name="link" /> Copiar chave
                </Button>
              </div>
            </div>
          </div>
          <div className="field">
            <label htmlFor="pix-payload">PIX copia e cola</label>
            <textarea id="pix-payload" className="input" readOnly value={payload} rows={3} />
          </div>
          {already ? (
            <p className="small"><span className="pill"><Icon name="heart" fill /> Apoiador</span></p>
          ) : (
            <div className="modal-f support-footer">
              <span className="tiny muted">Selo de agradecimento local, sem verificação do PIX.</span>
              <Button type="button" className="btn" onClick={markSupporter}>
                <Icon name="heart" /> Já enviei o PIX
              </Button>
            </div>
          )}
        </>
      ) : (
        <div className="note">O recebimento por PIX ainda não foi ativado.</div>
      )}
    </div>
  );
}

export function openSupportModal(openModal: (spec: ModalSpec) => void): void {
  openModal({ title: "Apoiar o APROVA", content: <SupportPanel /> });
}
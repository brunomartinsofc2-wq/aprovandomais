import { useEffect, useRef, useState } from "react";
import type { ReactElement, ReactNode } from "react";

import { getSubject, photoSrc, reportContent } from "../core";
import { Icon } from "../icons";
import { useAprova } from "../store";
import type { ReportReason, ReportTargetKind, SubjectId } from "../types";

export function SubjectChip({ subjectId }: { subjectId: SubjectId }): ReactElement {
  const s = getSubject(subjectId);
  return (
    <span className="chip" style={{ padding: "3px 10px" }}>
      <i className="sdot" style={{ background: s.color }} />
      {s.short}
    </span>
  );
}

export function DemoTag({ demo }: { demo?: boolean | undefined }): ReactElement | null {
  if (demo !== true) {
    return null;
  }
  return (
    <span className="demo-tag" title="Dado fictício de demonstração">
      Demo
    </span>
  );
}

export function EmptyState({
  icon,
  title,
  text,
  action,
}: {
  icon: string;
  title: string;
  text: string;
  action?: ReactNode;
}): ReactElement {
  return (
    <div className="empty">
      <Icon name={icon} />
      <b style={{ color: "var(--ink)" }}>{title}</b>
      <span>{text}</span>
      {action ?? null}
    </div>
  );
}

export function readImageFile(file: File, max = 960, quality = 0.72): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith("image/")) {
      reject(new Error("Escolha um arquivo de imagem (JPG, PNG ou WebP)."));
      return;
    }
    if (file.size > 15_000_000) {
      reject(new Error("A imagem é grande demais (máximo 15 MB)."));
      return;
    }
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.addEventListener("load", () => {
      const k = Math.min(1, max / Math.max(img.width, img.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(img.width * k);
      canvas.height = Math.round(img.height * k);
      const ctx = canvas.getContext("2d");
      ctx?.drawImage(img, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(url);
      resolve(canvas.toDataURL("image/jpeg", quality));
    });
    img.addEventListener("error", () => {
      URL.revokeObjectURL(url);
      reject(new Error("Não foi possível ler essa imagem."));
    });
    img.src = url;
  });
}

export function squareAvatarImage(dataUrl: string): Promise<string> {
  return new Promise((resolve) => {
    const img = new Image();
    img.addEventListener("load", () => {
      const canvas = document.createElement("canvas");
      const s = Math.min(img.width, img.height);
      canvas.width = 256;
      canvas.height = 256;
      const ctx = canvas.getContext("2d");
      ctx?.drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, 0, 0, 256, 256);
      resolve(canvas.toDataURL("image/jpeg", 0.8));
    });
    img.addEventListener("error", () => {
      resolve(dataUrl);
    });
    img.src = dataUrl;
  });
}

export function PhotoPicker({
  value,
  subject,
  onChange,
  error,
}: {
  value: string;
  subject?: SubjectId;
  onChange: (val: string) => void;
  error?: string | undefined;
}): ReactElement {
  const { toast } = useAprova();
  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>): Promise<void> => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (file === undefined) {
      return;
    }
    try {
      const data = await readImageFile(file);
      onChange(data);
    } catch {
      toast("Não foi possível carregar essa imagem (use JPG, PNG ou WebP até 15 MB).", "error");
    }
  };
  const src = value === "" ? "" : photoSrc(value, subject);
  return (
    <div>
      <div className="dz">
        {src === "" ? null : <img src={src} alt="Pré-visualização da foto" />}
        <div className="row wrap" style={{ justifyContent: "center" }}>
          <label className="btn soft sm">
            <Icon name="camera" /> Tirar foto
            <input type="file" accept="image/*" capture="environment" hidden onChange={(e) => void handleFile(e)} />
          </label>
          <label className="btn ghost sm">
            <Icon name="image" /> Escolher da galeria
            <input type="file" accept="image/*" hidden onChange={(e) => void handleFile(e)} />
          </label>
          {value === "" ? null : (
            <button
              type="button"
              className="btn ghost sm"
              onClick={() => {
                onChange("");
              }}
            >
              Remover
            </button>
          )}
        </div>
        <div className="small muted">
          No celular, “Tirar foto” abre a câmera. No computador, abre o seletor de arquivos.
        </div>
      </div>
      {error === undefined || error === "" ? null : (
        <div className="err" role="alert" style={{ color: "var(--bad)", fontSize: ".85rem", fontWeight: 600, marginTop: 6 }}>
          {error}
        </div>
      )}
    </div>
  );
}

function renderInlineBold(text: string): ReadonlyArray<ReactNode> {
  const parts = text.split(/(\*\*.+?\*\*)/gu);
  return parts.map((part, idx) => {
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
      return <b key={idx}>{part.slice(2, -2)}</b>;
    }
    return part;
  });
}

export function FormattedDoc({ text }: { text: string }): ReactElement {
  const blocks: Array<ReactElement> = [];
  let listItems: Array<string> = [];
  const flushList = (keyBase: number): void => {
    if (listItems.length === 0) {
      return;
    }
    const items = listItems;
    listItems = [];
    blocks.push(
      <ul key={`ul-${String(keyBase)}`}>
        {items.map((item, j) => (
          <li key={j}>{renderInlineBold(item)}</li>
        ))}
      </ul>,
    );
  };
  const lines = text.split("\n");
  lines.forEach((raw, idx) => {
    const l = raw.trimEnd();
    if (/^\s*-\s+/u.test(l)) {
      listItems.push(l.replace(/^\s*-\s+/u, ""));
      return;
    }
    flushList(idx);
    if (/^#\s+/u.test(l)) {
      blocks.push(<h4 key={`h-${String(idx)}`}>{renderInlineBold(l.replace(/^#\s+/u, ""))}</h4>);
    } else if (l.trim() !== "") {
      blocks.push(<p key={`p-${String(idx)}`}>{renderInlineBold(l)}</p>);
    }
  });
  flushList(lines.length);
  return <div className="doc">{blocks}</div>;
}

interface TreeNode {
  t: string;
  lvl: number;
  kids: Array<TreeNode>;
}

function renderTreeNodes(nodes: ReadonlyArray<TreeNode>, top: boolean): ReactElement {
  return (
    <ul className="tree">
      {nodes.map((node, i) => (
        <li key={`${node.t}-${String(i)}`}>
          {top ? <span>{node.t}</span> : node.t}
          {node.kids.length > 0 ? renderTreeNodes(node.kids, false) : null}
        </li>
      ))}
    </ul>
  );
}

export function MindMapTree({ text }: { text: string }): ReactElement {
  const lines = text.split("\n").filter((l) => l.trim() !== "");
  const root: Array<TreeNode> = [];
  const stack: Array<{ lvl: number; kids: Array<TreeNode> }> = [{ lvl: -1, kids: root }];
  for (const l of lines) {
    const lvl = Math.floor((l.length - l.trimStart().length) / 2);
    const node: TreeNode = { t: l.trim(), lvl, kids: [] };
    while (stack.length > 1 && (stack.at(-1)?.lvl ?? -1) >= lvl) {
      stack.pop();
    }
    stack.at(-1)?.kids.push(node);
    stack.push(node);
  }
  return renderTreeNodes(root, true);
}

export function FlashcardsView({ text }: { text: string }): ReactElement {
  const cards = text
    .split("\n")
    .filter((l) => l.includes("::"))
    .map((l) => {
      const idx = l.indexOf("::");
      return { q: l.slice(0, idx).trim(), a: l.slice(idx + 2).trim() };
    });
  const [flipped, setFlipped] = useState<ReadonlySet<number>>(new Set());
  const toggle = (i: number): void => {
    setFlipped((prev) => {
      const next = new Set(prev);
      if (next.has(i)) {
        next.delete(i);
      } else {
        next.add(i);
      }
      return next;
    });
  };
  return (
    <div>
      <div className="grid cols-2">
        {cards.map((c, i) => (
          <div
            key={i}
            className={flipped.has(i) ? "flip on" : "flip"}
            tabIndex={0}
            role="button"
            aria-label="Virar cartão"
            onClick={() => {
              toggle(i);
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                toggle(i);
              }
            }}
          >
            <div>
              <div className="f">{c.q}</div>
              <div className="f b">{c.a}</div>
            </div>
          </div>
        ))}
      </div>
      <p className="small muted" style={{ marginTop: 10 }}>
        Clique no cartão para ver a resposta.
      </p>
    </div>
  );
}

export function ActionMenu({
  items,
}: {
  items: ReadonlyArray<{ icon: string; label: string; onClick: () => void }>;
}): ReactElement {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    if (!open) {
      return () => {
        // noop
      };
    }
    const onDocClick = (e: MouseEvent): void => {
      const el = wrapRef.current;
      if (el !== null && !e.composedPath().includes(el)) {
        setOpen(false);
      }
    };
    document.addEventListener("click", onDocClick);
    return () => {
      document.removeEventListener("click", onDocClick);
    };
  }, [open]);
  return (
    <div className="menu-wrap" ref={wrapRef}>
      <button
        type="button"
        className="icon-btn"
        style={{ width: 36, height: 36 }}
        aria-label="Mais opções"
        aria-haspopup="true"
        onClick={() => {
          setOpen((v) => !v);
        }}
      >
        <Icon name="more" />
      </button>
      {open ? (
        <div className="pop" style={{ width: 200 }}>
          {items.map((item) => (
            <button
              key={item.label}
              type="button"
              className="item"
              onClick={() => {
                setOpen(false);
                item.onClick();
              }}
            >
              <Icon name={item.icon} />
              <span>{item.label}</span>
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}

export function ModalHost(): ReactElement | null {
  const { modal, closeModal } = useAprova();
  const dialogRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (modal === null) {
      return () => {
        // noop
      };
    }
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const dialog = dialogRef.current;
    const selector =
      'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
    const getFocusable = (): Array<HTMLElement> => {
      if (dialog === null) {
        return [];
      }
      return Array.from(dialog.querySelectorAll<HTMLElement>(selector)).filter(
        (el) => el.offsetParent !== null,
      );
    };
    const initial = getFocusable();
    if (initial[0] !== undefined) {
      initial[0].focus();
    } else {
      dialog?.focus();
    }

    const onKeyDown = (e: KeyboardEvent): void => {
      if (e.key !== "Tab") {
        return;
      }
      const focusables = getFocusable();
      if (focusables.length === 0) {
        e.preventDefault();
        return;
      }
      const first = focusables[0];
      const last = focusables.at(-1);
      if (e.shiftKey && (document.activeElement === first || document.activeElement === dialog)) {
        e.preventDefault();
        last?.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first?.focus();
      }
    };

    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      previousFocus?.focus();
    };
  }, [modal]);

  if (modal === null) {
    return null;
  }
  return (
    <div
      className="modal-bg"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) {
          closeModal();
        }
      }}
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        className={modal.size === undefined || modal.size === "" ? "modal" : `modal ${modal.size}`}
        role="dialog"
        aria-modal="true"
        aria-label={modal.title}
      >
        <div className="modal-h">
          <h2 style={{ fontSize: "1.25rem" }}>{modal.title}</h2>
          <button type="button" className="icon-btn" aria-label="Fechar" onClick={closeModal}>
            <Icon name="x" />
          </button>
        </div>
        <div className="modal-b">{modal.content}</div>
      </div>
    </div>
  );
}

export function ToastHost(): ReactElement | null {
  const { toasts } = useAprova();
  if (toasts.length === 0) {
    return null;
  }
  return (
    <div className="toasts" aria-live="polite">
      {toasts.map((t) => (
        <div key={t.id} className={t.type === "" ? "toast" : `toast ${t.type}`}>
          {t.type === "ok" ? <Icon name="check" /> : null}
          <span>{t.msg}</span>
        </div>
      ))}
    </div>
  );
}

const REPORT_REASONS: ReadonlyArray<readonly [ReportReason, string]> = [
  ["spam", "Spam ou propaganda"],
  ["ofensa", "Ofensa ou assédio"],
  ["improprio", "Conteúdo impróprio"],
  ["fraude", "Fraude de tempo ou XP"],
  ["outro", "Outro motivo"],
];

function ReportForm({
  reporterId,
  targetKind,
  targetId,
  targetUserId,
  mutate,
  closeModal,
  toast,
}: {
  reporterId: string;
  targetKind: ReportTargetKind;
  targetId: string;
  targetUserId: string;
  mutate: ReturnType<typeof useAprova>["mutate"];
  closeModal: ReturnType<typeof useAprova>["closeModal"];
  toast: ReturnType<typeof useAprova>["toast"];
}): ReactElement {
  const [reason, setReason] = useState<ReportReason>("spam");
  const [note, setNote] = useState("");
  return (
    <form
      className="stack"
      onSubmit={(e) => {
        e.preventDefault();
        const ok = mutate((draft) => {
          reportContent(draft, {
            reporterId,
            targetKind,
            targetId,
            targetUserId,
            reason,
            note,
          });
        });
        if (ok) {
          closeModal();
          toast("Denúncia registrada. Obrigado por ajudar a manter a comunidade segura.", "ok");
        }
      }}
    >
      <div className="field">
        <div className="lbl">Motivo da denúncia</div>
        <div className="stack" style={{ gap: 8 }}>
          {REPORT_REASONS.map(([val, lbl]) => (
            <label key={val} className={reason === val ? "chip on" : "chip"} style={{ cursor: "pointer" }}>
              <input
                className="sr"
                type="radio"
                name="report-reason"
                value={val}
                checked={reason === val}
                onChange={() => {
                  setReason(val);
                }}
              />
              {lbl}
            </label>
          ))}
        </div>
      </div>
      <div className="field">
        <label htmlFor="f-rep-note">Detalhes <span className="muted">(opcional)</span></label>
        <textarea
          className="input"
          id="f-rep-note"
          maxLength={300}
          placeholder="Conte brevemente o que aconteceu."
          value={note}
          onChange={(e) => {
            setNote(e.target.value);
          }}
        />
      </div>
      <div className="modal-f">
        <button type="button" className="btn ghost" onClick={closeModal}>
          Cancelar
        </button>
        <button type="submit" className="btn danger">
          Enviar denúncia
        </button>
      </div>
    </form>
  );
}

export function openReportModal(
  input: {
    reporterId: string;
    targetKind: ReportTargetKind;
    targetId: string;
    targetUserId: string;
    label: string;
  },
  openModal: ReturnType<typeof useAprova>["openModal"],
  closeModal: ReturnType<typeof useAprova>["closeModal"],
  mutate: ReturnType<typeof useAprova>["mutate"],
  toast: ReturnType<typeof useAprova>["toast"],
): void {
  openModal({
    title: `Denunciar ${input.label}`,
    size: "narrow",
    content: (
      <ReportForm
        reporterId={input.reporterId}
        targetKind={input.targetKind}
        targetId={input.targetId}
        targetUserId={input.targetUserId}
        mutate={mutate}
        closeModal={closeModal}
        toast={toast}
      />
    ),
  });
}
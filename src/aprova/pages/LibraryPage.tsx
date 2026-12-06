import { useState } from "react";
import type { ReactElement } from "react";

import {
  DemoTag,
  EmptyState,
  FlashcardsView,
  FormattedDoc,
  MindMapTree,
  PhotoPicker,
  SubjectChip,
} from "../components/UiPrimitives";
import {
  CATEGORIES,
  CATEGORY_IDS,
  SUBJECTS,
  checkAchievements,
  fmtAgo,
  fmtDateTime,
  getSubject,
  getUser,
  grantXp,
  isMaterialCategory,
  isSubjectId,
  norm,
  profileHref,
  uid,
} from "../core";
import { Icon, UserAvatar } from "../icons";
import { useAprova } from "../store";
import type { AprovaDb, MaterialCategory, MaterialItem, SubjectId, User } from "../types";

const CONTENT_HINTS: Record<MaterialCategory, string> = {
  flash: "Uma linha por cartão no formato: pergunta :: resposta",
  mapa: "Use 2 espaços de recuo para criar ramos. A primeira linha é o tema central.",
  resumo: "Use “# Título” para seções, “- item” para listas e **negrito** para destaques.",
  formula: "Use “# Título” para seções, “- item” para listas e **negrito** para destaques.",
  anot: "Use “# Título” para seções, “- item” para listas e **negrito** para destaques.",
  questoes: "Use “# Título” para seções, “- item” para listas e **negrito** para destaques.",
  revisao: "Use “# Título” para seções, “- item” para listas e **negrito** para destaques.",
};

interface LibraryActionsCtx {
  db: AprovaDb;
  me: User;
  openModal: ReturnType<typeof useAprova>["openModal"];
  closeModal: ReturnType<typeof useAprova>["closeModal"];
  mutate: ReturnType<typeof useAprova>["mutate"];
  toast: ReturnType<typeof useAprova>["toast"];
  confirm: ReturnType<typeof useAprova>["confirm"];
}

interface MaterialFormErrors {
  title?: string;
  content?: string;
}

function openMaterialEditor(existing: MaterialItem | null, ctx: LibraryActionsCtx): void {
  function MaterialForm(): ReactElement {
    const [category, setCategory] = useState<MaterialCategory>(existing?.category ?? "resumo");
    const [subject, setSubject] = useState<SubjectId>(existing?.subject ?? "mat");
    const [title, setTitle] = useState(existing?.title ?? "");
    const [topic, setTopic] = useState(existing?.topic ?? "");
    const [description, setDescription] = useState(existing?.description ?? "");
    const [content, setContent] = useState(existing?.content ?? "");
    const [keywords, setKeywords] = useState((existing?.keywords ?? []).join(", "));
    const [image, setImage] = useState(existing?.image ?? "");
    const [errs, setErrs] = useState<MaterialFormErrors>({});

    return (
      <form
        className="stack"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          const nextErrs: MaterialFormErrors = {};
          if (title.trim().length < 3) {
            nextErrs.title = "Dê um título com pelo menos 3 caracteres.";
          }
          if (content.trim().length < 20) {
            nextErrs.content = "Escreva ao menos 20 caracteres de conteúdo.";
          } else if (category === "flash" && !content.includes("::")) {
            nextErrs.content = "Use o formato “pergunta :: resposta”, uma por linha.";
          }
          setErrs(nextErrs);
          if (nextErrs.title !== undefined || nextErrs.content !== undefined) {
            return;
          }
          const kwList = keywords
            .split(",")
            .map((s) => s.trim())
            .filter((s) => s !== "");
          let msg = "Material atualizado.";
          const ok = ctx.mutate((draft) => {
            if (existing === null) {
              const m: MaterialItem = {
                id: uid("m"),
                userId: ctx.me.id,
                category,
                subject,
                topic: topic.trim(),
                title: title.trim(),
                description: description.trim(),
                content: content.trim(),
                keywords: kwList,
                image,
                createdAt: Date.now(),
                saves: [],
                demo: false,
              };
              draft.materials.push(m);
              grantXp(draft, ctx.me.id, "material", 30, "Material publicado", `mat-${m.id}`);
              checkAchievements(draft, ctx.me.id);
              msg = "Material publicado! +30 XP";
            } else {
              const target = draft.materials.find((x) => x.id === existing.id);
              if (target !== undefined) {
                target.category = category;
                target.subject = subject;
                target.topic = topic.trim();
                target.title = title.trim();
                target.description = description.trim();
                target.content = content.trim();
                target.keywords = kwList;
                target.image = image;
              }
            }
          });
          if (ok) {
            ctx.closeModal();
            ctx.toast(msg, "ok");
          }
        }}
      >
        <div className="form-grid">
          <div className="field">
            <label htmlFor="f-m-cat">Categoria</label>
            <select
              className="input"
              id="f-m-cat"
              value={category}
              onChange={(e) => {
                if (isMaterialCategory(e.target.value)) {
                  setCategory(e.target.value);
                }
              }}
            >
              {CATEGORY_IDS.map((cid) => (
                <option key={cid} value={cid}>{CATEGORIES[cid].name}</option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="f-m-subj">Matéria</label>
            <select
              className="input"
              id="f-m-subj"
              value={subject}
              onChange={(e) => {
                if (isSubjectId(e.target.value)) {
                  setSubject(e.target.value);
                }
              }}
            >
              {SUBJECTS.map((s) => (
                <option key={s.id} value={s.id}>{s.name}</option>
              ))}
            </select>
          </div>
        </div>
        <div className="form-grid">
          <div className={errs.title === undefined ? "field" : "field bad"}>
            <label htmlFor="f-m-title">Título</label>
            <input className="input" id="f-m-title" maxLength={80} value={title} onChange={(e) => { setTitle(e.target.value); }} />
            {errs.title === undefined ? null : <div className="err" role="alert">{errs.title}</div>}
          </div>
          <div className="field">
            <label htmlFor="f-m-topic">Assunto</label>
            <input className="input" id="f-m-topic" list="topics-m" maxLength={60} autoComplete="off" value={topic} onChange={(e) => { setTopic(e.target.value); }} />
            <datalist id="topics-m">
              {getSubject(subject).topics.map((t) => (
                <option key={t} value={t} />
              ))}
            </datalist>
          </div>
        </div>
        <div className="field">
          <label htmlFor="f-m-desc">Descrição curta</label>
          <input className="input" id="f-m-desc" maxLength={140} value={description} onChange={(e) => { setDescription(e.target.value); }} />
        </div>
        <div className={errs.content === undefined ? "field" : "field bad"}>
          <label htmlFor="f-m-content">Conteúdo</label>
          <textarea className="input" id="f-m-content" rows={9} maxLength={6000} value={content} onChange={(e) => { setContent(e.target.value); }} />
          <div className="hint">{CONTENT_HINTS[category]}</div>
          {errs.content === undefined ? null : <div className="err" role="alert">{errs.content}</div>}
        </div>
        <div className="field">
          <label htmlFor="f-m-kw">Palavras-chave</label>
          <input className="input" id="f-m-kw" maxLength={100} value={keywords} onChange={(e) => { setKeywords(e.target.value); }} />
          <div className="hint">Separe por vírgulas para facilitar a busca.</div>
        </div>
        <div className="field">
          <div className="lbl">Imagem <span className="muted">(opcional)</span></div>
          <PhotoPicker value={image} onChange={setImage} />
        </div>
        <div className="modal-f">
          <button className="btn" type="submit">
            {existing === null ? "Publicar material (+30 XP)" : "Salvar alterações"}
          </button>
        </div>
      </form>
    );
  }
  ctx.openModal({
    title: existing === null ? "Publicar material" : "Editar material",
    size: "wide",
    content: <MaterialForm />,
  });
}

export function openMaterialModal(m: MaterialItem, ctx: LibraryActionsCtx): void {
  function MaterialViewer(): ReactElement {
    const { db } = useAprova();
    const live = db.materials.find((x) => x.id === m.id) ?? m;
    const author = getUser(db, live.userId);
    const saved = live.saves.includes(ctx.me.id);
    const own = live.userId === ctx.me.id;

    const openRecommend = (): void => {
      function RecForm(): ReactElement {
        const [txt, setTxt] = useState("");
        const [err, setErr] = useState("");
        return (
          <form
            className="stack"
            noValidate
            onSubmit={(e) => {
              e.preventDefault();
              if (txt.trim() === "") {
                setErr("Escreva uma frase curta.");
                return;
              }
              ctx.mutate((draft) => {
                draft.recs.push({
                  id: uid("rc"),
                  userId: ctx.me.id,
                  materialId: live.id,
                  text: txt.trim(),
                  createdAt: Date.now(),
                });
              });
              ctx.closeModal();
              ctx.toast("Recomendação publicada no feed de quem segue você.", "ok");
            }}
          >
            <div className={err === "" ? "field" : "field bad"}>
              <label htmlFor="f-rec-txt">Por que vale a pena?</label>
              <textarea
                className="input"
                id="f-rec-txt"
                maxLength={200}
                placeholder="Conte em uma frase como esse material ajudou."
                value={txt}
                onChange={(e) => {
                  setTxt(e.target.value);
                }}
              />
              {err === "" ? null : <div className="err" role="alert">{err}</div>}
            </div>
            <div className="modal-f">
              <button className="btn" type="submit">Recomendar</button>
            </div>
          </form>
        );
      }
      ctx.openModal({ title: "Recomendar à comunidade", size: "narrow", content: <RecForm /> });
    };

    return (
      <div className="stack">
        <div className="row wrap" style={{ gap: 8 }}>
          <SubjectChip subjectId={live.subject} />
          <span className="chip" style={{ padding: "3px 10px" }}>{CATEGORIES[live.category].name}</span>
          {live.topic === "" ? null : <span className="small muted">{live.topic}</span>}
          <DemoTag demo={live.demo} />
        </div>
        <div className="row">
          <UserAvatar user={author} size="sm" />
          <span className="small">
            por <a href={profileHref(author)} onClick={ctx.closeModal}><b>{author?.name}</b></a> ·{" "}
            {fmtDateTime(live.createdAt)}
          </span>
        </div>
        {live.description === "" ? null : <p className="muted">{live.description}</p>}
        {live.image !== undefined && live.image !== "" ? (
          <img
            src={live.image}
            alt="Imagem do material"
            style={{ borderRadius: 16, maxHeight: 340, objectFit: "contain", width: "100%", background: "var(--surface2)" }}
          />
        ) : null}
        <div>
          {live.category === "flash" ? (
            <FlashcardsView text={live.content} />
          ) : live.category === "mapa" ? (
            <MindMapTree text={live.content} />
          ) : (
            <FormattedDoc text={live.content} />
          )}
        </div>
        <div className="modal-f" style={{ justifyContent: "space-between" }}>
          <div className="row wrap">
            <button
              type="button"
              className={saved ? "btn" : "btn soft"}
              onClick={() => {
                let removed = false;
                ctx.mutate((draft) => {
                  const target = draft.materials.find((x) => x.id === live.id);
                  if (target === undefined) {
                    return;
                  }
                  const idx = target.saves.indexOf(ctx.me.id);
                  if (idx >= 0) {
                    target.saves.splice(idx, 1);
                    removed = true;
                  } else {
                    target.saves.push(ctx.me.id);
                  }
                });
                ctx.toast(removed ? "Removido dos favoritos." : "Salvo nos favoritos.", "ok");
              }}
            >
              <Icon name="bookmark" /> {saved ? "Salvo nos favoritos" : "Salvar nos favoritos"}
            </button>
            <button type="button" className="btn ghost" onClick={openRecommend}>
              <Icon name="share" /> Recomendar
            </button>
          </div>
          {own ? (
            <div className="row">
              <button
                type="button"
                className="btn ghost sm"
                onClick={() => {
                  openMaterialEditor(live, ctx);
                }}
              >
                <Icon name="edit" /> Editar
              </button>
              <button
                type="button"
                className="btn danger sm"
                aria-label="Excluir material"
                onClick={() => {
                  void (async () => {
                    const yes = await ctx.confirm({
                      title: "Excluir material?",
                      text: "Ele sai da biblioteca para todos.",
                      ok: "Excluir",
                      danger: true,
                    });
                    if (yes) {
                      ctx.mutate((draft) => {
                        draft.materials = draft.materials.filter((x) => x.id !== live.id);
                        draft.recs = draft.recs.filter((r) => r.materialId !== live.id);
                      });
                      ctx.closeModal();
                      ctx.toast("Material excluído.");
                    }
                  })();
                }}
              >
                <Icon name="trash" />
              </button>
            </div>
          ) : null}
        </div>
      </div>
    );
  }
  ctx.openModal({ title: m.title, size: "wide", content: <MaterialViewer /> });
}

export function LibraryPage(): ReactElement {
  const { db, me, openModal, closeModal, mutate, toast, confirm } = useAprova();
  const [cat, setCat] = useState<MaterialCategory | "all">("all");
  const [q, setQ] = useState("");
  const [subject, setSubject] = useState<SubjectId | "all">("all");
  const [topic, setTopic] = useState("");
  const [savedOnly, setSavedOnly] = useState(false);

  if (me === undefined) {
    return <div />;
  }

  const ctx: LibraryActionsCtx = { db, me, openModal, closeModal, mutate, toast, confirm };
  const qNorm = norm(q).trim();
  const tNorm = norm(topic).trim();
  const list = db.materials
    .filter((m) => {
      if (cat !== "all" && m.category !== cat) {
        return false;
      }
      if (subject !== "all" && m.subject !== subject) {
        return false;
      }
      if (savedOnly && !m.saves.includes(me.id)) {
        return false;
      }
      if (tNorm !== "" && !norm(m.topic).includes(tNorm)) {
        return false;
      }
      if (qNorm !== "") {
        const authorName = getUser(db, m.userId)?.name ?? "";
        const hay = `${m.title} ${m.description} ${m.topic} ${m.keywords.join(" ")} ${authorName}`;
        if (!norm(hay).includes(qNorm)) {
          return false;
        }
      }
      return true;
    })
    .toSorted((a, b) => b.createdAt - a.createdAt);

  return (
    <div>
      <div className="page-head">
        <div>
          <h1>Biblioteca</h1>
          <p>Resumos, mapas mentais e flashcards feitos por estudantes, para estudantes.</p>
        </div>
        <button
          type="button"
          className="btn"
          onClick={() => {
            openMaterialEditor(null, ctx);
          }}
        >
          <Icon name="plus" /> Publicar material
        </button>
      </div>
      <div className="stack lg">
        <div className="tabs" role="tablist" aria-label="Categorias">
          <button
            type="button"
            role="tab"
            aria-selected={cat === "all"}
            onClick={() => {
              setCat("all");
            }}
          >
            Todos
          </button>
          {CATEGORY_IDS.map((cid) => (
            <button
              key={cid}
              type="button"
              role="tab"
              aria-selected={cat === cid}
              onClick={() => {
                setCat(cid);
              }}
            >
              {CATEGORIES[cid].name}
            </button>
          ))}
        </div>
        <div className="row wrap">
          <div className="search" style={{ flex: "1 1 240px", maxWidth: 360 }}>
            <label className="sr" htmlFor="lib-q">Pesquisar materiais</label>
            <Icon name="search" />
            <input
              id="lib-q"
              type="search"
              placeholder="Palavra-chave, título ou autor"
              autoComplete="off"
              value={q}
              onChange={(e) => {
                setQ(e.target.value);
              }}
            />
          </div>
          <select
            className="input"
            style={{ width: "auto" }}
            aria-label="Matéria"
            value={subject}
            onChange={(e) => {
              const v = e.target.value;
              setSubject(v === "all" ? "all" : isSubjectId(v) ? v : "all");
            }}
          >
            <option value="all">Todas as matérias</option>
            {SUBJECTS.map((s) => (
              <option key={s.id} value={s.id}>{s.name}</option>
            ))}
          </select>
          <input
            className="input"
            style={{ width: 170 }}
            placeholder="Assunto"
            aria-label="Filtrar por assunto"
            value={topic}
            onChange={(e) => {
              setTopic(e.target.value);
            }}
          />
          <button
            type="button"
            className="chip"
            aria-pressed={savedOnly}
            onClick={() => {
              setSavedOnly((v) => !v);
            }}
          >
            <Icon name="bookmark" /> Salvos
          </button>
        </div>
        <div className="mats">
          {list.length > 0 ? (
            list.map((m) => {
              const author = getUser(db, m.userId);
              const sv = m.saves.includes(me.id);
              return (
                <article
                  key={m.id}
                  className="card mat"
                  tabIndex={0}
                  role="button"
                  aria-label={`Abrir ${m.title}`}
                  onClick={() => {
                    openMaterialModal(m, ctx);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      openMaterialModal(m, ctx);
                    }
                  }}
                >
                  <div className="row between">
                    <span className="ci"><Icon name={CATEGORIES[m.category].icon} /></span>
                    <span className="row" style={{ gap: 6 }}>
                      <DemoTag demo={m.demo} />
                      <span
                        className="pill"
                        style={sv ? undefined : { background: "var(--surface2)", color: "var(--muted)" }}
                      >
                        <Icon name="bookmark" /> {m.saves.length}
                      </span>
                    </span>
                  </div>
                  <div>
                    <b style={{ fontSize: "1.02rem" }}>{m.title}</b>
                    {m.description === "" ? null : (
                      <p className="small muted" style={{ marginTop: 4 }}>{m.description}</p>
                    )}
                  </div>
                  <div className="row wrap" style={{ gap: 6 }}>
                    <SubjectChip subjectId={m.subject} />
                    <span className="chip" style={{ padding: "3px 10px" }}>{CATEGORIES[m.category].name}</span>
                  </div>
                  <div className="row small muted" style={{ marginTop: "auto" }}>
                    <UserAvatar user={author} size="sm" />
                    <span>
                      {author?.name ?? "Usuário"} · {fmtAgo(m.createdAt)}
                    </span>
                  </div>
                </article>
              );
            })
          ) : (
            <div className="card" style={{ gridColumn: "1 / -1" }}>
              <EmptyState
                icon="book"
                title="Nenhum material encontrado"
                text={savedOnly ? "Você ainda não salvou materiais." : "Tente outros filtros ou publique um material."}
                action={
                  <button
                    type="button"
                    className="btn"
                    onClick={() => {
                      openMaterialEditor(null, ctx);
                    }}
                  >
                    Publicar material
                  </button>
                }
              />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
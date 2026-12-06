import { useState } from "react";
import type { ReactElement } from "react";

import { DemoTag, EmptyState, PhotoPicker, SubjectChip, openReportModal } from "../components/UiPrimitives";
import {
  SUBJECTS,
  checkAchievements,
  fmtAgo,
  getSubject,
  getUser,
  grantXp,
  isBlocked,
  isSubjectId,
  norm,
  photoSrc,
  plural,
  profileHref,
  pushNotify,
  questionHref,
  uid,
} from "../core";
import { Icon, UserAvatar } from "../icons";
import { useAprova } from "../store";
import type { SubjectId } from "../types";

function NewQuestionForm({
  userId,
  mutate,
  closeModal,
  toast,
  navigate,
}: {
  userId: string;
  mutate: ReturnType<typeof useAprova>["mutate"];
  closeModal: ReturnType<typeof useAprova>["closeModal"];
  toast: ReturnType<typeof useAprova>["toast"];
  navigate: ReturnType<typeof useAprova>["navigate"];
}): ReactElement {
  const [subj, setSubj] = useState<SubjectId>("mat");
  const [topic, setTopic] = useState("");
  const [text, setText] = useState("");
  const [photo, setPhoto] = useState("");
  const [err, setErr] = useState("");
  return (
    <form
      className="stack"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        if (text.trim().length < 10) {
          setErr("Descreva a dúvida com pelo menos 10 caracteres.");
          return;
        }
        const q = {
          id: uid("q"),
          userId,
          subject: subj,
          topic: topic.trim(),
          text: text.trim(),
          photo,
          createdAt: Date.now(),
          answers: [],
          solution: null,
          demo: false,
        };
        const ok = mutate((draft) => {
          draft.questions.push(q);
        });
        if (ok) {
          closeModal();
          toast("Dúvida publicada.", "ok");
          navigate(questionHref(q.id));
        }
      }}
    >
      <div className="form-grid">
        <div className="field">
          <label htmlFor="f-q-subj">Matéria</label>
          <select
            className="input"
            id="f-q-subj"
            value={subj}
            onChange={(e) => {
              if (isSubjectId(e.target.value)) {
                setSubj(e.target.value);
              }
            }}
          >
            {SUBJECTS.map((s) => (
              <option key={s.id} value={s.id}>{s.name}</option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor="f-q-topic">Assunto</label>
          <input
            className="input"
            id="f-q-topic"
            list="topics-q"
            maxLength={60}
            autoComplete="off"
            value={topic}
            onChange={(e) => {
              setTopic(e.target.value);
            }}
          />
          <datalist id="topics-q">
            {getSubject(subj).topics.map((t) => (
              <option key={t} value={t} />
            ))}
          </datalist>
        </div>
      </div>
      <div className={err === "" ? "field" : "field bad"}>
        <label htmlFor="f-q-text">Sua dúvida</label>
        <textarea
          className="input"
          id="f-q-text"
          maxLength={800}
          placeholder="Descreva o que você não entendeu e o que já tentou."
          value={text}
          onChange={(e) => {
            setText(e.target.value);
          }}
        />
        {err === "" ? null : <div className="err" role="alert">{err}</div>}
      </div>
      <div className="field">
        <div className="lbl">Foto do exercício <span className="muted">(opcional)</span></div>
        <PhotoPicker value={photo} subject={subj} onChange={setPhoto} />
      </div>
      <div className="modal-f">
        <button className="btn" type="submit">Publicar dúvida</button>
      </div>
    </form>
  );
}

export function QaListPage(): ReactElement {
  const { db, me, mutate, openModal, closeModal, toast, navigate } = useAprova();
  const [search, setSearch] = useState("");
  const [subject, setSubject] = useState<SubjectId | "all">("all");
  const [status, setStatus] = useState<"all" | "open" | "solved">("all");

  if (me === undefined) {
    return <div />;
  }

  const openNewQuestion = (): void => {
    openModal({
      title: "Nova dúvida",
      content: (
        <NewQuestionForm
          userId={me.id}
          mutate={mutate}
          closeModal={closeModal}
          toast={toast}
          navigate={navigate}
        />
      ),
    });
  };

  const qNorm = norm(search).trim();
  const list = db.questions
    .filter((x) => {
      if (isBlocked(db, me.id, x.userId)) {
        return false;
      }
      if (subject !== "all" && x.subject !== subject) {
        return false;
      }
      if (status === "open" && x.solution !== null) {
        return false;
      }
      if (status === "solved" && x.solution === null) {
        return false;
      }
      if (qNorm !== "") {
        const haystack = `${x.text} ${x.topic} ${getSubject(x.subject).name} ${x.answers.map((a) => a.text).join(" ")}`;
        if (!norm(haystack).includes(qNorm)) {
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
          <h1>Dúvidas</h1>
          <p>Pergunte, responda e aprenda junto. Respostas úteis rendem XP.</p>
        </div>
        <button type="button" className="btn" onClick={openNewQuestion}>
          <Icon name="plus" /> Nova dúvida
        </button>
      </div>
      <div className="stack lg">
        <div className="row wrap">
          <div className="search" style={{ maxWidth: 380, flex: "1 1 240px" }}>
            <label className="sr" htmlFor="qa-q">Pesquisar dúvidas</label>
            <Icon name="search" />
            <input
              id="qa-q"
              type="search"
              placeholder="Pesquisar dúvidas anteriores"
              autoComplete="off"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
              }}
            />
          </div>
          <div className="tabs" role="tablist" aria-label="Situação">
            {([["all", "Todas"], ["open", "Sem solução"], ["solved", "Resolvidas"]] as const).map(([v, l]) => (
              <button
                key={v}
                type="button"
                role="tab"
                aria-selected={status === v}
                onClick={() => {
                  setStatus(v);
                }}
              >
                {l}
              </button>
            ))}
          </div>
        </div>
        <div className="seg" role="group" aria-label="Filtrar por matéria">
          <button
            type="button"
            className="chip"
            aria-pressed={subject === "all"}
            onClick={() => {
              setSubject("all");
            }}
          >
            Todas as matérias
          </button>
          {SUBJECTS.map((s) => (
            <button
              key={s.id}
              type="button"
              className="chip"
              aria-pressed={subject === s.id}
              onClick={() => {
                setSubject(s.id);
              }}
            >
              <i className="sdot" style={{ background: s.color }} />
              {s.short}
            </button>
          ))}
        </div>
        <div className="stack">
          {list.length > 0 ? (
            list.map((x) => {
              const u = getUser(db, x.userId);
              return (
                <a className="card qitem" href={questionHref(x.id)} key={x.id}>
                  <div className="row" style={{ alignItems: "flex-start", gap: 14 }}>
                    <div className="grow" style={{ minWidth: 0 }}>
                      <div className="row wrap" style={{ gap: 8 }}>
                        <SubjectChip subjectId={x.subject} />
                        {x.topic === "" ? null : <span className="small muted">{x.topic}</span>}
                        {x.solution === null ? x.answers.length === 0 ? (
                          <span className="pill warn">Sem resposta</span>
                        ) : null : (
                          <span className="pill ok"><Icon name="check" /> Resolvida</span>
                        )}
                        <DemoTag demo={x.demo} />
                      </div>
                      <b style={{ display: "block", margin: "6px 0", fontSize: "1.02rem" }}>{x.text}</b>
                      <div className="meta">
                        <span>{u?.name ?? "Usuário"}</span>
                        <span>{fmtAgo(x.createdAt)}</span>
                        <span>
                          <Icon name="comment" />
                          {x.answers.length} {plural(x.answers.length, "resposta", "respostas")}
                        </span>
                      </div>
                    </div>
                    {x.photo === "" ? null : (
                      <img
                        src={photoSrc(x.photo, x.subject)}
                        alt="Foto do exercício"
                        style={{ width: 84, height: 68, objectFit: "cover", borderRadius: 12 }}
                      />
                    )}
                  </div>
                </a>
              );
            })
          ) : (
            <div className="card">
              <EmptyState
                icon="help"
                title="Nenhuma dúvida encontrada"
                text="Tente outro filtro ou publique a sua."
                action={
                  <button type="button" className="btn" onClick={openNewQuestion}>
                    Nova dúvida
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

export function QaDetailPage({ arg }: { arg: string }): ReactElement {
  const { db, me, mutate, toast, confirm, navigate, openModal, closeModal } = useAprova();
  const [ansText, setAnsText] = useState("");
  const [err, setErr] = useState("");
  if (me === undefined) {
    return <div />;
  }
  const q = db.questions.find((x) => x.id === arg.replace("-", "_"));
  if (q === undefined || isBlocked(db, me.id, q.userId)) {
    return (
      <div className="card">
        <EmptyState
          icon="help"
          title="Dúvida não encontrada"
          text="Ela pode ter sido removida."
          action={<a className="btn" href="#duvidas">Voltar</a>}
        />
      </div>
    );
  }
  const author = getUser(db, q.userId);
  const mine = q.userId === me.id;
  const answers = q.answers
    .filter((a) => !isBlocked(db, me.id, a.userId))
    .toSorted(
      (a, b) =>
        Number(b.id === q.solution) - Number(a.id === q.solution) ||
        b.likes.length - a.likes.length ||
        a.at - b.at,
    );

  return (
    <div className="stack lg" style={{ maxWidth: 760, margin: "0 auto" }}>
      <a className="link" href="#duvidas">← Todas as dúvidas</a>
      <article className="card">
        <div className="row wrap" style={{ gap: 8 }}>
          <SubjectChip subjectId={q.subject} />
          {q.topic === "" ? null : <span className="small muted">{q.topic}</span>}
          {q.solution === null ? null : (
            <span className="pill ok"><Icon name="check" /> Resolvida</span>
          )}
          <DemoTag demo={q.demo} />
        </div>
        <h1 style={{ margin: "12px 0", fontSize: "1.35rem" }}>{q.text}</h1>
        {q.photo === "" ? null : (
          <img
            src={photoSrc(q.photo, q.subject)}
            alt="Foto do exercício"
            style={{ borderRadius: 16, maxHeight: 380, objectFit: "cover", width: "100%", marginBottom: 12 }}
          />
        )}
        <div className="row between">
          <div className="row">
            <UserAvatar user={author} size="sm" />
            <span className="small">
              <a href={profileHref(author)}><b>{author?.name}</b></a> · {fmtAgo(q.createdAt)}
            </span>
          </div>
          {mine ? (
            <button
              type="button"
              className="btn danger sm"
              onClick={() => {
                void (async () => {
                  const yes = await confirm({
                    title: "Excluir dúvida?",
                    text: "A dúvida e todas as respostas serão removidas.",
                    ok: "Excluir",
                    danger: true,
                  });
                  if (yes) {
                    mutate((draft) => {
                      draft.questions = draft.questions.filter((x) => x.id !== q.id);
                    });
                    navigate("#duvidas");
                  }
                })();
              }}
            >
              <Icon name="trash" /> Excluir
            </button>
          ) : (
            <button
              type="button"
              className="btn ghost sm"
              onClick={() => {
                openReportModal(
                  {
                    reporterId: me.id,
                    targetKind: "question",
                    targetId: q.id,
                    targetUserId: q.userId,
                    label: "dúvida",
                  },
                  openModal,
                  closeModal,
                  mutate,
                  toast,
                );
              }}
            >
              <Icon name="info" /> Denunciar
            </button>
          )}
        </div>
      </article>

      <section className="card">
        <h2>
          {q.answers.length} {plural(q.answers.length, "resposta", "respostas")}
        </h2>
        {answers.length > 0 ? (
          answers.map((a) => {
            const au = getUser(db, a.userId);
            const sol = a.id === q.solution;
            const liked = a.likes.includes(me.id);
            return (
              <div className={sol ? "answer sol" : "answer"} key={a.id}>
                {sol ? (
                  <span className="pill ok" style={{ width: "fit-content" }}>
                    <Icon name="check" /> Solução escolhida por quem perguntou
                  </span>
                ) : null}
                <div className="row">
                  <UserAvatar user={au} size="sm" />
                  <span className="small">
                    <a href={profileHref(au)}><b>{au?.name}</b></a> · {fmtAgo(a.at)}
                  </span>
                </div>
                <p style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{a.text}</p>
                <div className="row wrap">
                  <button
                    type="button"
                    className={liked ? "act-btn on" : "act-btn"}
                    aria-pressed={liked}
                    onClick={() => {
                      mutate((draft) => {
                        const targetQ = draft.questions.find((x) => x.id === q.id);
                        const targetA = targetQ?.answers.find((x) => x.id === a.id);
                        if (targetA === undefined) {
                          return;
                        }
                        const idx = targetA.likes.indexOf(me.id);
                        if (idx >= 0) {
                          targetA.likes.splice(idx, 1);
                        } else {
                          targetA.likes.push(me.id);
                          pushNotify(
                            draft,
                            targetA.userId,
                            "like",
                            `${me.name} curtiu sua resposta.`,
                            questionHref(q.id),
                            me.id,
                          );
                        }
                      });
                    }}
                  >
                    <Icon name="heart" />
                    {a.likes.length} <span className="sr">curtir resposta</span>
                  </button>
                  {mine ? (
                    <button
                      type="button"
                      className={sol ? "btn ghost sm" : "btn soft sm"}
                      onClick={() => {
                        let nextSol = false;
                        mutate((draft) => {
                          const targetQ = draft.questions.find((x) => x.id === q.id);
                          if (targetQ === undefined) {
                            return;
                          }
                          if (targetQ.solution === a.id) {
                            targetQ.solution = null;
                            nextSol = false;
                          } else {
                            targetQ.solution = a.id;
                            nextSol = true;
                            if (a.userId !== me.id) {
                              grantXp(
                                draft,
                                a.userId,
                                "solution",
                                40,
                                "Resposta marcada como solução",
                                `sol-${a.id}`,
                              );
                              pushNotify(
                                draft,
                                a.userId,
                                "solution",
                                "Sua resposta foi marcada como solução! +40 XP",
                                questionHref(q.id),
                                me.id,
                              );
                              checkAchievements(draft, a.userId);
                            }
                          }
                        });
                        toast(nextSol ? "Resposta marcada como solução." : "Solução desmarcada.", "ok");
                      }}
                    >
                      {sol ? "Desmarcar solução" : "Marcar como solução"}
                    </button>
                  ) : null}
                  {a.userId === me.id ? (
                    <button
                      type="button"
                      className="act-btn"
                      onClick={() => {
                        void (async () => {
                          const yes = await confirm({
                            title: "Excluir resposta?",
                            text: "Esta ação não pode ser desfeita.",
                            ok: "Excluir",
                            danger: true,
                          });
                          if (yes) {
                            mutate((draft) => {
                              const targetQ = draft.questions.find((x) => x.id === q.id);
                              if (targetQ !== undefined) {
                                targetQ.answers = targetQ.answers.filter((x) => x.id !== a.id);
                                if (targetQ.solution === a.id) {
                                  targetQ.solution = null;
                                }
                              }
                            });
                          }
                        })();
                      }}
                    >
                      <Icon name="trash" /> Excluir
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="act-btn"
                      onClick={() => {
                        openReportModal(
                          {
                            reporterId: me.id,
                            targetKind: "answer",
                            targetId: a.id,
                            targetUserId: a.userId,
                            label: "resposta",
                          },
                          openModal,
                          closeModal,
                          mutate,
                          toast,
                        );
                      }}
                    >
                      <Icon name="info" /> Denunciar
                    </button>
                  )}
                </div>
              </div>
            );
          })
        ) : (
          <p className="muted" style={{ marginTop: 10 }}>
            Ainda sem respostas. Que tal ajudar?
          </p>
        )}
        <form
          className="stack"
          style={{ marginTop: 14 }}
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            const text = ansText.trim();
            if (text.length < 5) {
              setErr("Escreva uma resposta com pelo menos 5 caracteres.");
              return;
            }
            setErr("");
            let msg = "Resposta enviada.";
            mutate((draft) => {
              const targetQ = draft.questions.find((x) => x.id === q.id);
              if (targetQ === undefined) {
                return;
              }
              targetQ.answers.push({ id: uid("a"), userId: me.id, text, at: Date.now(), likes: [] });
              if (targetQ.userId !== me.id) {
                if (grantXp(draft, me.id, "answer", 15, "Dúvida respondida", `ans-q-${q.id}-${me.id}`)) {
                  msg += " +15 XP";
                }
                pushNotify(
                  draft,
                  targetQ.userId,
                  "answer",
                  `${me.name} respondeu sua dúvida: “${text.slice(0, 60)}”`,
                  questionHref(q.id),
                  me.id,
                );
              }
              checkAchievements(draft, me.id);
            });
            setAnsText("");
            toast(msg, "ok");
          }}
        >
          <div className={err === "" ? "field" : "field bad"}>
            <label htmlFor="f-ans-text">Sua resposta</label>
            <textarea
              className="input"
              id="f-ans-text"
              maxLength={1500}
              placeholder="Explique o raciocínio com clareza. Exemplos ajudam."
              value={ansText}
              onChange={(e) => {
                setAnsText(e.target.value);
              }}
            />
            {err === "" ? null : <div className="err" role="alert">{err}</div>}
          </div>
          <div>
            <button className="btn" type="submit">
              <Icon name="send" /> Responder (+15 XP)
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
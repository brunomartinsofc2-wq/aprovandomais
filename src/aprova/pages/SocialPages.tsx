import { useEffect, useState } from "react";
import type { ReactElement } from "react";

import {
  ActionMenu,
  DemoTag,
  EmptyState,
  PhotoPicker,
  SubjectChip,
  openReportModal,
  squareAvatarImage,
} from "../components/UiPrimitives";
import {
  ACHIEVEMENTS,
  CATEGORIES,
  SUBJECTS,
  approveFollowRequest,
  blockUser,
  canDiscoverUser,
  canSeeFollowLists,
  canSeeProfile,
  canSeeRecord,
  computeLevel,
  computeStreak,
  deleteStudyRecord,
  diffLabel,
  fmtAgo,
  fmtDur,
  fmtHours,
  fmtNum,
  getFollowers,
  getFollowing,
  getIncomingFollowRequests,
  getSubject,
  getUser,
  getUserFromArg,
  hasBlocked,
  hasPendingFollowRequest,
  isBlocked,
  isFollowing,
  isMuted,
  norm,
  photoSrc,
  plural,
  postHref,
  profileHref,
  pushNotify,
  questionHref,
  rejectFollowRequest,
  toggleFollowEdge,
  toggleMuteUser,
  totalStats,
  totalXp,
  uid,
  unblockUser,
  validateName,
  validateUsername,
} from "../core";
import { Icon, UserAvatar } from "../icons";
import { useAprova } from "../store";
import type {
  FollowActionResult,
  MaterialItem,
  ProfilePrivacy,
  RecommendationItem,
  StudyRecord,
  SubjectId,
  User,
  Visibility,
} from "../types";
import { openMaterialModal } from "./LibraryPage";
import { openRecordEditorModal } from "./StudyPage";

function followToastText(res: FollowActionResult): string {
  if (res === "followed") {
    return "Você começou a seguir.";
  }
  if (res === "requested") {
    return "Pedido para seguir enviado.";
  }
  if (res === "cancelled") {
    return "Pedido para seguir cancelado.";
  }
  if (res === "blocked") {
    return "Não é possível seguir este perfil.";
  }
  return "Você deixou de seguir.";
}

function followToastType(res: FollowActionResult): "ok" | "error" {
  return res === "blocked" ? "error" : "ok";
}

export function openPrivacyModal(
  me: User,
  openModal: ReturnType<typeof useAprova>["openModal"],
  closeModal: ReturnType<typeof useAprova>["closeModal"],
  mutate: ReturnType<typeof useAprova>["mutate"],
  toast: ReturnType<typeof useAprova>["toast"],
): void {
  function PrivacyForm(): ReactElement {
    const [profile, setProfile] = useState<ProfilePrivacy>(me.privacy.profile);
    const [showStats, setShowStats] = useState(me.privacy.showStats);
    const [showFollowLists, setShowFollowLists] = useState(me.privacy.showFollowLists);
    const [defaultVisibility, setDefaultVisibility] = useState<Visibility>(me.privacy.defaultVisibility);
    return (
      <form
        className="stack"
        onSubmit={(e) => {
          e.preventDefault();
          mutate((draft) => {
            const u = getUser(draft, me.id);
            if (u !== undefined) {
              u.privacy = { profile, showStats, showFollowLists, defaultVisibility };
            }
          });
          closeModal();
          toast("Privacidade atualizada.", "ok");
        }}
      >
        <div className="field">
          <div className="lbl">Quem pode ver meu diário de estudos</div>
          <div className="seg" role="radiogroup">
            {([["public", "globe", "Todos"], ["followers", "users", "Só seguidores"], ["private", "lock", "Só eu"]] as const).map(
              ([v, ic, lbl]) => (
                <label key={v} className={profile === v ? "chip on" : "chip"} style={{ cursor: "pointer" }}>
                  <input
                    className="sr"
                    type="radio"
                    name="profile"
                    value={v}
                    checked={profile === v}
                    onChange={() => {
                      setProfile(v);
                    }}
                  />
                  <Icon name={ic} /> {lbl}
                </label>
              ),
            )}
          </div>
        </div>
        <label className="switch">
          <span>Mostrar minhas estatísticas no perfil</span>
          <input
            type="checkbox"
            checked={showStats}
            onChange={(e) => {
              setShowStats(e.target.checked);
            }}
          />
        </label>
        <label className="switch">
          <span>Mostrar listas de seguidores e seguindo</span>
          <input
            type="checkbox"
            checked={showFollowLists}
            onChange={(e) => {
              setShowFollowLists(e.target.checked);
            }}
          />
        </label>
        <div className="field">
          <div className="lbl">Novos registros começam como</div>
          <div className="seg">
            {([["public", "Públicos"], ["private", "Privados"]] as const).map(([v, lbl]) => (
              <label key={v} className={defaultVisibility === v ? "chip on" : "chip"} style={{ cursor: "pointer" }}>
                <input
                  className="sr"
                  type="radio"
                  name="defaultVisibility"
                  value={v}
                  checked={defaultVisibility === v}
                  onChange={() => {
                    setDefaultVisibility(v);
                  }}
                />
                {lbl}
              </label>
            ))}
          </div>
        </div>
        <div className="note info">
          Registros privados nunca aparecem para outros estudantes, qualquer que seja a configuração do perfil.
        </div>
        <div className="modal-f">
          <button className="btn" type="submit">
            Salvar
          </button>
        </div>
      </form>
    );
  }
  openModal({ title: "Privacidade do perfil", content: <PrivacyForm /> });
}

function PostCard({ record, full = false }: { record: StudyRecord; full?: boolean }): ReactElement {
  const { db, me, isCloudUser, mutate, openModal, closeModal, toast, confirm, navigate, route } = useAprova();
  const [commentsOpen, setCommentsOpen] = useState(full);
  const [commentText, setCommentText] = useState("");
  if (me === undefined) {
    return <div />;
  }
  const author = getUser(db, record.userId);
  const subj = getSubject(record.subject);
  const liked = record.likes.includes(me.id);
  const own = record.userId === me.id;
  const dl = diffLabel(record.difficulty);
  const showComments = full || commentsOpen;

  const toggleLike = (): void => {
    mutate((draft) => {
      const r = draft.records.find((x) => x.id === record.id);
      if (r === undefined) {
        return;
      }
      const idx = r.likes.indexOf(me.id);
      if (idx >= 0) {
        r.likes.splice(idx, 1);
      } else {
        r.likes.push(me.id);
        pushNotify(
          draft,
          r.userId,
          "like",
          `${me.name} curtiu seu registro de ${getSubject(r.subject).short}.`,
          postHref(r.id),
          me.id,
        );
      }
    });
  };

  const openShare = (): void => {
    const url = `${window.location.href.split("#")[0] ?? ""}${postHref(record.id)}`;
    openModal({
      title: "Compartilhar publicação",
      size: "narrow",
      content: (
        <div className="stack">
          <p className="muted small">
            {record.visibility === "public"
              ? "Quem tiver o link e acesso ao APROVA neste navegador pode abrir a publicação."
              : "Esta publicação é privada: só você consegue abri-la."}
          </p>
          <div className="row">
            <input className="input" readOnly value={url} aria-label="Link da publicação" />
            <button
              type="button"
              className="btn"
              onClick={() => {
                void navigator.clipboard.writeText(url).catch(() => false);
                toast("Link copiado.", "ok");
                closeModal();
              }}
            >
              Copiar
            </button>
          </div>
        </div>
      ),
    });
  };

  return (
    <article className="card post">
      <div className="post-h">
        <a href={profileHref(author)}>
          <UserAvatar user={author} />
        </a>
        <div className="grow">
          <a href={profileHref(author)}>
            <b>{author?.name ?? "Usuário"}</b>
          </a>
          <span className="small muted">
            @{author?.username ?? ""} · <a href={postHref(record.id)}>{fmtAgo(record.createdAt)}</a>
            {record.editedAt === undefined ? "" : " · editado"}
          </span>
        </div>
        <DemoTag demo={record.demo} />
        {record.manual === true ? (
          <span className="pill" title="Lançamento manual fora do cronômetro">
            Manual
          </span>
        ) : null}
        {record.visibility === "public" ? null : (
          <span className="pill">
            <Icon name="lock" /> Privado
          </span>
        )}
        {own ? (
          <ActionMenu
            items={[
              {
                icon: "edit",
                label: "Editar",
                onClick: () => {
                  openRecordEditorModal(record, openModal, closeModal, mutate, toast);
                },
              },
              {
                icon: record.visibility === "public" ? "lock" : "globe",
                label: record.visibility === "public" ? "Tornar privado" : "Publicar",
                onClick: () => {
                  if (isCloudUser) {
                    toast("Seus registros na nuvem são privados para sua conta.");
                    return;
                  }
                  if (record.visibility === "private" && record.photo === "") {
                    toast("Adicione uma foto para publicar este registro.", "error");
                    openRecordEditorModal(record, openModal, closeModal, mutate, toast);
                    return;
                  }
                  mutate((draft) => {
                    const r = draft.records.find((x) => x.id === record.id);
                    if (r !== undefined) {
                      r.visibility = r.visibility === "public" ? "private" : "public";
                    }
                  });
                  toast(
                    record.visibility === "public" ? "Registro agora é privado." : "Registro publicado.",
                    "ok",
                  );
                },
              },
              {
                icon: "trash",
                label: "Excluir",
                onClick: () => {
                  void (async () => {
                    const yes = await confirm({
                      title: "Excluir registro?",
                      text: "O registro e o tempo dele saem das suas estatísticas. Isso não pode ser desfeito.",
                      ok: "Excluir",
                      danger: true,
                    });
                    if (yes) {
                      const ok = mutate((draft) => {
                        deleteStudyRecord(draft, record.id);
                      });
                      if (ok) {
                        toast("Registro excluído e XP recalculado.");
                        if (route.name === "post") {
                          navigate("#perfil");
                        }
                      }
                    }
                  })();
                },
              },
            ]}
          />
        ) : (
          <ActionMenu
            items={[
              {
                icon: "info",
                label: "Denunciar publicação",
                onClick: () => {
                  openReportModal(
                    {
                      reporterId: me.id,
                      targetKind: "post",
                      targetId: record.id,
                      targetUserId: record.userId,
                      label: "publicação",
                    },
                    openModal,
                    closeModal,
                    mutate,
                    toast,
                  );
                },
              },
              {
                icon: "eyeOff",
                label: isMuted(db, me.id, record.userId) ? "Reativar no feed" : "Silenciar autor",
                onClick: () => {
                  let mutedNow = false;
                  const ok = mutate((draft) => {
                    mutedNow = toggleMuteUser(draft, me.id, record.userId);
                  });
                  if (ok) {
                    toast(mutedNow ? "Autor silenciado no seu feed." : "Autor reativado no feed.", "ok");
                  }
                },
              },
              {
                icon: "shield",
                label: "Bloquear autor",
                onClick: () => {
                  void (async () => {
                    const yes = await confirm({
                      title: `Bloquear ${author?.name ?? "este usuário"}?`,
                      text: "Vocês deixarão de ver perfis, publicações e comentários um do outro.",
                      ok: "Bloquear",
                      danger: true,
                    });
                    if (yes) {
                      const ok = mutate((draft) => {
                        blockUser(draft, me.id, record.userId);
                      });
                      if (ok) {
                        toast("Usuário bloqueado.", "ok");
                        if (route.name === "post") {
                          navigate("#comunidade");
                        }
                      }
                    }
                  })();
                },
              },
            ]}
          />
        )}
      </div>
      <a href={postHref(record.id)} aria-label="Abrir publicação">
        <img
          className="ph"
          src={photoSrc(record.photo, record.subject)}
          alt={`Foto do registro de estudo de ${subj.short}`}
          loading="lazy"
        />
      </a>
      <div className="post-b">
        <div className="row wrap" style={{ gap: 8 }}>
          <SubjectChip subjectId={record.subject} />
          {record.topic === "" ? null : <b>{record.topic}</b>}
        </div>
        {record.summary === "" ? null : <p>{record.summary}</p>}
        <div className="meta">
          <span><Icon name="clock" />{fmtDur(record.seconds)}</span>
          {record.questions > 0 ? <span><Icon name="check" />{record.questions} questões</span> : null}
          <span className={`pill ${dl.cls}`}>{dl.label}</span>
        </div>
        {full && own && record.notes !== "" ? (
          <div className="note info">Suas observações (privadas): {record.notes}</div>
        ) : null}
      </div>
      <div className="post-f">
        <button
          type="button"
          className={liked ? "act-btn on" : "act-btn"}
          aria-pressed={liked}
          aria-label="Curtir"
          onClick={toggleLike}
        >
          <Icon name="heart" />
          {record.likes.length}
        </button>
        <button
          type="button"
          className="act-btn"
          aria-expanded={showComments}
          onClick={() => {
            setCommentsOpen((v) => !v);
          }}
        >
          <Icon name="comment" />
          {record.comments.length}
        </button>
        <button type="button" className="act-btn" onClick={openShare}>
          <Icon name="share" />
          <span className="sr">Copiar link</span>
        </button>
      </div>
      {showComments ? (
        <div className="comments">
          {record.comments.some((c) => !isBlocked(db, me.id, c.userId)) ? (
            record.comments
              .filter((c) => !isBlocked(db, me.id, c.userId))
              .map((c) => {
              const cu = getUser(db, c.userId);
              return (
                <div className="cm" key={c.id}>
                  <UserAvatar user={cu} size="sm" />
                  <div className="bubble">
                    <b className="small">{cu?.name ?? "Usuário"}</b>{" "}
                    <span className="tiny muted">{fmtAgo(c.at)}</span>
                    <div>{c.text}</div>
                  </div>
                  {c.userId === me.id || own ? (
                    <button
                      type="button"
                      className="act-btn"
                      style={{ padding: 4 }}
                      aria-label="Excluir comentário"
                      onClick={() => {
                        mutate((draft) => {
                          const r = draft.records.find((x) => x.id === record.id);
                          if (r !== undefined) {
                            r.comments = r.comments.filter((x) => x.id !== c.id);
                          }
                        });
                      }}
                    >
                      <Icon name="x" />
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="act-btn"
                      style={{ padding: 4 }}
                      aria-label="Denunciar comentário"
                      title="Denunciar comentário"
                      onClick={() => {
                        openReportModal(
                          {
                            reporterId: me.id,
                            targetKind: "comment",
                            targetId: c.id,
                            targetUserId: c.userId,
                            label: "comentário",
                          },
                          openModal,
                          closeModal,
                          mutate,
                          toast,
                        );
                      }}
                    >
                      <Icon name="info" />
                    </button>
                  )}
                </div>
              );
            })
          ) : (
            <p className="small muted">Seja a primeira pessoa a comentar.</p>
          )}
          <form
            className="cm-form"
            onSubmit={(e) => {
              e.preventDefault();
              const text = commentText.trim();
              if (text === "" || isBlocked(db, me.id, record.userId)) {
                return;
              }
              const ok = mutate((draft) => {
                const r = draft.records.find((x) => x.id === record.id);
                if (r !== undefined) {
                  r.comments.push({ id: uid("c"), userId: me.id, text, at: Date.now() });
                  pushNotify(
                    draft,
                    r.userId,
                    "comment",
                    `${me.name} comentou em seu registro: “${text.slice(0, 60)}”`,
                    postHref(r.id),
                    me.id,
                  );
                }
              });
              if (ok) {
                setCommentText("");
                setCommentsOpen(true);
              }
            }}
          >
            <label className="sr" htmlFor={`cm-${record.id}`}>Comentário</label>
            <input
              className="input"
              id={`cm-${record.id}`}
              maxLength={300}
              placeholder="Escreva um comentário"
              autoComplete="off"
              value={commentText}
              onChange={(e) => {
                setCommentText(e.target.value);
              }}
            />
            <button className="btn sm" type="submit" aria-label="Enviar">
              <Icon name="send" />
            </button>
          </form>
        </div>
      ) : null}
    </article>
  );
}

function RecCard({ rec }: { rec: RecommendationItem }): ReactElement | null {
  const { db, me, openModal, closeModal, mutate, toast, confirm } = useAprova();
  const u = getUser(db, rec.userId);
  const m = db.materials.find((x) => x.id === rec.materialId);
  if (m === undefined || me === undefined) {
    return null;
  }
  const cat = CATEGORIES[m.category];
  return (
    <article className="card post">
      <div className="post-h">
        <UserAvatar user={u} />
        <div className="grow">
          <b>{u?.name}</b> <span className="muted">recomendou um material</span>
          <div className="tiny muted">
            {fmtAgo(rec.createdAt)} <DemoTag demo={rec.demo} />
          </div>
        </div>
      </div>
      <div className="post-b" style={{ paddingBottom: 14 }}>
        <p>“{rec.text}”</p>
        <button
          type="button"
          className="card flat mat"
          style={{ textAlign: "left" }}
          onClick={() => {
            openMaterialModal(m, { db, me, openModal, closeModal, mutate, toast, confirm });
          }}
        >
          <div className="row">
            <span className="ci"><Icon name={cat.icon} /></span>
            <div>
              <b>{m.title}</b>
              <div className="small muted">
                {cat.name} · {getSubject(m.subject).short}
              </div>
            </div>
          </div>
        </button>
      </div>
    </article>
  );
}

export function CommunityPage(): ReactElement {
  const { db, me, mutate, toast, openModal, closeModal, confirm } = useAprova();
  const [feedTab, setFeedTab] = useState<"following" | "discover">("following");
  if (me === undefined) {
    return <div />;
  }
  const fol = new Set([...getFollowing(db, me.id), me.id]);
  const feedItems: Array<{ id: string; at: number; kind: "post"; rec: StudyRecord } | { id: string; at: number; kind: "rec"; item: RecommendationItem }> = [];
  for (const r of db.records) {
    if (
      r.visibility !== "public" ||
      !canSeeRecord(db, me.id, r) ||
      isMuted(db, me.id, r.userId)
    ) {
      continue;
    }
    const match = feedTab === "discover" ? r.userId !== me.id && !fol.has(r.userId) : fol.has(r.userId);
    if (match) {
      feedItems.push({ id: `p-${r.id}`, at: r.createdAt, kind: "post", rec: r });
    }
  }
  if (feedTab === "following") {
    for (const rc of db.recs) {
      if (
        fol.has(rc.userId) &&
        !isMuted(db, me.id, rc.userId) &&
        canSeeProfile(db, me.id, getUser(db, rc.userId))
      ) {
        feedItems.push({ id: `rc-${rc.id}`, at: rc.createdAt, kind: "rec", item: rc });
      }
    }
  }
  const sortedFeed = feedItems.toSorted((a, b) => b.at - a.at);

  const followingSet = new Set(getFollowing(db, me.id));
  const candidates = db.users
    .filter((u) => canDiscoverUser(db, me.id, u) && !followingSet.has(u.id))
    .toSorted((a, b) => getFollowers(db, b.id).length - getFollowers(db, a.id).length)
    .slice(0, 5);
  const topMats: Array<MaterialItem> = [...db.materials]
    .filter((m) => !isBlocked(db, me.id, m.userId))
    .toSorted((a, b) => b.saves.length - a.saves.length)
    .slice(0, 4);

  const handleFollow = (targetId: string): void => {
    let res: FollowActionResult = "unfollowed";
    const ok = mutate((draft) => {
      res = toggleFollowEdge(draft, me.id, targetId);
    });
    if (ok) {
      toast(followToastText(res), followToastType(res));
    }
  };

  return (
    <div>
      <div className="page-head">
        <div>
          <h1>Comunidade</h1>
          <p>Jornadas reais de estudo de quem busca o mesmo objetivo.</p>
        </div>
        <a className="btn" href="#estudar">
          <Icon name="plus" /> Registrar estudo
        </a>
      </div>
      <div className="feed-grid">
        <div className="stack lg" style={{ minWidth: 0 }}>
          <div className="tabs" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={feedTab === "following"}
              onClick={() => {
                setFeedTab("following");
              }}
            >
              Seguindo
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={feedTab === "discover"}
              onClick={() => {
                setFeedTab("discover");
              }}
            >
              Descobrir
            </button>
          </div>
          {sortedFeed.length > 0 ? (
            sortedFeed.map((entry) =>
              entry.kind === "post" ? (
                <PostCard key={entry.id} record={entry.rec} />
              ) : (
                <RecCard key={entry.id} rec={entry.item} />
              ),
            )
          ) : (
            <div className="card">
              <EmptyState
                icon="users"
                title={feedTab === "following" ? "Seu feed está vazio" : "Nada novo por enquanto"}
                text={
                  feedTab === "following"
                    ? "Siga outros estudantes para ver as sessões deles aqui, ou publique seu primeiro registro."
                    : "Volte mais tarde para ver novos registros."
                }
                action={
                  feedTab === "following" ? (
                    <button
                      type="button"
                      className="btn"
                      onClick={() => {
                        setFeedTab("discover");
                      }}
                    >
                      Descobrir estudantes
                    </button>
                  ) : null
                }
              />
            </div>
          )}
        </div>
        <aside className="stack">
          <section className="card">
            <div className="card-h">
              <h2>Quem seguir</h2>
            </div>
            {candidates.length > 0 ? (
              candidates.map((u) => {
                const reqPending = hasPendingFollowRequest(db, me.id, u.id);
                return (
                <div className="person" key={u.id}>
                  <UserAvatar user={u} />
                  <div className="grow" style={{ minWidth: 0 }}>
                    <a href={profileHref(u)}><b>{u.name}</b></a> <DemoTag demo={u.demo} />
                    <div
                      className="tiny muted"
                      style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}
                    >
                      {u.bio === "" ? `@${u.username}` : u.bio}
                    </div>
                  </div>
                  <button
                    type="button"
                    className={reqPending ? "btn ghost sm" : "btn soft sm"}
                    onClick={() => {
                      handleFollow(u.id);
                    }}
                  >
                    {reqPending ? "Solicitado" : "Seguir"}
                  </button>
                </div>
                );
              })
            ) : (
              <p className="small muted">Você já segue todo mundo por aqui.</p>
            )}
          </section>
          <section className="card">
            <div className="card-h">
              <h2>Materiais em alta</h2>
              <a className="link small" href="#biblioteca">Ver tudo</a>
            </div>
            {topMats.map((m) => (
              <button
                key={m.id}
                type="button"
                className="person"
                style={{ width: "100%", background: "none", border: 0, textAlign: "left", padding: "8px 0" }}
                onClick={() => {
                  openMaterialModal(m, { db, me, openModal, closeModal, mutate, toast, confirm });
                }}
              >
                <span className="avatar sm" style={{ background: "var(--primary-soft)", color: "var(--primary)" }}>
                  <Icon name={CATEGORIES[m.category].icon} />
                </span>
                <div className="grow" style={{ minWidth: 0 }}>
                  <b className="small">{m.title}</b>
                  <div className="tiny muted">
                    {m.saves.length} {plural(m.saves.length, "salvo", "salvos")}
                  </div>
                </div>
              </button>
            ))}
          </section>
        </aside>
      </div>
    </div>
  );
}

export function PostDetailPage({ arg }: { arg: string }): ReactElement {
  const { db, me, navigate } = useAprova();
  if (me === undefined) {
    return <div />;
  }
  const targetId = arg.replace("-", "_");
  const rec = db.records.find((r) => r.id === targetId);
  if (rec === undefined || !canSeeRecord(db, me.id, rec)) {
    return (
      <div className="card">
        <EmptyState
          icon="lock"
          title="Publicação indisponível"
          text="Ela foi removida ou é privada."
          action={<a className="btn" href="#comunidade">Voltar à comunidade</a>}
        />
      </div>
    );
  }
  return (
    <div className="stack" style={{ maxWidth: 680, margin: "0 auto" }}>
      <button
        type="button"
        className="link"
        onClick={() => {
          if (window.history.length > 1) {
            window.history.back();
          } else {
            navigate("#comunidade");
          }
        }}
      >
        ← Voltar
      </button>
      <PostCard record={rec} full />
    </div>
  );
}

interface ProfileEditErrors {
  name?: string;
  username?: string;
}

function EditProfileForm({
  user,
  db,
  mutate,
  closeModal,
  toast,
}: {
  user: User;
  db: ReturnType<typeof useAprova>["db"];
  mutate: ReturnType<typeof useAprova>["mutate"];
  closeModal: ReturnType<typeof useAprova>["closeModal"];
  toast: ReturnType<typeof useAprova>["toast"];
}): ReactElement {
  const [avatar, setAvatar] = useState(user.avatar);
  const [name, setName] = useState(user.name);
  const [username, setUsername] = useState(user.username);
  const [bio, setBio] = useState(user.bio);
  const [favs, setFavs] = useState<Array<SubjectId>>([...user.favorites]);
  const [errs, setErrs] = useState<ProfileEditErrors>({});
  return (
    <form
      className="stack"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        const cleanUn = username.trim().toLowerCase();
        const nextErrs: ProfileEditErrors = {};
        const ne = validateName(name);
        if (ne !== null) {
          nextErrs.name = ne;
        }
        const ue = validateUsername(cleanUn);
        if (ue !== null) {
          nextErrs.username = ue;
        } else if (db.users.some((x) => x.username === cleanUn && x.id !== user.id)) {
          nextErrs.username = "Este nome de usuário já está em uso.";
        }
        setErrs(nextErrs);
        if (nextErrs.name !== undefined || nextErrs.username !== undefined) {
          return;
        }
        void (async () => {
          const nextAvatar =
            avatar === "" || avatar === user.avatar ? avatar : await squareAvatarImage(avatar);
          mutate((draft) => {
            const target = getUser(draft, user.id);
            if (target !== undefined) {
              target.name = name.trim();
              target.username = cleanUn;
              target.bio = bio.trim();
              target.favorites = favs;
              target.avatar = nextAvatar;
            }
          });
          closeModal();
          toast("Perfil atualizado.", "ok");
        })();
      }}
    >
      <div className="field">
        <div className="lbl">Foto de perfil</div>
        <PhotoPicker value={avatar} onChange={setAvatar} />
      </div>
      <div className={errs.name === undefined ? "field" : "field bad"}>
        <label htmlFor="f-p-name">Nome</label>
        <input className="input" id="f-p-name" maxLength={50} value={name} onChange={(e) => { setName(e.target.value); }} />
        {errs.name === undefined ? null : <div className="err" role="alert">{errs.name}</div>}
      </div>
      <div className={errs.username === undefined ? "field" : "field bad"}>
        <label htmlFor="f-p-un">Nome de usuário</label>
        <input className="input" id="f-p-un" maxLength={20} value={username} onChange={(e) => { setUsername(e.target.value); }} />
        {errs.username === undefined ? null : <div className="err" role="alert">{errs.username}</div>}
      </div>
      <div className="field">
        <label htmlFor="f-p-bio">Biografia</label>
        <textarea className="input" id="f-p-bio" maxLength={200} value={bio} onChange={(e) => { setBio(e.target.value); }} />
        <div className="hint">Até 200 caracteres.</div>
      </div>
      <div className="field">
        <div className="lbl">Matérias favoritas</div>
        <div className="seg">
          {SUBJECTS.map((s) => {
            const checked = favs.includes(s.id);
            return (
              <label key={s.id} className={checked ? "chip on" : "chip"} style={{ cursor: "pointer" }}>
                <input
                  className="sr"
                  type="checkbox"
                  checked={checked}
                  onChange={() => {
                    setFavs((prev) =>
                      prev.includes(s.id) ? prev.filter((x) => x !== s.id) : [...prev, s.id],
                    );
                  }}
                />
                <i className="sdot" style={{ background: s.color }} />
                {s.short}
              </label>
            );
          })}
        </div>
      </div>
      <div className="modal-f">
        <button className="btn" type="submit">
          Salvar perfil
        </button>
      </div>
    </form>
  );
}

export function ProfilePage({ arg }: { arg: string }): ReactElement {
  const { db, me, mutate, openModal, closeModal, toast, confirm, navigate } = useAprova();
  if (me === undefined) {
    return <div />;
  }
  const u = arg === "" ? me : getUserFromArg(db, arg);
  if (u === undefined) {
    return (
      <div className="card">
        <EmptyState
          icon="user"
          title="Perfil não encontrado"
          text="Esse estudante não existe."
          action={<a className="btn" href="#comunidade">Voltar</a>}
        />
      </div>
    );
  }
  const own = u.id === me.id;
  if (!own && isBlocked(db, me.id, u.id)) {
    const iBlocked = hasBlocked(db, me.id, u.id);
    return (
      <div className="card">
        <EmptyState
          icon="shield"
          title="Perfil indisponível"
          text={
            iBlocked
              ? "Você bloqueou este usuário. Desbloqueie para voltar a interagir."
              : "Este perfil não está disponível para você."
          }
          action={
            iBlocked ? (
              <button
                type="button"
                className="btn soft"
                onClick={() => {
                  const ok = mutate((draft) => {
                    unblockUser(draft, me.id, u.id);
                  });
                  if (ok) {
                    toast("Usuário desbloqueado.", "ok");
                  }
                }}
              >
                Desbloquear
              </button>
            ) : (
              <a className="btn" href="#comunidade">Voltar à comunidade</a>
            )
          }
        />
      </div>
    );
  }
  const fl = getFollowers(db, u.id);
  const fg = getFollowing(db, u.id);
  const canSee = canSeeProfile(db, me.id, u);
  const canSeeLists = canSeeFollowLists(db, me.id, u);
  const isF = isFollowing(db, me.id, u.id);
  const reqPending = hasPendingFollowRequest(db, me.id, u.id);
  const incomingRequests = own ? getIncomingFollowRequests(db, me.id) : [];
  const pubCount = db.records.filter(
    (r) => r.userId === u.id && (own || (canSee && r.visibility === "public")),
  ).length;

  const openPeopleModal = (kind: "followers" | "following"): void => {
    if (!canSeeLists) {
      return;
    }
    const ids = kind === "followers" ? fl : fg;
    openModal({
      title: kind === "followers" ? "Seguidores" : "Seguindo",
      size: "narrow",
      content:
        ids.length > 0 ? (
          <div className="stack">
            {ids.map((id) => {
              const x = getUser(db, id);
              if (x === undefined || isBlocked(db, me.id, x.id)) {
                return null;
              }
              const followingX = isFollowing(db, me.id, x.id);
              const reqX = hasPendingFollowRequest(db, me.id, x.id);
              return (
                <div className="person" key={x.id}>
                  <UserAvatar user={x} />
                  <a className="grow" href={profileHref(x)} onClick={closeModal}>
                    <b>{x.name}</b>
                    <div className="tiny muted">@{x.username}</div>
                  </a>
                  {x.id === me.id || x.privacy.profile === "private" ? null : (
                    <button
                      type="button"
                      className="btn soft sm"
                      onClick={() => {
                        let res: FollowActionResult = "unfollowed";
                        const ok = mutate((draft) => {
                          res = toggleFollowEdge(draft, me.id, x.id);
                        });
                        if (ok) {
                          toast(followToastText(res), followToastType(res));
                        }
                      }}
                    >
                      {followingX ? "Seguindo" : reqX ? "Solicitado" : "Seguir"}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        ) : (
          <p className="muted">Ninguém por aqui ainda.</p>
        ),
    });
  };

  const openEditProfile = (): void => {
    openModal({
      title: "Editar perfil",
      content: (
        <EditProfileForm user={me} db={db} mutate={mutate} closeModal={closeModal} toast={toast} />
      ),
    });
  };

  const head = (
    <section className="card">
      <div className="profile-top">
        <UserAvatar user={u} size="xl" />
        <div className="grow" style={{ minWidth: 220 }}>
          <div className="row wrap">
            <h1>{u.name}</h1>
            <DemoTag demo={u.demo} />
            {u.supporter === true ? (
              <span className="pill"><Icon name="heart" fill /> Apoiador</span>
            ) : null}
            {u.privacy.profile === "public" ? null : (
              <span className="pill">
                <Icon name="lock" /> {u.privacy.profile === "private" ? "Perfil privado" : "Só seguidores"}
              </span>
            )}
          </div>
          <div className="muted">@{u.username}</div>
          {canSee ? (
            <>
              <p style={{ margin: "10px 0", maxWidth: "60ch" }}>
                {u.bio === ""
                  ? own
                    ? "Adicione uma biografia para contar sua história."
                    : ""
                  : u.bio}
              </p>
              <div className="row wrap">
                {u.favorites.map((f) => (
                  <SubjectChip key={f} subjectId={f} />
                ))}
              </div>
            </>
          ) : null}
        </div>
        <div className="stack" style={{ justifyItems: "start" }}>
          {own ? (
            <div className="row wrap">
              <button type="button" className="btn soft" onClick={openEditProfile}>
                <Icon name="edit" /> Editar perfil
              </button>
              <button
                type="button"
                className="btn ghost"
                onClick={() => {
                  openPrivacyModal(me, openModal, closeModal, mutate, toast);
                }}
              >
                <Icon name="shield" /> Privacidade
              </button>
            </div>
          ) : (
            <div className="row wrap">
              {u.privacy.profile === "private" ? null : (
                <button
                  type="button"
                  className={isF || reqPending ? "btn ghost" : "btn"}
                  onClick={() => {
                    let res: FollowActionResult = "unfollowed";
                    const ok = mutate((draft) => {
                      res = toggleFollowEdge(draft, me.id, u.id);
                    });
                    if (ok) {
                      toast(followToastText(res), followToastType(res));
                    }
                  }}
                >
                  {isF ? "Seguindo" : reqPending ? "Solicitado" : "Seguir"}
                </button>
              )}
              <ActionMenu
                items={[
                  {
                    icon: "eyeOff",
                    label: isMuted(db, me.id, u.id) ? "Reativar no feed" : "Silenciar",
                    onClick: () => {
                      let mutedNow = false;
                      const ok = mutate((draft) => {
                        mutedNow = toggleMuteUser(draft, me.id, u.id);
                      });
                      if (ok) {
                        toast(mutedNow ? "Usuário silenciado no feed." : "Usuário reativado no feed.", "ok");
                      }
                    },
                  },
                  {
                    icon: "shield",
                    label: "Bloquear",
                    onClick: () => {
                      void (async () => {
                        const yes = await confirm({
                          title: `Bloquear ${u.name}?`,
                          text: "Vocês não verão mais perfis, publicações ou comentários um do outro.",
                          ok: "Bloquear",
                          danger: true,
                        });
                        if (yes) {
                          const ok = mutate((draft) => {
                            blockUser(draft, me.id, u.id);
                          });
                          if (ok) {
                            toast("Usuário bloqueado.", "ok");
                            navigate("#comunidade");
                          }
                        }
                      })();
                    },
                  },
                  {
                    icon: "info",
                    label: "Denunciar perfil",
                    onClick: () => {
                      openReportModal(
                        {
                          reporterId: me.id,
                          targetKind: "profile",
                          targetId: u.id,
                          targetUserId: u.id,
                          label: "perfil",
                        },
                        openModal,
                        closeModal,
                        mutate,
                        toast,
                      );
                    },
                  },
                ]}
              />
            </div>
          )}
          <div className="pstats">
            <div>
              <b>{pubCount}</b>
              <span className="small muted">publicações</span>
            </div>
            <button
              type="button"
              disabled={!canSeeLists}
              onClick={() => {
                openPeopleModal("followers");
              }}
            >
              <b>{fl.length}</b>
              <span className="small muted">seguidores</span>
            </button>
            <button
              type="button"
              disabled={!canSeeLists}
              onClick={() => {
                openPeopleModal("following");
              }}
            >
              <b>{fg.length}</b>
              <span className="small muted">seguindo</span>
            </button>
          </div>
        </div>
      </div>
    </section>
  );

  if (!canSee) {
    return (
      <div className="stack lg">
        {head}
        <div className="card">
          <EmptyState
            icon="lock"
            title="Este perfil é restrito"
            text={
              u.privacy.profile === "private"
                ? "Essa pessoa mantém o diário de estudos privado."
                : reqPending
                  ? "Seu pedido para seguir está aguardando aprovação."
                  : "Envie um pedido para seguir e ver o diário de estudos dela."
            }
          />
        </div>
      </div>
    );
  }

  const showStats = own || u.privacy.showStats;
  const tot = totalStats(db, u.id);
  const st = computeStreak(db, u.id);
  const xp = totalXp(db, u.id);
  const lv = computeLevel(xp);
  const recs = db.records
    .filter((r) => r.userId === u.id && (own || canSeeRecord(db, me.id, r)))
    .toSorted((a, b) => b.createdAt - a.createdAt);
  const earned = ACHIEVEMENTS.filter((b) => u.badges.some((x) => x.id === b.id));

  return (
    <div className="stack lg">
      {head}
      {own && incomingRequests.length > 0 ? (
        <section className="card">
          <div className="card-h">
            <h2><Icon name="users" /> Pedidos para seguir</h2>
            <span className="pill">{incomingRequests.length}</span>
          </div>
          <div className="stack">
            {incomingRequests.map((req) => {
              const requester = getUser(db, req.from);
              if (requester === undefined) {
                return null;
              }
              return (
                <div className="person" key={req.from}>
                  <UserAvatar user={requester} />
                  <div className="grow">
                    <a href={profileHref(requester)}><b>{requester.name}</b></a>
                    <div className="tiny muted">@{requester.username} · {fmtAgo(req.at)}</div>
                  </div>
                  <div className="row" style={{ gap: 6 }}>
                    <button
                      type="button"
                      className="btn sm"
                      onClick={() => {
                        const ok = mutate((draft) => {
                          approveFollowRequest(draft, me.id, req.from);
                        });
                        if (ok) {
                          toast(`${requester.name} agora segue você.`, "ok");
                        }
                      }}
                    >
                      Aceitar
                    </button>
                    <button
                      type="button"
                      className="btn ghost sm"
                      onClick={() => {
                        const ok = mutate((draft) => {
                          rejectFollowRequest(draft, me.id, req.from);
                        });
                        if (ok) {
                          toast("Pedido recusado.");
                        }
                      }}
                    >
                      Recusar
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      ) : null}
      <div className="grid cols-2" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))" }}>
        {showStats ? (
          <section className="card">
            <div className="card-h">
              <h2><Icon name="bar" /> Estatísticas</h2>
            </div>
            <div className="minis" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(120px, 1fr))" }}>
              {[
                ["Horas", `${fmtHours(tot.sec, 1)}h`],
                ["Sessões", fmtNum(tot.n)],
                ["Questões", fmtNum(tot.q)],
                ["Sequência", `${String(st.current)} d`],
                ["Nível", `${String(lv.level)} · ${lv.name}`],
                ["XP", fmtNum(xp)],
              ].map(([lbl, val]) => (
                <div className="mini" key={lbl}>
                  <span className="tiny muted">{lbl}</span>
                  <b className="num">{val}</b>
                </div>
              ))}
            </div>
          </section>
        ) : (
          <section className="card">
            <div className="empty small">
              <Icon name="lock" /> Estatísticas ocultas pelo autor.
            </div>
          </section>
        )}
        <section className="card">
          <div className="card-h">
            <h2><Icon name="award" /> Conquistas</h2>
            <span className="small muted">
              {earned.length} de {ACHIEVEMENTS.length}
            </span>
          </div>
          {earned.length > 0 ? (
            <div className="badges" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(110px, 1fr))" }}>
              {earned.map((b) => (
                <div className="badge" key={b.id}>
                  <div className="bi"><Icon name={b.icon} /></div>
                  <b className="small">{b.name}</b>
                </div>
              ))}
            </div>
          ) : (
            <p className="small muted">Nenhuma conquista ainda.</p>
          )}
        </section>
      </div>
      <section>
        <div className="card-h">
          <h2>Diário de estudos</h2>
        </div>
        {recs.length > 0 ? (
          <div className="gallery">
            {recs.map((r) => (
              <a
                key={r.id}
                className="tile"
                href={postHref(r.id)}
                aria-label={`Abrir registro de ${getSubject(r.subject).short}`}
              >
                <img src={photoSrc(r.photo, r.subject)} alt="" loading="lazy" />
                {r.visibility === "public" ? null : (
                  <span className="lockb">
                    <Icon name="lock" /> Privado
                  </span>
                )}
                <span className="cap">
                  <b>
                    {getSubject(r.subject).short} • {r.topic === "" ? "Geral" : r.topic}
                  </b>
                  <span>
                    {fmtDur(r.seconds)} · {fmtAgo(r.createdAt)} · <Icon name="heart" /> {r.likes.length}
                  </span>
                </span>
              </a>
            ))}
          </div>
        ) : (
          <div className="card">
            <EmptyState
              icon="camera"
              title="Nenhum registro ainda"
              text={
                own
                  ? "Finalize uma sessão de estudo e publique a foto para montar seu diário."
                  : "Essa pessoa ainda não publicou registros."
              }
              action={own ? <a className="btn" href="#estudar">Começar a estudar</a> : null}
            />
          </div>
        )}
      </section>
    </div>
  );
}

export function SearchPage(): ReactElement {
  const { db, me, query, setQuery, mutate, toast, openModal, closeModal, confirm } = useAprova();
  const [localQ, setLocalQ] = useState(query);
  useEffect(() => {
    setLocalQ(query);
  }, [query]);
  if (me === undefined) {
    return <div />;
  }
  const q = norm(query).trim();
  const has = (...fields: ReadonlyArray<string>): boolean => fields.some((f) => norm(f).includes(q));
  const people =
    q === ""
      ? []
      : db.users.filter((u) => canDiscoverUser(db, me.id, u) && has(u.name, u.username));
  const recs =
    q === ""
      ? []
      : db.records.filter((r) => canSeeRecord(db, me.id, r) && has(r.topic, r.summary, getSubject(r.subject).name));
  const qs =
    q === ""
      ? []
      : db.questions.filter(
          (x) => !isBlocked(db, me.id, x.userId) && has(x.text, x.topic, getSubject(x.subject).name),
        );
  const ms =
    q === ""
      ? []
      : db.materials.filter(
          (m) =>
            !isBlocked(db, me.id, m.userId) &&
            has(m.title, m.description, m.topic, m.keywords.join(" ")),
        );
  const totalFound = people.length + recs.length + qs.length + ms.length;

  return (
    <div>
      <div className="page-head">
        <div>
          <h1>Busca</h1>
          <p>{q === "" ? "Digite algo na barra de pesquisa." : `Resultados para “${query}”`}</p>
        </div>
      </div>
      <form
        className="search"
        role="search"
        style={{ display: "block", maxWidth: 520, marginBottom: 18 }}
        onSubmit={(e) => {
          e.preventDefault();
          setQuery(localQ.trim());
        }}
      >
        <label className="sr" htmlFor="page-search">Pesquisar estudantes e conteúdos</label>
        <Icon name="search" />
        <input
          id="page-search"
          type="search"
          placeholder="Pesquisar estudantes, assuntos, dúvidas ou materiais"
          autoComplete="off"
          value={localQ}
          onChange={(e) => {
            setLocalQ(e.target.value);
            setQuery(e.target.value);
          }}
        />
      </form>
      <div className="stack lg">
        {people.length > 0 ? (
          <section className="card">
            <h2 style={{ marginBottom: 8 }}>Estudantes</h2>
            {people.map((u) => {
              const fol = isFollowing(db, me.id, u.id);
              const reqPending = hasPendingFollowRequest(db, me.id, u.id);
              return (
                <div className="person" key={u.id}>
                  <UserAvatar user={u} />
                  <div className="grow">
                    <a href={profileHref(u)}><b>{u.name}</b></a> <DemoTag demo={u.demo} />
                    <div className="small muted">@{u.username}</div>
                  </div>
                  <button
                    type="button"
                    className={fol || reqPending ? "btn ghost sm" : "btn soft sm"}
                    onClick={() => {
                      let res: FollowActionResult = "unfollowed";
                      const ok = mutate((draft) => {
                        res = toggleFollowEdge(draft, me.id, u.id);
                      });
                      if (ok) {
                        toast(followToastText(res), followToastType(res));
                      }
                    }}
                  >
                    {fol ? "Seguindo" : reqPending ? "Solicitado" : "Seguir"}
                  </button>
                </div>
              );
            })}
          </section>
        ) : null}
        {recs.length > 0 ? (
          <section>
            <h2 style={{ marginBottom: 10 }}>Registros de estudo</h2>
            <div className="gallery">
              {recs.slice(0, 8).map((r) => (
                <a className="tile" href={postHref(r.id)} key={r.id}>
                  <img src={photoSrc(r.photo, r.subject)} alt="" />
                  <span className="cap">
                    <b>{getSubject(r.subject).short} • {r.topic}</b>
                    <span>{getUser(db, r.userId)?.name ?? ""}</span>
                  </span>
                </a>
              ))}
            </div>
          </section>
        ) : null}
        {qs.length > 0 ? (
          <section className="card">
            <h2 style={{ marginBottom: 8 }}>Dúvidas</h2>
            {qs.map((x) => (
              <a className="person" href={questionHref(x.id)} key={x.id}>
                <div className="grow">
                  <b>{x.text}</b>
                  <div className="small muted">
                    {getSubject(x.subject).short} · {x.answers.length} respostas
                  </div>
                </div>
              </a>
            ))}
          </section>
        ) : null}
        {ms.length > 0 ? (
          <section className="card">
            <h2 style={{ marginBottom: 8 }}>Materiais</h2>
            {ms.map((m) => (
              <button
                key={m.id}
                type="button"
                className="person"
                style={{ width: "100%", background: "none", border: 0, textAlign: "left" }}
                onClick={() => {
                  openMaterialModal(m, { db, me, openModal, closeModal, mutate, toast, confirm });
                }}
              >
                <div className="grow">
                  <b>{m.title}</b>
                  <div className="small muted">
                    {CATEGORIES[m.category].name} · {getSubject(m.subject).short}
                  </div>
                </div>
              </button>
            ))}
          </section>
        ) : null}
        {q !== "" && totalFound === 0 ? (
          <div className="card">
            <EmptyState
              icon="search"
              title="Nada encontrado"
              text="Tente outra palavra, como o nome de um assunto ou de uma pessoa."
            />
          </div>
        ) : null}
      </div>
    </div>
  );
}
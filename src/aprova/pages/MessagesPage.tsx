import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { KeyboardEvent, ReactElement, ReactNode } from "react";

import { EmptyState } from "../components/UiPrimitives";
import { hashStr } from "../core";
import { Icon } from "../icons";
import {
  MESSAGES_CHANGED_EVENT,
  answerFollowRequest,
  blockUser,
  deleteMessage,
  followUser,
  loadBlocks,
  loadCards,
  loadFollows,
  loadRecentMessages,
  loadThread,
  markThreadRead,
  searchProfiles,
  sendMessage,
  subscribeToMessages,
  unblockUser,
  unfollowUser,
} from "../messagesApi";
import type { ApiResult, FollowRow, ProfileCard, SearchHit } from "../messagesApi";
import {
  MAX_MESSAGE_LENGTH,
  buildConversations,
  isValidUserId,
  mergeMessages,
  relationOf,
  validateMessageBody,
} from "../messagesCore";
import type { MessageRow, Relation } from "../messagesCore";
import { useAprova } from "../store";

type Tab = "conversas" | "contatos";

const AVATAR_COLORS: ReadonlyArray<string> = [
  "#1B33D1",
  "#0F8A5F",
  "#B4236B",
  "#C26A00",
  "#6B3FD1",
  "#0B7FA6",
];

const POLL_MS = 20_000;

// Avatars of other people are untrusted input: only inline images are rendered.
function isSafeAvatar(value: string): boolean {
  return /^data:image\/(?:png|jpe?g|webp|gif);base64,[A-Za-z0-9+/=]+$/u.test(value);
}

function notifyMessagesChanged(): void {
  window.dispatchEvent(new Event(MESSAGES_CHANGED_EVENT));
}

function fmtTime(iso: string): string {
  return new Date(iso).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
}

function fmtDay(iso: string): string {
  return new Date(iso).toLocaleDateString("pt-BR", { day: "2-digit", month: "short" });
}

function dayKeyOf(iso: string): string {
  return new Date(iso).toDateString();
}

function CardAvatar({
  card,
  size = "",
}: {
  card: ProfileCard | undefined;
  size?: "" | "sm" | "lg";
}): ReactElement {
  const cls = size === "" ? "avatar" : `avatar ${size}`;
  if (card === undefined) {
    return (
      <div className={cls} style={{ background: "var(--faint)" }} aria-hidden="true">
        ?
      </div>
    );
  }
  if (isSafeAvatar(card.avatar)) {
    return (
      <div
        className={cls}
        role="img"
        aria-label={card.name}
        style={{ backgroundImage: `url('${card.avatar}')` }}
      />
    );
  }
  const initials = card.name
    .split(/\s+/u)
    .filter((part) => part !== "")
    .slice(0, 2)
    .map((part) => part[0] ?? "")
    .join("")
    .toUpperCase();
  const bg = AVATAR_COLORS[hashStr(card.id) % AVATAR_COLORS.length] ?? "#1B33D1";
  return (
    <div className={cls} aria-hidden="true" style={{ background: bg }}>
      {initials === "" ? "?" : initials}
    </div>
  );
}

function PersonRow({
  card,
  note,
  children,
}: {
  card: ProfileCard | undefined;
  note?: string | undefined;
  children?: ReactNode;
}): ReactElement {
  return (
    <div className="msg-person">
      <CardAvatar card={card} />
      <div className="msg-person-t">
        <b>{card === undefined ? "Perfil indisponível" : card.name}</b>
        <span className="small muted">
          {card === undefined ? "" : `@${card.username}`}
          {note === undefined ? "" : ` · ${note}`}
        </span>
      </div>
      <div className="msg-person-a">{children}</div>
    </div>
  );
}

function RelationActions({
  relation,
  targetId,
  onFollow,
  onUnfollow,
  onAnswer,
  onMessage,
}: {
  relation: Relation;
  targetId: string;
  onFollow: (id: string) => void;
  onUnfollow: (id: string) => void;
  onAnswer: (id: string, accept: boolean) => void;
  onMessage: (id: string) => void;
}): ReactElement {
  if (relation === "mutual") {
    return (
      <button
        type="button"
        className="btn sm"
        onClick={() => {
          onMessage(targetId);
        }}
      >
        <Icon name="send" /> Mensagem
      </button>
    );
  }
  if (relation === "requested") {
    return (
      <button
        type="button"
        className="btn sm ghost"
        onClick={() => {
          onUnfollow(targetId);
        }}
      >
        Cancelar pedido
      </button>
    );
  }
  if (relation === "incoming") {
    return (
      <>
        <button
          type="button"
          className="btn sm"
          onClick={() => {
            onAnswer(targetId, true);
          }}
        >
          Aceitar
        </button>
        <button
          type="button"
          className="btn sm ghost"
          onClick={() => {
            onAnswer(targetId, false);
          }}
        >
          Recusar
        </button>
      </>
    );
  }
  if (relation === "following") {
    return (
      <button
        type="button"
        className="btn sm ghost"
        onClick={() => {
          onUnfollow(targetId);
        }}
      >
        Deixar de seguir
      </button>
    );
  }
  return (
    <button
      type="button"
      className="btn sm"
      onClick={() => {
        onFollow(targetId);
      }}
    >
      {relation === "follower" ? "Seguir de volta" : "Seguir"}
    </button>
  );
}

function relationNote(relation: Relation): string | undefined {
  if (relation === "following") {
    return "aguardando seguir de volta";
  }
  if (relation === "requested") {
    return "pedido enviado";
  }
  if (relation === "incoming") {
    return "quer te seguir";
  }
  if (relation === "follower") {
    return "segue você";
  }
  return undefined;
}

export function MessagesPage({ arg }: { arg: string }): ReactElement {
  const { me, isCloudUser } = useAprova();
  if (me === undefined || !isCloudUser) {
    return (
      <div className="stack lg">
        <div className="page-head">
          <div>
            <h1>Mensagens</h1>
            <p>Converse com quem você segue e que segue você de volta.</p>
          </div>
        </div>
        <div className="card">
          <EmptyState
            icon="mail"
            title="Entre com uma conta para usar as mensagens"
            text="As mensagens funcionam apenas com contas reais (e-mail ou Google). A conta de demonstração não troca mensagens."
          />
        </div>
      </div>
    );
  }
  return <MessagesInner meId={me.id} arg={arg} />;
}

function MessagesInner({ meId, arg }: { meId: string; arg: string }): ReactElement {
  const { toast, navigate, confirm } = useAprova();
  const partnerId = isValidUserId(arg) ? arg.toLowerCase() : null;

  const [tab, setTab] = useState<Tab>("conversas");
  const [follows, setFollows] = useState<Array<FollowRow>>([]);
  const [blocks, setBlocks] = useState<Array<string>>([]);
  const [recent, setRecent] = useState<Array<MessageRow>>([]);
  const [thread, setThread] = useState<Array<MessageRow>>([]);
  const [cards, setCards] = useState<ReadonlyMap<string, ProfileCard>>(new Map());
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [searchText, setSearchText] = useState("");
  const [hits, setHits] = useState<Array<SearchHit>>([]);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState("");
  const [searchTick, setSearchTick] = useState(0);

  const cardsRef = useRef<Map<string, ProfileCard>>(new Map());
  const searchSeq = useRef(0);
  const logRef = useRef<HTMLDivElement | null>(null);

  const rememberCards = useCallback((list: ReadonlyArray<ProfileCard>) => {
    if (list.length === 0) {
      return;
    }
    for (const card of list) {
      cardsRef.current.set(card.id, card);
    }
    setCards(new Map(cardsRef.current));
  }, []);

  const refresh = useCallback(async (): Promise<void> => {
    const [followsRes, blocksRes, recentRes] = await Promise.all([
      loadFollows(),
      loadBlocks(),
      loadRecentMessages(meId),
    ]);
    if (!followsRes.ok) {
      setLoadError(followsRes.error);
      setLoading(false);
      return;
    }
    if (!blocksRes.ok) {
      setLoadError(blocksRes.error);
      setLoading(false);
      return;
    }
    if (!recentRes.ok) {
      setLoadError(recentRes.error);
      setLoading(false);
      return;
    }
    setLoadError("");
    setFollows(followsRes.data);
    setBlocks(blocksRes.data);
    setRecent(recentRes.data);

    const ids = new Set<string>();
    for (const row of followsRes.data) {
      ids.add(row.follower_id === meId ? row.followee_id : row.follower_id);
    }
    for (const id of blocksRes.data) {
      ids.add(id);
    }
    for (const conv of buildConversations(recentRes.data, meId)) {
      ids.add(conv.partnerId);
    }
    if (partnerId !== null) {
      ids.add(partnerId);
    }
    const missing = [...ids].filter((id) => !cardsRef.current.has(id));
    if (missing.length > 0) {
      const cardsRes = await loadCards(missing);
      if (cardsRes.ok) {
        rememberCards(cardsRes.data);
      }
    }
    setLoading(false);
  }, [meId, partnerId, rememberCards]);

  const reloadThread = useCallback(async (): Promise<void> => {
    if (partnerId === null) {
      return;
    }
    const res = await loadThread(meId, partnerId);
    if (!res.ok) {
      toast(res.error, "error");
      return;
    }
    setThread(res.data);
    const hasUnread = res.data.some((m) => m.recipient_id === meId && m.read_at === null);
    if (hasUnread) {
      const marked = await markThreadRead(meId, partnerId);
      if (marked.ok) {
        notifyMessagesChanged();
        void refresh();
      }
    }
  }, [meId, partnerId, refresh, toast]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  useEffect(() => {
    setThread([]);
    setDraft("");
    void reloadThread();
  }, [reloadThread]);

  useEffect(() => {
    const refreshAll = (): void => {
      void refresh();
      void reloadThread();
    };
    const unsubscribe = subscribeToMessages(meId, "page", () => {
      notifyMessagesChanged();
      refreshAll();
    });
    const timer = window.setInterval(() => {
      if (!document.hidden) {
        refreshAll();
      }
    }, POLL_MS);
    return () => {
      unsubscribe();
      window.clearInterval(timer);
    };
  }, [meId, refresh, reloadThread]);

  useEffect(() => {
    const el = logRef.current;
    if (el !== null) {
      el.scrollTop = el.scrollHeight;
    }
  }, [thread.length, partnerId]);

  useEffect(() => {
    const term = searchText.trim();
    if (term.length < 2) {
      setHits([]);
      setSearching(false);
      setSearchError("");
      return () => {
        // noop
      };
    }
    setSearching(true);
    searchSeq.current += 1;
    const seq = searchSeq.current;
    const timer = window.setTimeout(() => {
      void (async () => {
        const res = await searchProfiles(term);
        if (seq !== searchSeq.current) {
          return;
        }
        setSearching(false);
        if (!res.ok) {
          setSearchError(res.error);
          setHits([]);
          return;
        }
        setSearchError("");
        rememberCards(res.data);
        setHits(res.data);
      })();
    }, 300);
    return () => {
      window.clearTimeout(timer);
      searchSeq.current += 1;
    };
  }, [searchText, searchTick, rememberCards]);

  const statusOf = useCallback(
    (otherId: string): Relation => {
      const mine = follows.find((f) => f.follower_id === meId && f.followee_id === otherId);
      const theirs = follows.find((f) => f.follower_id === otherId && f.followee_id === meId);
      return relationOf(mine?.status ?? null, theirs?.status ?? null);
    },
    [follows, meId],
  );

  const conversations = useMemo(() => buildConversations(recent, meId), [recent, meId]);
  const totalUnread = conversations.reduce((sum, c) => sum + c.unread, 0);
  const incomingRequests = follows.filter((f) => f.followee_id === meId && f.status === "pending");
  const sentRequests = follows.filter((f) => f.follower_id === meId && f.status === "pending");
  const mutualIds = useMemo(() => {
    const ids: Array<string> = [];
    for (const row of follows) {
      if (row.follower_id === meId && row.status === "accepted") {
        const back = follows.some(
          (f) => f.follower_id === row.followee_id && f.followee_id === meId && f.status === "accepted",
        );
        if (back && !blocks.includes(row.followee_id)) {
          ids.push(row.followee_id);
        }
      }
    }
    return ids;
  }, [follows, blocks, meId]);

  const runAction = useCallback(
    async (action: () => Promise<ApiResult<null>>, okMessage: string): Promise<void> => {
      const res = await action();
      if (!res.ok) {
        toast(res.error, "error");
        return;
      }
      toast(okMessage, "ok");
      await refresh();
      setSearchTick((n) => n + 1);
    },
    [refresh, toast],
  );

  const onFollow = (id: string): void => {
    void runAction(
      () => followUser(meId, id),
      "Pronto! Vocês conversam quando os dois se seguirem.",
    );
  };
  const onUnfollow = (id: string): void => {
    void runAction(() => unfollowUser(meId, id), "Vínculo desfeito.");
  };
  const onAnswer = (id: string, accept: boolean): void => {
    void runAction(
      () => answerFollowRequest(meId, id, accept),
      accept ? "Pedido aceito." : "Pedido recusado.",
    );
  };
  const onMessage = (id: string): void => {
    navigate(`#mensagens/${id}`);
  };
  const onUnblock = (id: string): void => {
    void runAction(() => unblockUser(meId, id), "Perfil desbloqueado.");
  };

  const onBlock = (id: string): void => {
    void (async () => {
      const card = cardsRef.current.get(id);
      const ok = await confirm({
        title: "Bloquear este perfil?",
        text: `${card === undefined ? "Este perfil" : card.name} não poderá mais te enviar mensagens nem te seguir, e o vínculo de seguir entre vocês será removido.`,
        ok: "Bloquear",
        danger: true,
      });
      if (!ok) {
        return;
      }
      const res = await blockUser(meId, id);
      if (!res.ok) {
        toast(res.error, "error");
        return;
      }
      toast("Perfil bloqueado.", "ok");
      await refresh();
      navigate("#mensagens");
    })();
  };

  const onSend = (): void => {
    if (partnerId === null || sending) {
      return;
    }
    const problem = validateMessageBody(draft);
    if (problem !== null) {
      toast(problem, "error");
      return;
    }
    setSending(true);
    void (async () => {
      const res = await sendMessage(meId, partnerId, draft);
      setSending(false);
      if (!res.ok) {
        toast(res.error, "error");
        return;
      }
      setDraft("");
      setThread((prev) => mergeMessages(prev, [res.data]));
      notifyMessagesChanged();
      void refresh();
    })();
  };

  const onDeleteMessage = (id: string): void => {
    void (async () => {
      const ok = await confirm({
        title: "Apagar mensagem?",
        text: "A mensagem será removida para as duas pessoas.",
        ok: "Apagar",
        danger: true,
      });
      if (!ok) {
        return;
      }
      const res = await deleteMessage(id);
      if (!res.ok) {
        toast(res.error, "error");
        return;
      }
      setThread((prev) => prev.filter((m) => m.id !== id));
      void refresh();
    })();
  };

  const onComposerKey = (e: KeyboardEvent<HTMLTextAreaElement>): void => {
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      onSend();
    }
  };

  const partnerCard = partnerId === null ? undefined : cards.get(partnerId);
  const partnerRelation = partnerId === null ? "none" : statusOf(partnerId);
  const partnerBlocked = partnerId !== null && blocks.includes(partnerId);
  const canSend = partnerRelation === "mutual" && !partnerBlocked;

  const sidePanel = (
    <section className="card msgs-side" aria-label="Conversas e contatos">
      <div className="tabs" role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={tab === "conversas"}
          onClick={() => {
            setTab("conversas");
          }}
        >
          Conversas{totalUnread > 0 ? ` (${String(totalUnread)})` : ""}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "contatos"}
          onClick={() => {
            setTab("contatos");
          }}
        >
          Contatos{incomingRequests.length > 0 ? ` (${String(incomingRequests.length)})` : ""}
        </button>
      </div>

      {tab === "conversas" ? (
        conversations.length === 0 ? (
          <EmptyState
            icon="mail"
            title="Nenhuma conversa ainda"
            text="Procure um colega na aba Contatos. Quando vocês se seguirem, é só mandar mensagem."
            action={
              <button
                type="button"
                className="btn sm"
                onClick={() => {
                  setTab("contatos");
                }}
              >
                Buscar perfis
              </button>
            }
          />
        ) : (
          <ul className="msg-list">
            {conversations.map((conv) => {
              const card = cards.get(conv.partnerId);
              const mine = conv.last.sender_id === meId;
              return (
                <li key={conv.partnerId}>
                  <a
                    className="msg-item"
                    href={`#mensagens/${conv.partnerId}`}
                    aria-current={conv.partnerId === partnerId ? "page" : undefined}
                  >
                    <CardAvatar card={card} />
                    <span className="msg-item-t">
                      <b>{card === undefined ? "Perfil indisponível" : card.name}</b>
                      <span className="small muted msg-snippet">
                        {mine ? "Você: " : ""}
                        {conv.last.body}
                      </span>
                    </span>
                    <span className="msg-item-m">
                      <span className="tiny faint">{fmtDay(conv.last.created_at)}</span>
                      {conv.unread > 0 ? (
                        <span className="msg-badge" aria-label={`${String(conv.unread)} não lidas`}>
                          {conv.unread}
                        </span>
                      ) : null}
                    </span>
                  </a>
                </li>
              );
            })}
          </ul>
        )
      ) : (
        <div className="stack">
          <div className="field">
            <label htmlFor="f-msg-search">Buscar perfis</label>
            <input
              className="input"
              id="f-msg-search"
              type="search"
              placeholder="Nome ou @usuario (mín. 2 letras)"
              autoComplete="off"
              maxLength={50}
              value={searchText}
              onChange={(e) => {
                setSearchText(e.target.value);
              }}
            />
          </div>
          {searching ? <p className="small muted">Buscando...</p> : null}
          {searchError === "" ? null : (
            <div className="err" role="alert">
              {searchError}
            </div>
          )}
          {searchText.trim().length >= 2 && !searching && searchError === "" && hits.length === 0 ? (
            <p className="small muted">Nenhum perfil encontrado. Perfis privados não aparecem na busca.</p>
          ) : null}
          {hits.map((hit) => {
            const relation = relationOf(hit.iFollow, hit.followsMe);
            return (
              <PersonRow key={hit.id} card={hit} note={relationNote(relation)}>
                <RelationActions
                  relation={relation}
                  targetId={hit.id}
                  onFollow={onFollow}
                  onUnfollow={onUnfollow}
                  onAnswer={onAnswer}
                  onMessage={onMessage}
                />
              </PersonRow>
            );
          })}

          {incomingRequests.length > 0 ? (
            <div className="stack">
              <h3>Pedidos para te seguir</h3>
              {incomingRequests.map((row) => (
                <PersonRow key={row.follower_id} card={cards.get(row.follower_id)}>
                  <RelationActions
                    relation="incoming"
                    targetId={row.follower_id}
                    onFollow={onFollow}
                    onUnfollow={onUnfollow}
                    onAnswer={onAnswer}
                    onMessage={onMessage}
                  />
                </PersonRow>
              ))}
            </div>
          ) : null}

          <div className="stack">
            <h3>Contatos mútuos</h3>
            {mutualIds.length === 0 ? (
              <p className="small muted">
                Você conversa com quem te segue de volta. Siga alguém pela busca acima.
              </p>
            ) : (
              mutualIds.map((id) => (
                <PersonRow key={id} card={cards.get(id)}>
                  <RelationActions
                    relation="mutual"
                    targetId={id}
                    onFollow={onFollow}
                    onUnfollow={onUnfollow}
                    onAnswer={onAnswer}
                    onMessage={onMessage}
                  />
                </PersonRow>
              ))
            )}
          </div>

          {sentRequests.length > 0 ? (
            <div className="stack">
              <h3>Pedidos enviados</h3>
              {sentRequests.map((row) => (
                <PersonRow key={row.followee_id} card={cards.get(row.followee_id)} note="aguardando aprovação">
                  <RelationActions
                    relation="requested"
                    targetId={row.followee_id}
                    onFollow={onFollow}
                    onUnfollow={onUnfollow}
                    onAnswer={onAnswer}
                    onMessage={onMessage}
                  />
                </PersonRow>
              ))}
            </div>
          ) : null}

          {blocks.length > 0 ? (
            <div className="stack">
              <h3>Bloqueados</h3>
              {blocks.map((id) => (
                <PersonRow key={id} card={cards.get(id)}>
                  <button
                    type="button"
                    className="btn sm ghost"
                    onClick={() => {
                      onUnblock(id);
                    }}
                  >
                    Desbloquear
                  </button>
                </PersonRow>
              ))}
            </div>
          ) : null}
        </div>
      )}
    </section>
  );

  const threadPanel =
    partnerId === null ? (
      <section className="card msgs-main msgs-empty" aria-label="Conversa">
        <EmptyState
          icon="mail"
          title="Selecione uma conversa"
          text="Escolha alguém da lista ou busque um perfil na aba Contatos."
        />
      </section>
    ) : (
      <section className="card msgs-main" aria-label="Conversa">
        <header className="msgs-head">
          <a className="link msgs-back" href="#mensagens">
            ← Conversas
          </a>
          <CardAvatar card={partnerCard} />
          <div className="msg-person-t">
            <b>{partnerCard === undefined ? "Perfil indisponível" : partnerCard.name}</b>
            <span className="small muted">
              {partnerCard === undefined ? "" : `@${partnerCard.username}`}
            </span>
          </div>
          <div className="msg-person-a">
            {partnerBlocked ? (
              <button
                type="button"
                className="btn sm ghost"
                onClick={() => {
                  onUnblock(partnerId);
                }}
              >
                Desbloquear
              </button>
            ) : (
              <>
                {partnerRelation === "mutual" || partnerRelation === "following" ? (
                  <button
                    type="button"
                    className="btn sm ghost"
                    onClick={() => {
                      onUnfollow(partnerId);
                    }}
                  >
                    Deixar de seguir
                  </button>
                ) : null}
                <button
                  type="button"
                  className="btn sm danger"
                  onClick={() => {
                    onBlock(partnerId);
                  }}
                >
                  Bloquear
                </button>
              </>
            )}
          </div>
        </header>

        <div className="msgs-log" ref={logRef} role="log" aria-live="polite" aria-label="Mensagens">
          {thread.length === 0 ? (
            <p className="small muted msgs-none">
              {canSend ? "Nenhuma mensagem ainda. Diga olá!" : "Sem mensagens nesta conversa."}
            </p>
          ) : (
            thread.map((m, i) => {
              const mine = m.sender_id === meId;
              const prev = thread[i - 1];
              const newDay = prev === undefined || dayKeyOf(prev.created_at) !== dayKeyOf(m.created_at);
              return (
                <div key={m.id} className="msg-row">
                  {newDay ? <div className="msg-day tiny faint">{fmtDay(m.created_at)}</div> : null}
                  <div className={mine ? "msg-bubble mine" : "msg-bubble"}>
                    <span className="msg-body">{m.body}</span>
                    <span className="msg-meta tiny">
                      {fmtTime(m.created_at)}
                      {mine && m.read_at !== null ? " · lida" : ""}
                      {mine ? (
                        <button
                          type="button"
                          className="msg-del"
                          aria-label="Apagar mensagem"
                          onClick={() => {
                            onDeleteMessage(m.id);
                          }}
                        >
                          <Icon name="trash" />
                        </button>
                      ) : null}
                    </span>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {canSend ? (
          <form
            className="msgs-composer"
            onSubmit={(e) => {
              e.preventDefault();
              onSend();
            }}
          >
            <label className="sr" htmlFor="f-msg-draft">
              Escreva sua mensagem
            </label>
            <textarea
              className="input"
              id="f-msg-draft"
              rows={2}
              maxLength={MAX_MESSAGE_LENGTH}
              placeholder="Escreva uma mensagem (Enter envia, Shift+Enter quebra a linha)"
              value={draft}
              onChange={(e) => {
                setDraft(e.target.value);
              }}
              onKeyDown={onComposerKey}
            />
            <button className="btn" type="submit" disabled={sending || draft.trim() === ""}>
              <Icon name="send" /> {sending ? "Enviando..." : "Enviar"}
            </button>
          </form>
        ) : (
          <div className="note info msgs-lock">
            {partnerBlocked
              ? "Você bloqueou este perfil. Desbloqueie para voltar a conversar."
              : partnerRelation === "incoming"
                ? "Esta pessoa pediu para te seguir. Aceite o pedido na aba Contatos para poder conversar."
                : "Vocês precisam se seguir mutuamente para trocar mensagens."}
            {partnerBlocked || partnerCard === undefined ? null : (
              <div style={{ marginTop: 10 }}>
                <RelationActions
                  relation={partnerRelation}
                  targetId={partnerId}
                  onFollow={onFollow}
                  onUnfollow={onUnfollow}
                  onAnswer={onAnswer}
                  onMessage={onMessage}
                />
              </div>
            )}
          </div>
        )}
      </section>
    );

  return (
    <div className="stack lg">
      <div className="page-head">
        <div>
          <h1>Mensagens</h1>
          <p>Converse com quem você segue e que segue você de volta.</p>
        </div>
      </div>
      {loadError === "" ? null : (
        <div className="note" role="alert">
          <div className="row wrap between" style={{ gap: 10 }}>
            <span>{loadError}</span>
            <button
              type="button"
              className="btn sm ghost"
              onClick={() => {
                setLoading(true);
                void refresh();
              }}
            >
              Tentar de novo
            </button>
          </div>
        </div>
      )}
      {loading && loadError === "" ? (
        <p className="muted" role="status">
          Carregando mensagens...
        </p>
      ) : (
        <div className="msgs" data-thread={partnerId === null ? "closed" : "open"}>
          {sidePanel}
          {threadPanel}
        </div>
      )}
    </div>
  );
}

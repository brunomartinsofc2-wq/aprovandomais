import { useState } from "react";
import type { ReactElement } from "react";

import { DemoTag } from "../components/UiPrimitives";
import {
  ACHIEVEMENTS,
  checkAchievements,
  computeLevel,
  computeStreak,
  computeWeeklyLeague,
  dayKey,
  fmtAgo,
  fmtNum,
  getChallengeStates,
  grantXp,
  isBlocked,
  monthStart,
  plural,
  profileHref,
  totalXp,
  weekStart,
} from "../core";
import { Icon, UserAvatar } from "../icons";
import { useAprova } from "../store";
import type { User } from "../types";

const XP_RULES: ReadonlyArray<readonly [string, string]> = [
  ["Registrar sessão cronometrada", "20 XP + bônus por tempo e questões (limite de 100 XP/dia)"],
  ["Lançamento manual", "50% do XP de uma sessão cronometrada"],
  ["Estudar no dia (constância)", "+10 XP por dia estudado"],
  ["Sequências", "+50 XP aos 7 dias, +100 aos 14, +250 aos 30"],
  ["Meta diária / semanal", "+15 XP / +50 XP"],
  ["Responder dúvida", "+15 XP (limite de 60 XP/dia)"],
  ["Resposta marcada como solução", "+40 XP (limite de 120 XP/dia)"],
  ["Publicar material", "+30 XP (limite de 60 XP/dia)"],
  ["Desafios semanais", "30 a 60 XP cada"],
];

export function RankingPage(): ReactElement {
  const { db, me, mutate, toast } = useAprova();
  const [tab, setTab] = useState<"league" | "week" | "month" | "all">("league");
  if (me === undefined) {
    return <div />;
  }
  const now = new Date();
  const from =
    tab === "week" ? weekStart(now).getTime() : tab === "month" ? monthStart(now).getTime() : 0;
  const rows = db.users
    .filter((u) => u.id === me.id || (u.privacy.profile !== "private" && !isBlocked(db, me.id, u.id)))
    .map((u) => ({ u, xp: totalXp(db, u.id, from), st: computeStreak(db, u.id).current }))
    .filter((r) => r.xp > 0 || r.u.id === me.id)
    .toSorted((a, b) => b.xp - a.xp);

  const league = computeWeeklyLeague(db, me.id, now);
  const pos = rows.findIndex((r) => r.u.id === me.id);
  const myXp = totalXp(db, me.id);
  const lv = computeLevel(myXp);
  const challenges = getChallengeStates(db, me.id);
  const top = rows.slice(0, 10);
  const podium = rows.slice(0, 3);
  const podiumOrder = [1, 0, 2].filter((i) => podium[i] !== undefined);

  const renderRow = (r: { u: User; xp: number; st: number }, idx: number): ReactElement => {
    const userLevel = computeLevel(totalXp(db, r.u.id)).level;
    return (
      <div key={r.u.id} className={r.u.id === me.id ? "rank-row me" : "rank-row"}>
        <span className="pos num">{idx + 1}</span>
        <UserAvatar user={r.u} size="sm" />
        <div style={{ minWidth: 0 }}>
          <a href={profileHref(r.u)}><b>{r.u.name}</b></a> <DemoTag demo={r.u.demo} />
          <div className="tiny muted">
            Nível {userLevel} · {r.st} {plural(r.st, "dia", "dias")} de sequência
          </div>
        </div>
        <b className="num">{fmtNum(r.xp)} XP</b>
      </div>
    );
  };

  return (
    <div>
      <div className="page-head">
        <div>
          <h1>Ranking</h1>
          <p>O XP valoriza constância, colaboração e participação, não só horas de estudo.</p>
        </div>
        <div className="tabs" role="tablist">
          {([["league", "Liga semanal"], ["week", "Semanal"], ["month", "Mensal"], ["all", "Geral"]] as const).map(([v, lbl]) => (
            <button
              key={v}
              type="button"
              role="tab"
              aria-selected={tab === v}
              onClick={() => {
                setTab(v);
              }}
            >
              {lbl}
            </button>
          ))}
        </div>
      </div>

      <div className="grid" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))", alignItems: "start" }}>
        <div className="stack lg" style={{ minWidth: 0 }}>
          {tab === "league" ? (
            <section className="card">
              <div className="card-h">
                <div>
                  <h2><Icon name="trophy" /> {league.name}</h2>
                  <p className="small muted">
                    Níveis {league.minLevel}{league.maxLevel === null ? "+" : ` a ${String(league.maxLevel)}`} · ordenado pela evolução semanal de XP
                  </p>
                </div>
                <span className="pill">
                  {league.rows.length} {plural(league.rows.length, "estudante", "estudantes")}
                </span>
              </div>
              <div className="stack" style={{ gap: 6 }}>
                {league.rows.map((r, idx) => {
                  const rowCls = [
                    "rank-row",
                    r.user.id === me.id ? "me" : "",
                    r.zone === "promote" ? "promote" : r.zone === "relegate" ? "relegate" : "",
                  ]
                    .filter((c) => c !== "")
                    .join(" ");
                  return (
                    <div key={r.user.id} className={rowCls}>
                      <span className="pos num">{idx + 1}</span>
                      <UserAvatar user={r.user} size="sm" />
                      <div style={{ minWidth: 0 }}>
                        <div className="row wrap" style={{ gap: 6 }}>
                          <a href={profileHref(r.user)}><b>{r.user.name}</b></a>
                          <DemoTag demo={r.user.demo} />
                          {r.zone === "promote" ? (
                            <span className="pill ok">Promoção</span>
                          ) : r.zone === "relegate" ? (
                            <span className="pill bad">Rebaixamento</span>
                          ) : null}
                        </div>
                        <div className="tiny muted">
                          Nível {r.level} · {fmtNum(r.weeklyXp)} XP esta semana · {r.streak} {plural(r.streak, "dia", "dias")}
                        </div>
                      </div>
                      <b className="num" style={{ color: r.evolution >= 0 ? "var(--ok)" : "var(--bad)" }}>
                        {r.evolution >= 0 ? "+" : ""}{fmtNum(r.evolution)} XP
                      </b>
                    </div>
                  );
                })}
              </div>
              <p className="tiny muted" style={{ marginTop: 12 }}>
                A evolução compara o XP desta semana com o da semana passada. Quem evolui mais sobe de liga; os últimos colocados (exceto na Bronze) entram na zona de rebaixamento.
              </p>
            </section>
          ) : (
            <section className="card">
              <div className="podium">
              {podiumOrder.map((i) => {
                const r = podium[i];
                if (r === undefined) {
                  return null;
                }
                return (
                  <div key={r.u.id} className={`pod p${String(i + 1)}`}>
                    <span className="pill">{i + 1}º</span>
                    <UserAvatar user={r.u} size={i === 0 ? "lg" : ""} />
                    <b className="small" style={{ overflowWrap: "anywhere" }}>
                      {r.u.name.split(" ")[0]}
                    </b>
                    <span className="small muted num">{fmtNum(r.xp)} XP</span>
                  </div>
                );
              })}
            </div>
            <div className="stack" style={{ gap: 4 }}>
              {top.map((r, i) => renderRow(r, i))}
              {pos >= 10 && rows[pos] !== undefined ? (
                <>
                  <div className="tiny muted" style={{ textAlign: "center" }}>…</div>
                  {renderRow(rows[pos], pos)}
                </>
              ) : null}
              {rows.length === 0 ? (
                <p className="muted">Ninguém pontuou neste período ainda.</p>
              ) : null}
            </div>
            {rows.some((r) => r.u.demo) ? (
              <p className="tiny muted" style={{ marginTop: 10 }}>
                Parte dos estudantes e pontuações são fictícios, para demonstração.
              </p>
            ) : null}
            </section>
          )}

          <section className="card">
            <div className="card-h">
              <h2><Icon name="target" /> Desafios da semana</h2>
              <span className="small muted">renovam toda segunda</span>
            </div>
            <div className="stack">
              {challenges.map((c) => (
                <div key={c.id}>
                  <div className="row between">
                    <b>{c.title}</b>
                    <span className="small muted num">
                      {c.value}/{c.target}
                    </span>
                  </div>
                  <div className={c.done ? "progress ok" : "progress"} style={{ margin: "8px 0" }}>
                    <i style={{ width: `${String((c.value / c.target) * 100)}%` }} />
                  </div>
                  <div className="row between">
                    <span className="small muted">Recompensa: {c.xp} XP</span>
                    {c.claimed ? (
                      <span className="pill ok"><Icon name="check" /> Resgatado</span>
                    ) : c.done ? (
                      <button
                        type="button"
                        className="btn sm"
                        onClick={() => {
                          const wk = dayKey(weekStart());
                          mutate((draft) => {
                            draft.claims.push({ uid: me.id, id: c.id, week: wk });
                            grantXp(
                              draft,
                              me.id,
                              "challenge",
                              c.xp,
                              `Desafio concluído: ${c.title}`,
                              `ch-${c.id}-${wk}`,
                            );
                            checkAchievements(draft, me.id);
                          });
                          toast(`Desafio concluído! +${String(c.xp)} XP`, "ok");
                        }}
                      >
                        Resgatar {c.xp} XP
                      </button>
                    ) : null}
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>

        <div className="stack lg" style={{ minWidth: 0 }}>
          <section className="card">
            <div className="row" style={{ gap: 14 }}>
              <div className="avatar lg" style={{ background: "var(--grad-brand)" }}>
                {lv.level}
              </div>
              <div className="grow">
                <h2>
                  Nível {lv.level} · {lv.name}
                </h2>
                <div className="small muted num">
                  {fmtNum(myXp)} XP · faltam {fmtNum(lv.toNext)} para o nível {lv.level + 1}
                </div>
              </div>
            </div>
            <div
              className="progress xpbar"
              style={{ marginTop: 14 }}
              role="progressbar"
              aria-valuenow={lv.pct}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label="Progresso até o próximo nível"
            >
              <i style={{ width: `${String(lv.pct)}%` }} />
            </div>
            {tab === "league" && league.myRank >= 0 ? (
              <p className="small muted" style={{ marginTop: 10 }}>
                Você está em {league.myRank + 1}º lugar na {league.name}.
              </p>
            ) : pos >= 0 ? (
              <p className="small muted" style={{ marginTop: 10 }}>
                Você está em {pos + 1}º lugar no ranking{" "}
                {tab === "week" ? "semanal" : tab === "month" ? "mensal" : "geral"}.
              </p>
            ) : null}
          </section>

          <section className="card">
            <div className="card-h">
              <h2><Icon name="award" /> Medalhas</h2>
              <span className="small muted">
                {me.badges.length} de {ACHIEVEMENTS.length}
              </span>
            </div>
            <div className="badges">
              {ACHIEVEMENTS.map((b) => {
                const got = me.badges.find((x) => x.id === b.id);
                return (
                  <div key={b.id} className={got === undefined ? "badge locked" : "badge"} title={b.desc}>
                    <div className="bi"><Icon name={got === undefined ? "lock" : b.icon} /></div>
                    <b className="small">{b.name}</b>
                    <span className="tiny muted">
                      {got === undefined ? b.desc : `Conquistada ${fmtAgo(got.at)}`}
                    </span>
                  </div>
                );
              })}
            </div>
          </section>

          <section className="card">
            <div className="card-h">
              <h2><Icon name="zap" /> Como ganhar XP</h2>
            </div>
            {XP_RULES.map(([a, b]) => (
              <div
                key={a}
                className="row between"
                style={{ padding: "8px 0", borderBottom: "1px solid var(--line)", gap: 16 }}
              >
                <span>{a}</span>
                <span className="small muted" style={{ textAlign: "right" }}>{b}</span>
              </div>
            ))}
          </section>
        </div>
      </div>
    </div>
  );
}
import { useState } from "react";
import type { ReactElement } from "react";

import { DemoTag } from "../components/UiPrimitives";
import {
  ACHIEVEMENTS,
  checkAchievements,
  computeLevel,
  computeStreak,
  dayKey,
  fmtAgo,
  fmtNum,
  getChallengeStates,
  grantXp,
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
  ["Registrar sessão de estudo", "20 XP + bônus por tempo e questões (até 3 por dia)"],
  ["Estudar no dia (constância)", "+10 XP por dia estudado"],
  ["Sequências", "+50 XP aos 7 dias, +100 aos 14, +250 aos 30"],
  ["Meta diária / semanal", "+15 XP / +50 XP"],
  ["Responder dúvida", "+15 XP"],
  ["Resposta marcada como solução", "+40 XP"],
  ["Publicar material", "+30 XP"],
  ["Desafios semanais", "30 a 60 XP cada"],
];

export function RankingPage(): ReactElement {
  const { db, me, mutate, toast } = useAprova();
  const [tab, setTab] = useState<"week" | "month" | "all">("week");
  if (me === undefined) {
    return <div />;
  }
  const now = new Date();
  const from =
    tab === "week" ? weekStart(now).getTime() : tab === "month" ? monthStart(now).getTime() : 0;
  const rows = db.users
    .filter((u) => u.privacy.profile !== "private" || u.id === me.id)
    .map((u) => ({ u, xp: totalXp(db, u.id, from), st: computeStreak(db, u.id).current }))
    .filter((r) => r.xp > 0 || r.u.id === me.id)
    .toSorted((a, b) => b.xp - a.xp);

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
          {([["week", "Semanal"], ["month", "Mensal"], ["all", "Geral"]] as const).map(([v, lbl]) => (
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
            {pos >= 0 ? (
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
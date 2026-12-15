import { useEffect, useState } from "react";
import type { ReactElement } from "react";

import { BarsChart, DonutChart, LineChart, SparkChart } from "../charts";
import { DemoTag } from "../components/UiPrimitives";
import {
  PERIOD_KEY,
  SUBJECTS,
  addDays,
  bySubjectStats,
  computeStreak,
  dayKey,
  dayMap,
  daySeries,
  diffLabel,
  fmtAgo,
  fmtDur,
  fmtHours,
  fmtNum,
  getSubject,
  getUser,
  goalAt,
  lsGetJson,
  lsSetJson,
  monthStart,
  pad,
  photoSrc,
  plural,
  postHref,
  questionHref,
  rangeStats,
  recordsOf,
  startOfDay,
  totalStats,
  weekStart,
} from "../core";
import { Icon, UserAvatar } from "../icons";
import { useAprova } from "../store";

const DOW = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];

function dm(d: Date): string {
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}`;
}

function hs(sec: number): string {
  return `${fmtHours(sec, 1)}h`;
}

function TrendBadge({
  cur,
  prev,
  suffix = "",
  title = "Em relação ao período anterior equivalente",
}: {
  cur: number;
  prev: number;
  suffix?: string;
  title?: string;
}): ReactElement | null {
  if (prev === 0) {
    return null;
  }
  const p = Math.round(((cur - prev) / prev) * 100);
  return (
    <span className={p < 0 ? "trend down" : "trend"} title={title}>
      {p < 0 ? "↓" : "↑"} {Math.abs(p)}%{suffix === "" ? "" : ` (${suffix})`}
    </span>
  );
}

export function openExamDateModal(
  me: { id: string; enemDate: string | null; enemName: string },
  openModal: ReturnType<typeof useAprova>["openModal"],
  closeModal: ReturnType<typeof useAprova>["closeModal"],
  mutate: ReturnType<typeof useAprova>["mutate"],
  toast: ReturnType<typeof useAprova>["toast"],
): void {
  function ExamForm(): ReactElement {
    const [name, setName] = useState(me.enemName || "ENEM");
    const [date, setDate] = useState(me.enemDate === null ? "" : me.enemDate.slice(0, 16));
    const [err, setErr] = useState("");
    return (
      <form
        className="stack"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          if (date === "") {
            setErr("Informe a data e o horário.");
            return;
          }
          if (new Date(date).getTime() <= Date.now()) {
            setErr("Escolha uma data futura.");
            return;
          }
          mutate((draft) => {
            const u = getUser(draft, me.id);
            if (u !== undefined) {
              u.enemDate = date;
              u.enemName = name.trim() === "" ? "ENEM" : name.trim();
            }
          });
          closeModal();
          toast("Data da prova salva.", "ok");
        }}
      >
        <div className="note info">
          O APROVA não preenche a data sozinho. Consulte o calendário oficial do Inep e informe aqui a data e o horário de início.
        </div>
        <div className="field">
          <label htmlFor="f-exam-name">Nome da prova</label>
          <input
            className="input"
            id="f-exam-name"
            maxLength={30}
            value={name}
            onChange={(e) => {
              setName(e.target.value);
            }}
          />
        </div>
        <div className={err === "" ? "field" : "field bad"}>
          <label htmlFor="f-exam-date">Data e horário</label>
          <input
            className="input"
            id="f-exam-date"
            type="datetime-local"
            value={date}
            onChange={(e) => {
              setDate(e.target.value);
            }}
          />
          {err === "" ? null : <div className="err" role="alert">{err}</div>}
        </div>
        <div className="modal-f">
          {me.enemDate === null ? null : (
            <button
              type="button"
              className="btn danger"
              onClick={() => {
                mutate((draft) => {
                  const u = getUser(draft, me.id);
                  if (u !== undefined) {
                    u.enemDate = null;
                  }
                });
                closeModal();
              }}
            >
              Remover data
            </button>
          )}
          <button className="btn" type="submit">
            Salvar
          </button>
        </div>
      </form>
    );
  }
  openModal({ title: "Data da prova", size: "narrow", content: <ExamForm /> });
}

interface GoalFieldErrors {
  daily?: string;
  weekly?: string;
}

function GoalsForm({
  uid,
  initialDaily,
  initialWeekly,
  mutate,
  closeModal,
  toast,
}: {
  uid: string;
  initialDaily: number;
  initialWeekly: number;
  mutate: ReturnType<typeof useAprova>["mutate"];
  closeModal: ReturnType<typeof useAprova>["closeModal"];
  toast: ReturnType<typeof useAprova>["toast"];
}): ReactElement {
  const [daily, setDaily] = useState(String(initialDaily));
  const [weekly, setWeekly] = useState(String(initialWeekly));
  const [errs, setErrs] = useState<GoalFieldErrors>({});
  return (
    <form
      className="stack"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        const dh = Number(daily);
        const wh = Number(weekly);
        const nextErrs: GoalFieldErrors = {};
        if (!(dh >= 0.25 && dh <= 16)) {
          nextErrs.daily = "Informe entre 0,25 e 16 horas.";
        }
        if (!(wh >= 0.5 && wh <= 112)) {
          nextErrs.weekly = "Informe entre 0,5 e 112 horas.";
        } else if (nextErrs.daily === undefined && wh < dh) {
          nextErrs.weekly = "A meta semanal não pode ser menor que a diária.";
        }
        setErrs(nextErrs);
        if (nextErrs.daily !== undefined || nextErrs.weekly !== undefined) {
          return;
        }
        mutate((draft) => {
          const u = getUser(draft, uid);
          if (u === undefined) {
            return;
          }
          u.goals = { dailyMin: Math.round(dh * 60), weeklyMin: Math.round(wh * 60) };
          const k = dayKey();
          const filtered = u.goalLog.filter((x) => x.from !== k);
          filtered.push({ from: k, daily: u.goals.dailyMin, weekly: u.goals.weeklyMin });
          u.goalLog = filtered.toSorted((a, b) => (a.from < b.from ? -1 : 1));
        });
        closeModal();
        toast("Metas atualizadas.", "ok");
      }}
    >
      <div className={errs.daily === undefined ? "field" : "field bad"}>
        <label htmlFor="f-daily">Meta diária (horas)</label>
        <input
          className="input"
          id="f-daily"
          type="number"
          step="0.25"
          min="0.25"
          max="16"
          value={daily}
          onChange={(e) => {
            setDaily(e.target.value);
          }}
        />
        {errs.daily === undefined ? null : <div className="err" role="alert">{errs.daily}</div>}
      </div>
      <div className={errs.weekly === undefined ? "field" : "field bad"}>
        <label htmlFor="f-weekly">Meta semanal (horas)</label>
        <input
          className="input"
          id="f-weekly"
          type="number"
          step="0.5"
          min="0.5"
          max="112"
          value={weekly}
          onChange={(e) => {
            setWeekly(e.target.value);
          }}
        />
        <div className="hint">Dica: metas realistas ajudam a manter a constância.</div>
        {errs.weekly === undefined ? null : <div className="err" role="alert">{errs.weekly}</div>}
      </div>
      <div className="modal-f">
        <button className="btn" type="submit">
          Salvar metas
        </button>
      </div>
    </form>
  );
}

export function HomePage(): ReactElement {
  const { db, me, mutate, openModal, closeModal, toast } = useAprova();
  const [period, setPeriod] = useState<number>(() => lsGetJson<number>(PERIOD_KEY, 30));
  const [cmpMode, setCmpMode] = useState<"week" | "month">("week");
  const [tickNow, setTickNow] = useState(() => Date.now());

  useEffect(() => {
    if (me?.enemDate !== null && me?.enemDate !== undefined) {
      const id = setInterval(() => {
        setTickNow(Date.now());
      }, 15_000);
      return () => {
        clearInterval(id);
      };
    }
    return () => {
      // noop
    };
  }, [me?.enemDate]);

  if (me === undefined) {
    return <div />;
  }

  const uid = me.id;
  const now = new Date();
  const tot = totalStats(db, uid);
  const ws = weekStart(now);
  const wk = rangeStats(db, uid, ws, now);
  const pw = rangeStats(db, uid, addDays(ws, -7), addDays(now, -7));
  const ms = monthStart(now);
  const mo = rangeStats(db, uid, ms, now);
  const pms = new Date(ms.getFullYear(), ms.getMonth() - 1, 1);
  const prevMonthLastDay = new Date(ms.getFullYear(), ms.getMonth(), 0).getDate();
  const pmo = rangeStats(
    db,
    uid,
    pms,
    new Date(pms.getFullYear(), pms.getMonth(), Math.min(now.getDate(), prevMonthLastDay)),
  );
  const l30 = rangeStats(db, uid, addDays(now, -29), now);
  const p30 = rangeStats(db, uid, addDays(now, -59), addDays(now, -30));

  const st = computeStreak(db, uid);
  const key = dayKey(now);
  const g = goalAt(me, key);
  const dmap = dayMap(db, uid);
  const todayMin = (dmap.get(key)?.sec ?? 0) / 60;
  const weekMin = wk.sec / 60;
  const dailyPct = g.daily > 0 ? Math.min(100, Math.round((todayMin / g.daily) * 100)) : 0;
  const weeklyPct = g.weekly > 0 ? Math.min(100, Math.round((weekMin / g.weekly) * 100)) : 0;
  const userRecs = recordsOf(db, uid);
  const hasDemo = userRecs.some((r) => r.demo);
  const lastRecs = [...userRecs].toSorted((a, b) => b.createdAt - a.createdAt).slice(0, 3);
  const days7 = Array.from({ length: 7 }, (_, i) => addDays(startOfDay(now), i - 6));
  const dist = bySubjectStats(db, uid, addDays(now, -(period - 1)), now);
  const distTotal = SUBJECTS.reduce((sum, s) => sum + dist[s.id], 0);

  const series = daySeries(db, uid, addDays(now, -(period - 1)), now);
  const linePoints = series.map((p) => ({
    y: Number((p.sec / 3600).toFixed(2)),
    title: `${DOW[p.date.getDay()] ?? ""}, ${dm(p.date)}`,
    detail: p.sec > 0 ? fmtDur(p.sec) : "Sem estudo",
  }));
  const xlabels = [0, 1, 2, 3].map((k) => {
    const idx = Math.round((k * Math.max(0, series.length - 1)) / 3);
    const item = series[idx];
    return { i: idx, text: item === undefined ? "" : dm(item.date)};
  });

  const donutSlices = SUBJECTS.map((s) => ({
    label: s.short,
    value: dist[s.id],
    color: s.color,
    title: s.name,
    detail: `${fmtDur(dist[s.id])} (${distTotal > 0 ? String(Math.round((dist[s.id] / distTotal) * 100)) : "0"}%)`,
  }));

  const weeks = Array.from({ length: 8 }, (_, i) => addDays(ws, -7 * (7 - i)));

  const cmpBars =
    cmpMode === "week"
      ? weeks.map((w) => {
          const sec = rangeStats(db, uid, w, addDays(w, 6)).sec;
          const goalSec = goalAt(me, dayKey(w)).weekly * 60;
          return {
            label: dm(w),
            value: sec / 3600,
            goal: goalSec / 3600,
            title: `Semana de ${dm(w)}`,
            lines: [
              `${fmtDur(sec)} de ${fmtDur(goalSec)}`,
              sec >= goalSec || goalSec <= 0 ? "Meta cumprida" : `${String(Math.round((sec / goalSec) * 100))}% da meta`,
            ],
          };
        })
      : Array.from({ length: 6 }, (_, i) => {
          const m0 = new Date(now.getFullYear(), now.getMonth() - (5 - i), 1);
          const m1 = new Date(m0.getFullYear(), m0.getMonth() + 1, 0);
          const sec = rangeStats(db, uid, m0, m1).sec;
          const goalSec = (goalAt(me, dayKey(m0)).weekly * 60 * m1.getDate()) / 7;
          return {
            label: m0.toLocaleDateString("pt-BR", { month: "short" }).replaceAll(".", ""),
            value: sec / 3600,
            goal: goalSec / 3600,
            title: m0.toLocaleDateString("pt-BR", { month: "long" }),
            lines: [`${fmtDur(sec)} de ${fmtDur(goalSec)} (meta estimada)`],
          };
        });

  const activities: Array<{ at: number; ic: string; text: string; href: string }> = [];
  for (const r of [...userRecs].toSorted((a, b) => b.createdAt - a.createdAt).slice(0, 4)) {
    activities.push({
      at: r.createdAt,
      ic: "camera",
      text: r.visibility === "public" ? "Publicou uma sessão de estudos" : "Salvou uma sessão privada",
      href: postHref(r.id),
    });
  }
  for (const r of userRecs) {
    for (const c of r.comments.filter((x) => x.userId !== uid).slice(-2)) {
      const who = getUser(db, c.userId)?.name.split(" ")[0] ?? "Alguém";
      activities.push({
        at: c.at,
        ic: "comment",
        text: `${who} comentou em seu registro`,
        href: postHref(r.id),
      });
    }
    if (r.likes.length > 0) {
      activities.push({
        at: r.createdAt + 600_000,
        ic: "heart",
        text: `Seu registro recebeu ${String(r.likes.length)} ${plural(r.likes.length, "curtida", "curtidas")}`,
        href: postHref(r.id),
      });
    }
  }
  for (const q of db.questions) {
    for (const a of q.answers) {
      if (a.userId === uid) {
        activities.push({
          at: a.at,
          ic: "help",
          text: "Respondeu uma dúvida",
          href: questionHref(q.id),
        });
      }
    }
  }
  const topActivities = activities.toSorted((a, b) => b.at - a.at).slice(0, 5);

  const openGoalsModal = (): void => {
    openModal({
      title: "Editar metas",
      size: "narrow",
      content: (
        <GoalsForm
          uid={uid}
          initialDaily={me.goals.dailyMin / 60}
          initialWeekly={me.goals.weeklyMin / 60}
          mutate={mutate}
          closeModal={closeModal}
          toast={toast}
        />
      ),
    });
  };

  const openGoalHistory = (): void => {
    const rows = Array.from({ length: 14 }, (_, i) => {
      const d = addDays(startOfDay(now), -i);
      const k = dayKey(d);
      const sec = dmap.get(k)?.sec ?? 0;
      const goalSec = goalAt(me, k).daily * 60;
      return { label: `${DOW[d.getDay()] ?? ""}, ${dm(d)}`, sec, goalSec, ok: sec >= goalSec };
    });
    const wrows = Array.from({ length: 8 }, (_, i) => {
      const w = addDays(ws, -7 * i);
      const sec = rangeStats(db, uid, w, addDays(w, 6)).sec;
      const goalSec = goalAt(me, dayKey(w)).weekly * 60;
      return { label: `Semana de ${dm(w)}`, sec, goalSec, ok: sec >= goalSec, cur: i === 0 };
    });
    openModal({
      title: "Histórico de metas",
      content: (
        <div className="stack lg">
          <div>
            <h3>
              Metas diárias: {rows.filter((r) => r.ok).length} de {rows.length} nos últimos 14 dias
            </h3>
            {rows.map((r) => (
              <div
                key={r.label}
                className="row between"
                style={{ padding: "7px 0", borderBottom: "1px solid var(--line)" }}
              >
                <span>{r.label}</span>
                <span className="row small">
                  <span className="num muted">
                    {fmtDur(r.sec)} / {fmtDur(r.goalSec)}
                  </span>
                  <span className={r.ok ? "pill ok" : "pill bad"}>{r.ok ? "Cumprida" : "Não cumprida"}</span>
                </span>
              </div>
            ))}
          </div>
          <div>
            <h3>
              Metas semanais: {wrows.filter((r) => r.ok).length} de {wrows.length} nas últimas 8 semanas
            </h3>
            {wrows.map((r) => (
              <div
                key={r.label}
                className="row between"
                style={{ padding: "7px 0", borderBottom: "1px solid var(--line)" }}
              >
                <span>
                  {r.label} {r.cur ? <span className="tiny muted">(em andamento)</span> : null}
                </span>
                <span className="row small">
                  <span className="num muted">
                    {fmtDur(r.sec)} / {fmtDur(r.goalSec)}
                  </span>
                  <span className={r.ok ? "pill ok" : r.cur ? "pill" : "pill bad"}>
                    {r.ok ? "Cumprida" : r.cur ? "Em aberto" : "Não cumprida"}
                  </span>
                </span>
              </div>
            ))}
          </div>
        </div>
      ),
    });
  };

  const leftMs = me.enemDate === null ? null : new Date(me.enemDate).getTime() - tickNow;
  const leftMin = leftMs !== null && leftMs > 0 ? Math.floor(leftMs / 60_000) : 0;

  return (
    <div>
      {hasDemo ? (
        <div className="note" style={{ marginBottom: 16 }}>
          Você está vendo <b>dados fictícios de demonstração</b> no painel.{" "}
          <a className="link" href="#configuracoes">
            Remover em Configurações
          </a>
        </div>
      ) : null}

      <div className="hero-grid">
        <div className="hello">
          <UserAvatar user={me} size="xl" />
          <div style={{ minWidth: 0 }}>
            <h1>Olá, {me.name.split(" ")[0]}!</h1>
            <p className="muted">
              {st.studiedToday
                ? "Hoje você já estudou. Continue assim."
                : `Bora continuar sua jornada rumo ao ${me.enemName || "ENEM"}?`}
            </p>
          </div>
        </div>

        <section className="card countdown" aria-label="Contagem regressiva">
          <div className="row between">
            <div className="row">
              <span style={{ color: "var(--primary)" }}>
                <Icon name="calendar" />
              </span>
              <div>
                <h2>{me.enemName || "ENEM"}</h2>
                <div className="small muted">
                  {leftMs !== null && leftMs > 0 ? "Faltam apenas:" : "Contagem regressiva"}
                </div>
              </div>
            </div>
            {me.enemDate === null ? null : (
              <button
                type="button"
                className="link small"
                onClick={() => {
                  openExamDateModal(me, openModal, closeModal, mutate, toast);
                }}
              >
                Editar
              </button>
            )}
          </div>
          {me.enemDate === null ? (
            <>
              <div className="small muted" style={{ maxWidth: "36ch" }}>
                Você ainda não definiu a data. Informe a data oficial do Inep quando ela for divulgada.
              </div>
              <div>
                <button
                  type="button"
                  className="btn sm"
                  onClick={() => {
                    openExamDateModal(me, openModal, closeModal, mutate, toast);
                  }}
                >
                  <Icon name="calendar" /> Definir data da prova
                </button>
              </div>
            </>
          ) : leftMs !== null && leftMs <= 0 ? (
            <>
              <div className="small muted">A data configurada já passou. Defina a próxima edição.</div>
              <div>
                <button
                  type="button"
                  className="btn sm"
                  onClick={() => {
                    openExamDateModal(me, openModal, closeModal, mutate, toast);
                  }}
                >
                  Atualizar data
                </button>
              </div>
            </>
          ) : (
            <div className="cd-nums">
              <div>
                <b>{Math.floor(leftMin / 1440)}</b>
                <span className="muted">dias</span>
              </div>
              <div>
                <b>{Math.floor((leftMin % 1440) / 60)}</b>
                <span className="muted">horas</span>
              </div>
              <div>
                <b>{leftMin % 60}</b>
                <span className="muted">minutos</span>
              </div>
            </div>
          )}
        </section>
      </div>

      <div className="stats">
        <div className="card stat">
          <div className="ico"><Icon name="clock" /></div>
          <div>
            <b className="num">{hs(tot.sec)}</b>
            <span className="small muted">Total estudado</span>{" "}
            <TrendBadge
              cur={l30.sec}
              prev={p30.sec}
              suffix="30d"
              title="Tendência dos últimos 30 dias em relação aos 30 dias anteriores"
            />
          </div>
        </div>
        <div className="card stat">
          <div className="ico"><Icon name="bar" /></div>
          <div>
            <b className="num">{hs(wk.sec)}</b>
            <span className="small muted">Esta semana</span> <TrendBadge cur={wk.sec} prev={pw.sec} />
          </div>
        </div>
        <div className="card stat">
          <div className="ico"><Icon name="calendar" /></div>
          <div>
            <b className="num">{hs(mo.sec)}</b>
            <span className="small muted">Este mês</span> <TrendBadge cur={mo.sec} prev={pmo.sec} />
          </div>
        </div>
        <div className="card stat">
          <div className="ico"><Icon name="check" /></div>
          <div>
            <b className="num">{fmtNum(tot.n)}</b>
            <span className="small muted">Sessões</span>
          </div>
        </div>
        <div className="card stat">
          <div className="ico"><Icon name="target" /></div>
          <div>
            <b className="num">{fmtNum(tot.q)}</b>
            <span className="small muted">Questões</span>
          </div>
        </div>
      </div>

      <div className="dash">
        <section className="card c-prog">
          <div className="card-h">
            <h2><Icon name="trend" /> Seu progresso</h2>
            <select
              className="input"
              style={{ width: "auto", padding: "6px 12px", borderRadius: 999 }}
              aria-label="Período"
              value={period}
              onChange={(e) => {
                const v = Number(e.target.value);
                setPeriod(v);
                lsSetJson(PERIOD_KEY, v);
              }}
            >
              <option value={7}>Últimos 7 dias</option>
              <option value={30}>Últimos 30 dias</option>
              <option value={90}>Últimos 90 dias</option>
            </select>
          </div>
          <LineChart
            points={linePoints}
            xlabels={xlabels}
            goal={g.daily / 60}
            label={`Horas estudadas por dia nos últimos ${String(period)} dias`}
          />
        </section>

        <section className="card c-dist">
          <div className="card-h">
            <h2>Distribuição por matéria</h2>
          </div>
          <div className="row wrap" style={{ justifyContent: "center", gap: 18 }}>
            <DonutChart
              slices={donutSlices}
              centerBig={hs(distTotal)}
              centerSmall="no período"
              label="Distribuição do tempo por matéria"
            />
            <div className="legend grow" style={{ minWidth: 150 }}>
              {SUBJECTS.map((s) => (
                <div className="lg" key={s.id}>
                  <i className="sdot" style={{ background: s.color }} />
                  <span>{s.short}</span>
                  <b>{distTotal > 0 ? Math.round((dist[s.id] / distTotal) * 100) : 0}%</b>
                </div>
              ))}
            </div>
          </div>
        </section>

        <div className="c-goals stack">
          <section className="card">
            <div className="card-h">
              <h2><Icon name="target" /> Metas</h2>
              <button type="button" className="link small" onClick={openGoalsModal}>
                Editar
              </button>
            </div>
            <div className="stack" style={{ gap: 18 }}>
              <div>
                <div className="row between">
                  <b>Meta diária</b>
                  <b className="num">{fmtDur(g.daily * 60)}</b>
                </div>
                <div
                  className={dailyPct >= 100 ? "progress ok" : "progress"}
                  style={{ margin: "8px 0" }}
                  role="progressbar"
                  aria-valuenow={dailyPct}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-label="Progresso da meta diária"
                >
                  <i style={{ width: `${String(dailyPct)}%` }} />
                </div>
                <span className="small muted">
                  {fmtDur(todayMin * 60)} hoje · {dailyPct}%
                </span>
              </div>
              <div>
                <div className="row between">
                  <b>Meta semanal</b>
                  <b className="num">{fmtDur(g.weekly * 60)}</b>
                </div>
                <div
                  className={weeklyPct >= 100 ? "progress ok" : "progress"}
                  style={{ margin: "8px 0" }}
                  role="progressbar"
                  aria-valuenow={weeklyPct}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-label="Progresso da meta semanal"
                >
                  <i style={{ width: `${String(weeklyPct)}%` }} />
                </div>
                <span className="small muted">
                  {fmtDur(weekMin * 60)} nesta semana · {weeklyPct}%
                </span>
              </div>
              <button type="button" className="link small" onClick={openGoalHistory}>
                <Icon name="check" /> Ver histórico de metas cumpridas
              </button>
            </div>
          </section>
          <a className="cta" href="#estudar">
            <span className="play"><Icon name="play" fill /></span>
            <div>
              <b>Começar a estudar</b>
              <span>Foque no seu objetivo!</span>
            </div>
          </a>
        </div>

        <section className="card c-cmp">
          <div className="card-h">
            <h2><Icon name="bar" /> Metas x Rresultados</h2>
            <div className="tabs" role="tablist">
              <button
                type="button"
                role="tab"
                aria-selected={cmpMode === "week"}
                onClick={() => {
                  setCmpMode("week");
                }}
              >
                Semanal
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={cmpMode === "month"}
                onClick={() => {
                  setCmpMode("month");
                }}
              >
                Mensal
              </button>
            </div>
          </div>
          <BarsChart
            bars={cmpBars}
            label={
              cmpMode === "week"
                ? "Horas por semana comparadas à meta semanal"
                : "Horas por mês comparadas à meta mensal estimada"
            }
          />
          <div className="row small muted" style={{ gap: 18, marginTop: 6 }}>
            <span className="row" style={{ gap: 6 }}>
              <i className="sdot" style={{ background: "var(--primary)" }} />
              Resultado
            </span>
            <span className="row" style={{ gap: 6 }}>
              <i className="sdot" style={{ background: "var(--ok)" }} />
              Meta cumprida
            </span>
            <span className="row" style={{ gap: 6 }}>
              <i style={{ width: 16, height: 3, background: "var(--ink)", borderRadius: 2 }} />
              Meta
            </span>
          </div>
        </section>

        <section className="card c-subj">
          <div className="card-h">
            <h2><Icon name="layers" /> Evolução por matéria</h2>
            <span className="small muted">horas por semana, 8 semanas</span>
          </div>
          <div className="minis">
            {SUBJECTS.map((s) => {
              const vals = weeks.map((w) => bySubjectStats(db, uid, w, addDays(w, 6))[s.id] / 3600);
              const cur = vals.slice(4).reduce((a, b) => a + b * 3600, 0);
              const prev = vals.slice(0, 4).reduce((a, b) => a + b * 3600, 0);
              return (
                <div className="mini" key={s.id}>
                  <div className="row between">
                    <span className="row small" style={{ gap: 6 }}>
                      <i className="sdot" style={{ background: s.color }} />
                      <b>{s.short}</b>
                    </span>
                    <TrendBadge cur={cur} prev={prev} />
                  </div>
                  <SparkChart
                    values={vals}
                    color={s.color}
                    label={`Evolução semanal em ${s.name}`}
                    tips={vals.map((x, i) => ({
                      title: `${s.short} · semana de ${dm(weeks[i] ?? now)}`,
                      detail: `${fmtHours(x * 3600, 1)}h`,
                    }))}
                  />
                  <span className="tiny muted">{hs(cur)} nas últimas 4 semanas</span>
                </div>
              );
            })}
          </div>
        </section>

        <section className="card c-last">
          <div className="card-h">
            <h2><Icon name="clock" /> Suas últimas sessões</h2>
            <a className="link small" href="#perfil">
              Ver todas <Icon name="arrow" />
            </a>
          </div>
          {lastRecs.length > 0 ? (
            lastRecs.map((r) => {
              const dl = diffLabel(r.difficulty);
              const subj = getSubject(r.subject);
              return (
                <a className="sess" href={postHref(r.id)} key={r.id}>
                  <img src={photoSrc(r.photo, r.subject)} alt={`Foto do registro de ${subj.short}`} loading="lazy" />
                  <div className="grow">
                    <b>
                      {subj.short} • {r.topic === "" ? "Geral" : r.topic}
                    </b>
                    <div className="meta">
                      <span><Icon name="clock" />{fmtDur(r.seconds)}</span>
                      {r.questions > 0 ? <span><Icon name="check" />{r.questions} questões</span> : null}
                      <span className={`pill ${dl.cls}`}>{dl.label}</span>
                      {r.visibility === "public" ? null : <span><Icon name="lock" />Privado</span>}
                    </div>
                    {r.summary === "" ? null : (
                      <div className="small muted" style={{ marginTop: 4 }}>
                        “{r.summary.slice(0, 90)}{r.summary.length > 90 ? "…" : ""}”
                      </div>
                    )}
                    <div className="tiny faint">
                      {fmtAgo(r.createdAt)} <DemoTag demo={r.demo} />
                    </div>
                  </div>
                </a>
              );
            })
          ) : (
            <div className="empty">
              <Icon name="timer" />
              <b style={{ color: "var(--ink)" }}>Nenhuma sessão ainda</b>
              <span>Faça sua primeira sessão para ver o histórico aqui.</span>
              <a className="btn sm" href="#estudar">
                Começar a estudar
              </a>
            </div>
          )}
        </section>

        <section className="card c-streak">
          <div className="card-h">
            <h2>
              <span style={{ color: "var(--accent-a)" }}><Icon name="flame" /></span> Sequência
            </h2>
          </div>
          <div className="row between">
            <div>
              <b style={{ fontSize: "2.2rem", letterSpacing: "-.03em" }} className="num">
                {st.current} {plural(st.current, "dia", "dias")}
              </b>
              <p className="small muted">
                {st.current >= 3
                  ? "Você está em uma ótima sequência!"
                  : st.studiedToday
                    ? "Bom começo!"
                    : "Estude hoje para começar."}
              </p>
              <p className="tiny muted">
                Recorde: {st.best} {plural(st.best, "dia", "dias")}
              </p>
            </div>
            <span className="flame"><Icon name="flame" fill /></span>
          </div>
          <div className="row" style={{ gap: 6, marginTop: 10 }}>
            {days7.map((d) => (
              <div key={dayKey(d)} style={{ textAlign: "center", flex: 1 }} title={dm(d)}>
                <div
                  style={{
                    height: 8,
                    borderRadius: 4,
                    background: dmap.has(dayKey(d)) ? "var(--primary)" : "var(--line)",
                  }}
                />
                <span className="tiny muted">{(DOW[d.getDay()] ?? " ")[0]}</span>
              </div>
            ))}
          </div>
        </section>

        <section className="card c-act">
          <div className="card-h">
            <h2>Atividade recente</h2>
          </div>
          {topActivities.length > 0 ? (
            topActivities.map((e, i) => (
              <a className="act" href={e.href} key={`${e.href}-${String(i)}`}>
                <span className="ico"><Icon name={e.ic} /></span>
                <span className="grow">{e.text}</span>
                <span className="tiny muted">{fmtAgo(e.at)}</span>
              </a>
            ))
          ) : (
            <div className="small muted">Suas atividades aparecem aqui.</div>
          )}
        </section>
      </div>
    </div>
  );
}
import { useEffect, useState } from "react";
import type { ReactElement } from "react";

import { SOUNDS, audioEngine } from "../audio";
import { PhotoPicker, SubjectChip } from "../components/UiPrimitives";
import {
  POMODORO_ALERTS_KEY,
  SUBJECTS,
  dayKey,
  dayMap,
  fmtClock,
  fmtDur,
  getSubject,
  goalAt,
  isDifficulty,
  isSubjectId,
  lsDel,
  lsGetJson,
  lsSetJson,
  maxAllowedMinutesForMeasured,
  onRecordSaved,
  splitRecordByMidnight,
  uid,
} from "../core";
import { Icon } from "../icons";
import { useAprova } from "../store";
import type {
  Difficulty,
  PendingSession,
  StudyConfig,
  StudyMode,
  StudyRecord,
  SubjectId,
  TimerState,
  Visibility,
} from "../types";

const RING_C = 2 * Math.PI * 150;
const STUDY_CFG_KEY = "aprova.studycfg";

export function timerKey(userId: string): string {
  return `aprova.timer.${userId}`;
}

export function pendingKey(userId: string): string {
  return `aprova.pending.${userId}`;
}

function phaseDuration(t: TimerState): number {
  if (t.mode === "free") {
    return Infinity;
  }
  if (t.phase === "focus") {
    return t.focusMin * 60_000;
  }
  if (t.cycles > 0 && t.cycle % t.cycles === 0) {
    return t.longMin * 60_000;
  }
  return t.breakMin * 60_000;
}

export interface TimerSnapshot {
  t: TimerState;
  cur: number;
  dur: number;
  studied: number;
  shown: number;
  paused: boolean;
  phase: "focus" | "break";
}

export function getTimerSnapshot(userId: string): TimerSnapshot | null {
  const t = lsGetJson<TimerState | null>(timerKey(userId), null);
  if (t === null) {
    return null;
  }
  const cur = t.phaseMs + (t.resumedAt === null ? 0 : Date.now() - t.resumedAt);
  const dur = phaseDuration(t);
  const studied = t.studiedMs + (t.phase === "focus" ? cur : 0);
  return {
    t,
    cur,
    dur,
    studied,
    shown: t.mode === "free" ? studied : Math.max(0, dur - cur),
    paused: t.resumedAt === null,
    phase: t.phase,
  };
}

export function tickTimer(userId: string, onAnnounce: (msg: string) => void): void {
  const t = lsGetJson<TimerState | null>(timerKey(userId), null);
  if (t === null) {
    return;
  }
  const now = Date.now();
  let changed = false;
  if (t.resumedAt !== null && t.mode !== "free") {
    let cur = t.phaseMs + (now - t.resumedAt);
    let dur = phaseDuration(t);
    let guard = 0;
    let lastMsg = "";
    let steps = 0;
    while (cur >= dur && guard < 50) {
      guard += 1;
      steps += 1;
      if (t.phase === "focus") {
        t.studiedMs += dur;
        t.phase = "break";
        lastMsg = `Foco concluído! Descanse ${String(Math.round(phaseDuration(t) / 60_000))} min.`;
      } else {
        t.cycle += 1;
        t.phase = "focus";
        lastMsg = "Descanso acabou. Hora de voltar ao foco.";
      }
      cur -= dur;
      t.phaseMs = cur;
      t.resumedAt = now;
      dur = phaseDuration(t);
      changed = true;
    }
    if (lastMsg !== "") {
      onAnnounce(
        steps > 1
          ? `O Pomodoro avançou ${String(steps)} etapas enquanto a aba estava em segundo plano.`
          : lastMsg,
      );
    }
  }
  if (t.resumedAt !== null && now - t.lastBeat > 3000) {
    t.lastBeat = now;
    changed = true;
  }
  if (changed) {
    lsSetJson(timerKey(userId), t);
  }
}

export function recoverTimer(userId: string): void {
  const t = lsGetJson<TimerState | null>(timerKey(userId), null);
  if (t === null || t.resumedAt === null) {
    return;
  }
  if (Date.now() - t.lastBeat > 30_000) {
    t.phaseMs += Math.max(0, t.lastBeat - t.resumedAt);
    t.resumedAt = null;
    t.recovered = true;
    lsSetJson(timerKey(userId), t);
  }
}

function AudioMixer(): ReactElement {
  const [, setTick] = useState(0);
  useEffect(
    () =>
      audioEngine.subscribe(() => {
        setTick((n) => n + 1);
      }),
    [],
  );

  if (!audioEngine.supported()) {
    return (
      <div className="note">
        Este navegador não suporta áudio Web Audio. O cronômetro continua funcionando normalmente.
      </div>
    );
  }

  const anyOn = audioEngine.anyOn();
  const paused = audioEngine.isPaused();

  return (
    <div className="mixer">
      <div className="row wrap">
        <button
          type="button"
          className="btn soft sm"
          onClick={() => {
            if (!anyOn) {
              audioEngine.preset(["rain", "lofi"]);
            } else if (paused) {
              audioEngine.resume();
            } else {
              audioEngine.pause();
            }
          }}
        >
          <Icon name={paused || !anyOn ? "play" : "pause"} fill />
          <span>{paused ? "Continuar" : anyOn ? "Pausar" : "Tocar"}</span>
        </button>
        <button
          type="button"
          className="btn ghost sm"
          onClick={() => {
            audioEngine.preset(["rain", "lofi"]);
          }}
        >
          Chuva + Lo-fi
        </button>
        <button
          type="button"
          className="btn ghost sm"
          onClick={() => {
            audioEngine.preset(["forest", "instr"]);
          }}
        >
          Floresta + Instrumental
        </button>
        <button
          type="button"
          className="btn ghost sm"
          onClick={() => {
            audioEngine.preset(["white"]);
          }}
        >
          Só ruído branco
        </button>
        <button
          type="button"
          className="btn ghost sm"
          onClick={() => {
            audioEngine.stopAll();
          }}
        >
          Silêncio
        </button>
      </div>
      <label className="row small" style={{ gap: 12 }}>
        <span style={{ width: 90 }} className="lbl">
          <Icon name="volume" /> Geral
        </span>
        <input
          type="range"
          min="0"
          max="1"
          step="0.01"
          value={audioEngine.getMaster()}
          aria-label="Volume geral"
          onChange={(e) => {
            audioEngine.setMaster(Number(e.target.value));
          }}
        />
      </label>
      {SOUNDS.map((s) => {
        const on = audioEngine.isOn(s.id);
        return (
          <div key={s.id} className={on ? "snd on" : "snd"}>
            <button
              type="button"
              className="tg"
              aria-pressed={on}
              aria-label={s.name}
              onClick={() => {
                audioEngine.toggle(s.id);
              }}
            >
              <Icon name={s.icon} />
            </button>
            <div>
              <b className="small">{s.name}</b>
              <input
                type="range"
                min="0"
                max="1"
                step="0.01"
                value={audioEngine.getVol(s.id)}
                aria-label={`Volume: ${s.name}`}
                onChange={(e) => {
                  audioEngine.setVol(s.id, Number(e.target.value));
                }}
              />
            </div>
            <span className="tiny muted">{on ? "tocando" : "desligado"}</span>
          </div>
        );
      })}
      <p className="tiny muted">
        Sons gerados no próprio navegador (sem arquivos externos). Combine quantos quiser. O áudio começa desligado.
      </p>
    </div>
  );
}

export function RecordFormFields({
  initial,
  submitLabel,
  onSubmit,
  leftAction,
  maxMinutes = 960,
  minutesHint,
}: {
  initial: {
    photo: string;
    subject: SubjectId;
    topic: string;
    minutes: number;
    questions: number;
    difficulty: Difficulty;
    summary: string;
    notes: string;
    visibility: Visibility;
  };
  submitLabel: string;
  onSubmit: (data: {
    photo: string;
    subject: SubjectId;
    topic: string;
    minutes: number;
    questions: number;
    difficulty: Difficulty;
    summary: string;
    notes: string;
    visibility: Visibility;
  }) => void;
  leftAction?: ReactElement;
  maxMinutes?: number;
  minutesHint?: string;
}): ReactElement {
  const { isCloudUser } = useAprova();
  const [photo, setPhoto] = useState(initial.photo);
  const [subject, setSubject] = useState<SubjectId>(initial.subject);
  const [topic, setTopic] = useState(initial.topic);
  const [minutes, setMinutes] = useState(String(initial.minutes));
  const [questions, setQuestions] = useState(String(initial.questions));
  const [difficulty, setDifficulty] = useState<Difficulty>(initial.difficulty);
  const [summary, setSummary] = useState(initial.summary);
  const [notes, setNotes] = useState(initial.notes);
  const [visibility, setVisibility] = useState<Visibility>(isCloudUser ? "private" : initial.visibility);
  const [errs, setErrs] = useState<Partial<Record<string, string>>>({});

  const handleSubmit = (e: React.SyntheticEvent<HTMLFormElement>): void => {
    e.preventDefault();
    const mins = Math.trunc(Number(minutes));
    const qs = Math.trunc(Number(questions || "0"));
    const nextErrs: Partial<Record<string, string>> = {};
    if (!(mins >= 1 && mins <= maxMinutes)) {
      nextErrs["minutes"] = `Informe entre 1 e ${String(maxMinutes)} minutos.`;
    }
    if (!(qs >= 0 && qs <= 999)) {
      nextErrs["questions"] = "Informe entre 0 e 999 questões.";
    }
    if (visibility === "public" && photo === "") {
      nextErrs["photo"] =
        "A foto é obrigatória para publicar. Tire uma foto, escolha da galeria ou salve como privado.";
    }
    setErrs(nextErrs);
    if (Object.keys(nextErrs).length > 0) {
      return;
    }
    onSubmit({
      photo,
      subject,
      topic: topic.trim(),
      minutes: mins,
      questions: qs,
      difficulty,
      summary: summary.trim(),
      notes: notes.trim(),
      visibility,
    });
  };

  return (
    <form className="stack lg" noValidate onSubmit={handleSubmit}>
      <div className="field">
        <div className="lbl">
          Foto do registro <span className="muted">(obrigatória para publicar)</span>
        </div>
        <PhotoPicker value={photo} subject={subject} onChange={setPhoto} error={errs["photo"]} />
      </div>
      <div className="form-grid">
        <div className="field">
          <label htmlFor="f-rec-subj">Matéria</label>
          <select
            className="input"
            id="f-rec-subj"
            value={subject}
            onChange={(e) => {
              if (isSubjectId(e.target.value)) {
                setSubject(e.target.value);
              }
            }}
          >
            {SUBJECTS.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor="f-rec-topic">Assunto específico</label>
          <input
            className="input"
            id="f-rec-topic"
            list="topics-reg"
            maxLength={60}
            autoComplete="off"
            value={topic}
            onChange={(e) => {
              setTopic(e.target.value);
            }}
          />
          <datalist id="topics-reg">
            {getSubject(subject).topics.map((t) => (
              <option key={t} value={t} />
            ))}
          </datalist>
        </div>
        <div className={errs["minutes"] === undefined ? "field" : "field bad"}>
          <label htmlFor="f-rec-min">Tempo estudado (minutos)</label>
          <input
            className="input"
            id="f-rec-min"
            type="number"
            min={1}
            max={maxMinutes}
            inputMode="numeric"
            value={minutes}
            onChange={(e) => {
              setMinutes(e.target.value);
            }}
          />
          {minutesHint === undefined ? null : <div className="hint">{minutesHint}</div>}
          {errs["minutes"] === undefined ? null : <div className="err" role="alert">{errs["minutes"]}</div>}
        </div>
        <div className={errs["questions"] === undefined ? "field" : "field bad"}>
          <label htmlFor="f-rec-q">Questões resolvidas</label>
          <input
            className="input"
            id="f-rec-q"
            type="number"
            min={0}
            max={999}
            inputMode="numeric"
            value={questions}
            onChange={(e) => {
              setQuestions(e.target.value);
            }}
          />
          {errs["questions"] === undefined ? null : <div className="err" role="alert">{errs["questions"]}</div>}
        </div>
      </div>
      <div className="field">
        <div className="lbl">Dificuldade percebida</div>
        <div className="seg" role="radiogroup" aria-label="Dificuldade percebida">
          {([["facil", "Fácil"], ["media", "Média"], ["dificil", "Difícil"]] as const).map(([val, lbl]) => (
            <label key={val} className={difficulty === val ? "chip on" : "chip"} style={{ cursor: "pointer" }}>
              <input
                className="sr"
                type="radio"
                name="difficulty"
                value={val}
                checked={difficulty === val}
                onChange={(e) => {
                  if (isDifficulty(e.target.value)) {
                    setDifficulty(e.target.value);
                  }
                }}
              />
              {lbl}
            </label>
          ))}
        </div>
      </div>
      <div className="field">
        <label htmlFor="f-rec-summary">
          Resumo <span className="muted">(opcional, aparece na publicação)</span>
        </label>
        <textarea
          className="input"
          id="f-rec-summary"
          maxLength={600}
          placeholder="O que você aprendeu ou treinou?"
          value={summary}
          onChange={(e) => {
            setSummary(e.target.value);
          }}
        />
      </div>
      <div className="field">
        <label htmlFor="f-rec-notes">
          Observações <span className="muted">(opcional, só você vê)</span>
        </label>
        <textarea
          className="input"
          id="f-rec-notes"
          maxLength={600}
          placeholder="Dúvidas, o que revisar depois…"
          value={notes}
          onChange={(e) => {
            setNotes(e.target.value);
          }}
        />
      </div>
      <div className="field">
        <div className="lbl">Visibilidade</div>
        <div className="seg" role="radiogroup" aria-label="Visibilidade">
          {isCloudUser ? null : <label className={visibility === "public" ? "chip on" : "chip"} style={{ cursor: "pointer" }}>
            <input
              className="sr"
              type="radio"
              name="visibility"
              value="public"
              checked={visibility === "public"}
              onChange={() => {
                setVisibility("public");
              }}
            />
            <Icon name="globe" /> Publicar no meu perfil
          </label>}
          <label className={visibility === "private" ? "chip on" : "chip"} style={{ cursor: "pointer" }}>
            <input
              className="sr"
              type="radio"
              name="visibility"
              value="private"
              checked={visibility === "private"}
              onChange={() => {
                setVisibility("private");
              }}
            />
            <Icon name="lock" /> Salvar como privado
          </label>
        </div>
        <div className="hint">
          Registros públicos aparecem no feed de quem segue você, respeitando a privacidade do seu perfil.
        </div>
      </div>
      <div className="row wrap between">
        {leftAction ?? <span />}
        <button className="btn lg" type="submit">
          <Icon name="check" /> {submitLabel}
        </button>
      </div>
    </form>
  );
}

export function openRecordEditorModal(
  rec: StudyRecord,
  openModal: ReturnType<typeof useAprova>["openModal"],
  closeModal: ReturnType<typeof useAprova>["closeModal"],
  mutate: ReturnType<typeof useAprova>["mutate"],
  toast: ReturnType<typeof useAprova>["toast"],
): void {
  const maxMinutes =
    rec.measuredSeconds === undefined
      ? rec.manual === true
        ? 960
        : maxAllowedMinutesForMeasured(rec.seconds)
      : maxAllowedMinutesForMeasured(rec.measuredSeconds);
  openModal({
    title: "Editar registro",
    size: "wide",
    content: (
      <RecordFormFields
        maxMinutes={maxMinutes}
        minutesHint={
          rec.manual === true
            ? "Registro manual (até 960 min)."
            : `Limitado ao tempo medido + pequena margem (máx. ${String(maxMinutes)} min).`
        }
        initial={{
          photo: rec.photo,
          subject: rec.subject,
          topic: rec.topic,
          minutes: Math.max(1, Math.round(rec.seconds / 60)),
          questions: rec.questions,
          difficulty: rec.difficulty,
          summary: rec.summary,
          notes: rec.notes,
          visibility: rec.visibility,
        }}
        submitLabel="Salvar alterações"
        leftAction={
          <button type="button" className="btn ghost" onClick={closeModal}>
            Cancelar
          </button>
        }
        onSubmit={(data) => {
          const ok = mutate((draft) => {
            const target = draft.records.find((r) => r.id === rec.id);
            if (target !== undefined) {
              target.subject = data.subject;
              target.topic = data.topic;
              target.seconds = data.minutes * 60;
              target.questions = data.questions;
              target.difficulty = data.difficulty;
              target.summary = data.summary;
              target.notes = data.notes;
              target.photo = data.photo;
              target.visibility = data.visibility;
              target.editedAt = Date.now();
            }
          });
          if (ok) {
            closeModal();
            toast("Registro atualizado.", "ok");
          }
        }}
      />
    ),
  });
}

export function StudyPage(): ReactElement {
  const { db, me, mutate, navigate, toast, confirm, openModal, closeModal } = useAprova();
  const [cfg, setCfg] = useState<StudyConfig>(() => ({
    mode: "pomodoro",
    subject: "",
    topic: "",
    focusMin: 25,
    breakMin: 5,
    longMin: 15,
    cycles: 4,
    ...lsGetJson<Partial<StudyConfig>>(STUDY_CFG_KEY, {}),
  }));
  const [subjErr, setSubjErr] = useState("");
  const [, setClockTick] = useState(0);
  const [alertsOn, setAlertsOn] = useState<boolean>(() => lsGetJson<boolean>(POMODORO_ALERTS_KEY, true));
  const [notifPerm, setNotifPerm] = useState<NotificationPermission | "unsupported">(() =>
    typeof window !== "undefined" && "Notification" in window ? Notification.permission : "unsupported",
  );

  const togglePomodoroAlerts = async (): Promise<void> => {
    const next = !alertsOn;
    if (next && "Notification" in window && Notification.permission === "default") {
      try {
        const perm = await Notification.requestPermission();
        setNotifPerm(perm);
      } catch {
        // ignore permission errors
      }
    }
    setAlertsOn(next);
    lsSetJson(POMODORO_ALERTS_KEY, next);
    toast(
      next
        ? "Alertas do Pomodoro ativados (título da aba e notificação do navegador)."
        : "Alertas do Pomodoro desativados.",
      "ok",
    );
  };

  useEffect(() => {
    if (me === undefined) {
      return () => {
        // noop
      };
    }
    recoverTimer(me.id);
    const id = setInterval(() => {
      setClockTick((n) => n + 1);
    }, 250);
    const onBeforeUnload = (): void => {
      const cur = lsGetJson<TimerState | null>(timerKey(me.id), null);
      if (cur !== null && cur.resumedAt !== null) {
        cur.lastBeat = Date.now();
        lsSetJson(timerKey(me.id), cur);
      }
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => {
      clearInterval(id);
      window.removeEventListener("beforeunload", onBeforeUnload);
      document.body.classList.remove("focus-mode");
    };
  }, [me]);

  if (me === undefined) {
    return <div />;
  }

  const pending = lsGetJson<PendingSession | null>(pendingKey(me.id), null);
  if (pending !== null) {
    const maxMinutes = maxAllowedMinutesForMeasured(pending.seconds);
    const measuredMin = Math.max(1, Math.round(pending.seconds / 60));
    return (
      <div>
        <div className="page-head">
          <div>
            <h1>Registrar sessão</h1>
            <p>Você estudou {fmtDur(pending.seconds)}. Conte como foi para guardar no seu diário.</p>
          </div>
        </div>
        <section className="card" style={{ maxWidth: 760 }}>
          <RecordFormFields
            maxMinutes={maxMinutes}
            minutesHint={`Tempo medido: ${String(measuredMin)} min (ajustável até ${String(maxMinutes)} min).`}
            initial={{
              photo: "",
              subject: pending.subject,
              topic: pending.topic,
              minutes: measuredMin,
              questions: 0,
              difficulty: "media",
              summary: "",
              notes: "",
              visibility: me.privacy.defaultVisibility,
            }}
            submitLabel="Salvar sessão"
            leftAction={
              <button
                type="button"
                className="btn danger"
                onClick={() => {
                  void (async () => {
                    const yes = await confirm({
                      title: "Descartar sessão?",
                      text: "O tempo desta sessão não será registrado e não entrará nas estatísticas.",
                      ok: "Descartar",
                      danger: true,
                    });
                    if (yes) {
                      lsDel(pendingKey(me.id));
                      setClockTick((n) => n + 1);
                    }
                  })();
                }}
              >
                Descartar sessão
              </button>
            }
            onSubmit={(data) => {
              const baseRec: StudyRecord = {
                id: uid("r"),
                userId: me.id,
                subject: data.subject,
                topic: data.topic,
                seconds: data.minutes * 60,
                measuredSeconds: pending.seconds,
                questions: data.questions,
                difficulty: data.difficulty,
                summary: data.summary,
                notes: data.notes,
                photo: data.photo,
                visibility: data.visibility,
                createdAt: pending.endedAt,
                likes: [],
                comments: [],
                shares: 0,
                demo: false,
              };
              const parts = splitRecordByMidnight(baseRec, pending.startedAt, pending.endedAt);
              let gained = 0;
              const ok = mutate((draft) => {
                for (const part of parts) {
                  draft.records.push(part);
                  gained += onRecordSaved(draft, part);
                }
              });
              if (ok) {
                lsDel(pendingKey(me.id));
                toast(
                  `Sessão salva${baseRec.visibility === "public" ? " e publicada" : " como privada"}${parts.length > 1 ? ` (dividida em ${String(parts.length)} dias)` : ""}! +${String(gained)} XP`,
                  "ok",
                );
                navigate("#inicio");
              }
            }}
          />
        </section>
      </div>
    );
  }

  const snap = getTimerSnapshot(me.id);
  if (snap !== null) {
    const { t } = snap;
    const brk = t.phase === "break";
    const progress =
      t.mode === "free"
        ? (snap.studied % 3_600_000) / 3_600_000
        : snap.dur > 0 && Number.isFinite(snap.dur)
          ? Math.min(1, snap.cur / snap.dur)
          : 0;
    const offset = (RING_C * (1 - Math.min(1, progress))).toFixed(1);

    const updateTimer = (fn: (cur: TimerState) => TimerState | null): void => {
      const cur = lsGetJson<TimerState | null>(timerKey(me.id), null);
      if (cur === null) {
        return;
      }
      const next = fn(cur);
      if (next === null) {
        lsDel(timerKey(me.id));
      } else {
        lsSetJson(timerKey(me.id), next);
      }
      setClockTick((n) => n + 1);
    };

    return (
      <div className="study-grid">
        <section className="card focus" aria-label="Sessão em andamento">
          {t.recovered === true ? (
            <div className="note" style={{ maxWidth: 480 }}>
              Sessão recuperada. Ela foi pausada no último instante registrado antes de a página fechar. Continue quando quiser.
            </div>
          ) : null}
          <div className="row wrap" style={{ justifyContent: "center" }}>
            <span className={brk ? "pill ok" : "pill"} style={{ fontSize: ".85rem", padding: "4px 14px" }}>
              {t.mode === "free"
                ? "Cronômetro livre"
                : brk
                  ? t.cycles > 0 && t.cycle % t.cycles === 0
                    ? "Descanso longo"
                    : "Descanso"
                  : `Foco · ciclo ${String(t.cycle)}`}
            </span>
            <SubjectChip subjectId={t.subject} />
            {t.topic === "" ? null : <span className="chip">{t.topic}</span>}
          </div>
          <div className={brk ? "ring-wrap break" : "ring-wrap"} role="timer" aria-label="Tempo da sessão">
            <svg viewBox="0 0 320 320" aria-hidden="true">
              <circle className="ring-bg" cx="160" cy="160" r="150" fill="none" strokeWidth="12" />
              <circle
                className="ring-fg"
                cx="160"
                cy="160"
                r="150"
                fill="none"
                strokeWidth="12"
                strokeDasharray={RING_C.toFixed(1)}
                strokeDashoffset={offset}
              />
            </svg>
            <div className="ring-txt">
              <span className="big">{fmtClock(snap.shown)}</span>
              <span className="small muted">
                {snap.paused
                  ? "Pausado"
                  : t.mode === "free"
                    ? "estudando"
                    : brk
                      ? "restante do descanso"
                      : "restante do foco"}
              </span>
            </div>
          </div>
          <div className="muted">
            Tempo efetivamente estudado:{" "}
            <b className="num" style={{ color: "var(--ink)" }}>
              {fmtClock(snap.studied)}
            </b>
          </div>
          <div className="ctrls">
            {snap.paused ? (
              <button
                type="button"
                className="btn lg"
                onClick={() => {
                  updateTimer((cur) => ({
                    ...cur,
                    resumedAt: Date.now(),
                    lastBeat: Date.now(),
                    recovered: false,
                  }));
                }}
              >
                <Icon name="play" fill /> Continuar
              </button>
            ) : (
              <button
                type="button"
                className="btn soft lg"
                onClick={() => {
                  updateTimer((cur) => ({
                    ...cur,
                    phaseMs: cur.phaseMs + (cur.resumedAt === null ? 0 : Date.now() - cur.resumedAt),
                    resumedAt: null,
                  }));
                }}
              >
                <Icon name="pause" /> Pausar
              </button>
            )}
            {brk ? (
              <button
                type="button"
                className="btn ghost lg"
                onClick={() => {
                  updateTimer((cur) => ({
                    ...cur,
                    phase: "focus",
                    cycle: cur.cycle + 1,
                    phaseMs: 0,
                    resumedAt: cur.resumedAt === null ? null : Date.now(),
                  }));
                }}
              >
                Pular descanso
              </button>
            ) : null}
            <button
              type="button"
              className="btn ghost lg"
              onClick={() => {
                const current = getTimerSnapshot(me.id);
                if (current === null) {
                  return;
                }
                if (current.studied < 60_000) {
                  void (async () => {
                    const yes = await confirm({
                      title: "Menos de 1 minuto estudado",
                      text: "Sessões muito curtas não são registradas. Deseja descartar esta sessão?",
                      ok: "Descartar",
                      danger: true,
                    });
                    if (yes) {
                      lsDel(timerKey(me.id));
                      document.body.classList.remove("focus-mode");
                      setClockTick((n) => n + 1);
                    }
                  })();
                  return;
                }
                const pend: PendingSession = {
                  seconds: Math.round(current.studied / 1000),
                  subject: current.t.subject,
                  topic: current.t.topic,
                  mode: current.t.mode,
                  startedAt: current.t.startedAt,
                  endedAt: Date.now(),
                };
                lsDel(timerKey(me.id));
                lsSetJson(pendingKey(me.id), pend);
                document.body.classList.remove("focus-mode");
                setClockTick((n) => n + 1);
              }}
            >
              <Icon name="stop" /> Finalizar
            </button>
            <button
              type="button"
              className="btn ghost lg"
              aria-label="Alternar modo foco em tela cheia"
              onClick={() => {
                document.body.classList.toggle("focus-mode");
              }}
            >
              <Icon name="expand" /> Modo foco
            </button>
          </div>
        </section>
        <section className="card">
          <div className="card-h">
            <h2><Icon name="music" /> Ambiente de concentração</h2>
          </div>
          <AudioMixer />
        </section>
      </div>
    );
  }

  const todayKey = dayKey();
  const dayMin = (dayMap(db, me.id).get(todayKey)?.sec ?? 0) / 60;
  const g = goalAt(me, todayKey);
  const pct = g.daily > 0 ? Math.min(100, Math.round((dayMin / g.daily) * 100)) : 0;
  const pom = cfg.mode !== "free";
  const modes: ReadonlyArray<readonly [StudyMode, string, string]> = [
    ["free", "Livre", "Cronômetro que conta para cima, sem pausas programadas."],
    ["pomodoro", "Pomodoro", `Ciclos de foco e descanso, com pausa longa a cada ${String(Math.max(2, cfg.cycles))} ciclos.`],
    ["custom", "Personalizado", "Você define o tempo de foco e de descanso."],
  ];

  const startSession = (e: React.SyntheticEvent<HTMLFormElement>): void => {
    e.preventDefault();
    if (cfg.subject === "") {
      setSubjErr("Escolha a matéria antes de iniciar.");
      return;
    }
    const invalid =
      cfg.mode !== "free" &&
      !(
        cfg.focusMin >= 1 &&
        cfg.focusMin <= 180 &&
        cfg.breakMin >= 1 &&
        cfg.breakMin <= 60 &&
        (cfg.mode !== "pomodoro" || (cfg.longMin >= 1 && cfg.cycles >= 2 && cfg.cycles <= 10))
      );
    if (invalid) {
      toast("Confira os tempos: foco de 1 a 180 min e descanso de 1 a 60 min.", "error");
      return;
    }
    lsSetJson(STUDY_CFG_KEY, cfg);
    const state: TimerState = {
      mode: cfg.mode,
      subject: cfg.subject,
      topic: cfg.topic.trim(),
      focusMin: cfg.focusMin,
      breakMin: cfg.breakMin,
      longMin: cfg.mode === "pomodoro" ? cfg.longMin : 0,
      cycles: cfg.mode === "pomodoro" ? cfg.cycles : 0,
      phase: "focus",
      phaseMs: 0,
      studiedMs: 0,
      resumedAt: Date.now(),
      cycle: 1,
      startedAt: Date.now(),
      lastBeat: Date.now(),
    };
    lsSetJson(timerKey(me.id), state);
    setClockTick((n) => n + 1);
  };

  const openManualEntryModal = (): void => {
    openModal({
      title: "Lançamento manual de estudo",
      size: "wide",
      content: (
        <div className="stack">
          <div className="note info">
            Use para registrar estudos feitos fora do cronômetro. Registros manuais recebem a etiqueta <b>Manual</b> e rendem metade do XP de uma sessão cronometrada.
          </div>
          <RecordFormFields
            maxMinutes={960}
            minutesHint="Informe o tempo real estudado fora do app (até 960 min)."
            initial={{
              photo: "",
              subject: cfg.subject === "" ? "mat" : cfg.subject,
              topic: cfg.topic,
              minutes: 30,
              questions: 0,
              difficulty: "media",
              summary: "",
              notes: "",
              visibility: me.privacy.defaultVisibility,
            }}
            submitLabel="Salvar lançamento manual"
            leftAction={
              <button type="button" className="btn ghost" onClick={closeModal}>
                Cancelar
              </button>
            }
            onSubmit={(data) => {
              const rec: StudyRecord = {
                id: uid("r"),
                userId: me.id,
                subject: data.subject,
                topic: data.topic,
                seconds: data.minutes * 60,
                questions: data.questions,
                difficulty: data.difficulty,
                summary: data.summary,
                notes: data.notes,
                photo: data.photo,
                visibility: data.visibility,
                createdAt: Date.now(),
                likes: [],
                comments: [],
                shares: 0,
                demo: false,
                manual: true,
              };
              let gained = 0;
              const ok = mutate((draft) => {
                draft.records.push(rec);
                gained = onRecordSaved(draft, rec);
              });
              if (ok) {
                closeModal();
                toast(`Lançamento manual salvo! +${String(gained)} XP`, "ok");
                navigate("#inicio");
              }
            }}
          />
        </div>
      ),
    });
  };

  return (
    <div>
      <div className="page-head">
        <div>
          <h1>Central de estudos</h1>
          <p>Escolha a matéria, ajuste o ritmo e comece. O tempo estudado alimenta o seu painel automaticamente.</p>
        </div>
        <button type="button" className="btn soft" onClick={openManualEntryModal}>
          <Icon name="edit" /> Lançamento manual
        </button>
      </div>
      <div className="study-grid">
        <div className="stack lg">
          <section className="card">
            <form className="stack lg" noValidate onSubmit={startSession}>
              <div>
                <div className="lbl" style={{ marginBottom: 8 }}>Modo</div>
                <div className="grid cols-3">
                  {modes.map(([id, label, desc]) => (
                    <button
                      key={id}
                      type="button"
                      className="mode-card"
                      aria-pressed={cfg.mode === id}
                      onClick={() => {
                        setCfg((prev) => ({ ...prev, mode: id }));
                      }}
                    >
                      <b>{label}</b>
                      <span className="small muted">{desc}</span>
                    </button>
                  ))}
                </div>
              </div>
              {pom ? (
                <div className="form-grid" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(120px, 1fr))" }}>
                  <div className="field">
                    <label htmlFor="c-focus">Foco (min)</label>
                    <input
                      className="input"
                      id="c-focus"
                      type="number"
                      min={1}
                      max={180}
                      inputMode="numeric"
                      value={cfg.focusMin}
                      onChange={(e) => {
                        setCfg((prev) => ({ ...prev, focusMin: Math.trunc(Number(e.target.value)) || 0 }));
                      }}
                    />
                  </div>
                  <div className="field">
                    <label htmlFor="c-break">Descanso (min)</label>
                    <input
                      className="input"
                      id="c-break"
                      type="number"
                      min={1}
                      max={60}
                      inputMode="numeric"
                      value={cfg.breakMin}
                      onChange={(e) => {
                        setCfg((prev) => ({ ...prev, breakMin: Math.trunc(Number(e.target.value)) || 0 }));
                      }}
                    />
                  </div>
                  {cfg.mode === "pomodoro" ? (
                    <>
                      <div className="field">
                        <label htmlFor="c-long">Descanso longo (min)</label>
                        <input
                          className="input"
                          id="c-long"
                          type="number"
                          min={1}
                          max={90}
                          inputMode="numeric"
                          value={cfg.longMin}
                          onChange={(e) => {
                            setCfg((prev) => ({ ...prev, longMin: Math.trunc(Number(e.target.value)) || 0 }));
                          }}
                        />
                      </div>
                      <div className="field">
                        <label htmlFor="c-cycles">Ciclos até o longo</label>
                        <input
                          className="input"
                          id="c-cycles"
                          type="number"
                          min={2}
                          max={10}
                          inputMode="numeric"
                          value={cfg.cycles}
                          onChange={(e) => {
                            setCfg((prev) => ({ ...prev, cycles: Math.trunc(Number(e.target.value)) || 0 }));
                          }}
                        />
                      </div>
                    </>
                  ) : null}
                </div>
              ) : null}
              <div>
                <div className="lbl" style={{ marginBottom: 8 }} id="subj-l">
                  Matéria <span className="muted">(obrigatória)</span>
                </div>
                <div className="seg" role="group" aria-labelledby="subj-l">
                  {SUBJECTS.map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      className="chip"
                      aria-pressed={cfg.subject === s.id}
                      onClick={() => {
                        setCfg((prev) => ({ ...prev, subject: s.id }));
                        setSubjErr("");
                      }}
                    >
                      <i className="sdot" style={{ background: s.color }} />
                      {s.name}
                    </button>
                  ))}
                </div>
                {subjErr === "" ? null : (
                  <div className="err" role="alert" style={{ color: "var(--bad)", fontWeight: 600, fontSize: ".85rem", marginTop: 8 }}>
                    {subjErr}
                  </div>
                )}
              </div>
              <div className="field">
                <label htmlFor="t-topic">
                  Assunto <span className="muted">(opcional)</span>
                </label>
                <input
                  className="input"
                  id="t-topic"
                  list="topics-t"
                  maxLength={60}
                  placeholder="Ex.: Funções do 2º grau"
                  autoComplete="off"
                  value={cfg.topic}
                  onChange={(e) => {
                    setCfg((prev) => ({ ...prev, topic: e.target.value }));
                  }}
                />
                <datalist id="topics-t">
                  {getSubject(cfg.subject === "" ? "mat" : cfg.subject).topics.map((t) => (
                    <option key={t} value={t} />
                  ))}
                </datalist>
              </div>
              <button className="btn lg" type="submit">
                <Icon name="play" fill /> Iniciar sessão
              </button>
            </form>
            {pom ? (
              <div className="row between wrap" style={{ marginTop: 14, paddingTop: 14, borderTop: "1px solid var(--line)" }}>
                <div className="small">
                  <b>Alertas de troca de fase</b>
                  <div className="tiny muted">
                    {notifPerm === "denied"
                      ? "Notificações bloqueadas no navegador; o título da aba ainda piscará."
                      : "Notificação do navegador e título da aba piscando ao terminar foco ou descanso."}
                  </div>
                </div>
                <button
                  type="button"
                  className={alertsOn ? "btn soft sm" : "btn ghost sm"}
                  aria-pressed={alertsOn}
                  onClick={() => {
                    void togglePomodoroAlerts();
                  }}
                >
                  <Icon name="bell" /> {alertsOn ? "Alertas ativos" : "Ativar alertas"}
                </button>
              </div>
            ) : null}
          </section>
          <section className="card flat">
            <div className="row between">
              <b>Hoje</b>
              <span className="small muted">
                {fmtDur(dayMin * 60)} de {fmtDur(g.daily * 60)}
              </span>
            </div>
            <div className="progress" style={{ marginTop: 10 }}>
              <i style={{ width: `${String(pct)}%` }} />
            </div>
          </section>
        </div>
        <section className="card">
          <div className="card-h">
            <h2><Icon name="music" /> Ambiente de concentração</h2>
          </div>
          <AudioMixer />
        </section>
      </div>
    </div>
  );
}
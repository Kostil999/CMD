import { useEffect, useMemo, useRef, useState } from 'react'
import type { RunResult } from '../engine'
import type { Drill } from '../content'
import { shellFor, Tracker, recordRun, dailyDrill, reviewSet, speedQueue, dayKey, DAILY_XP, REVIEW_XP, SPEED_XP, SPEED_SECONDS } from '../game'
import { Terminal, type TerminalApi } from './Terminal'
import { QuickKeys } from './QuickKeys'
import { BackBar, type ScreenProps } from './common'
import { PlayLayout, MiniTask } from './PlayLayout'
import { inline } from './Rich'
import { touchDay } from './store'
import { sfx } from './sound'
import { go } from './App'

type Mode = 'daily' | 'review' | 'speed'

const TITLES: Record<Mode, string> = { daily: 'Задача дня', review: 'Повторение', speed: 'На скорость' }
const THEMES: Record<Mode, string> = { daily: 'norton', review: 'phosphor', speed: 'neon' }

export function DrillScreen({ mode, progress, update }: ScreenProps & { mode: Mode }) {
  const today = dayKey(new Date())
  const queue = useMemo<Drill[]>(() => {
    if (mode === 'daily') return [dailyDrill(progress, today)]
    if (mode === 'review') return reviewSet(progress, today).drills
    return speedQueue(progress)
  }, [mode]) // the queue is fixed for the whole session
  const [index, setIndex] = useState(0)
  const [solved, setSolved] = useState(0)
  const [showAnswer, setShowAnswer] = useState(false)
  const [finished, setFinished] = useState(false)
  const [left, setLeft] = useState(SPEED_SECONDS)
  const [started, setStarted] = useState(mode !== 'speed')
  const [panelOpen, setPanelOpen] = useState(true)
  const drill = queue[index % queue.length]
  const [shell, setShell] = useState(() => shellFor(drill?.setup))
  const [session, setSession] = useState(0)
  const tracker = useRef(new Tracker(drill?.check))
  const api = useRef<TerminalApi>(null)
  const [alreadyDaily] = useState(mode === 'daily' && progress.dailyDone === today)
  const [prevBest] = useState(progress.speedBest)

  useEffect(() => {
    if (mode !== 'speed' || !started || finished) return
    if (left <= 0) { finish(solved); return }
    const t = setTimeout(() => setLeft(l => l - 1), 1000)
    return () => clearTimeout(t)
  })

  function load(i: number) {
    const d = queue[i % queue.length]
    setIndex(i)
    setShell(shellFor(d.setup))
    setSession(s => s + 1)
    tracker.current.reset(d.check)
    setShowAnswer(false)
    // next review exercise on a phone: close the keyboard to show the new task (speed mode keeps it open)
    if (mode !== 'speed' && matchMedia('(pointer: coarse)').matches) api.current?.blur()
  }

  function finish(n: number) {
    setFinished(true)
    if (mode === 'speed') {
      update(p => ({
        ...touchDay(p),
        xp: p.xp + n * SPEED_XP,
        speedBest: Math.max(p.speedBest, n),
        stats: { ...p.stats, speedRuns: p.stats.speedRuns + 1 }
      }))
    }
    sfx.win()
  }

  const onRun = (line: string, r: RunResult, explained: number) => {
    update(p => recordRun(p, r, 'drill', explained))
    if (finished || !started) return
    if (!tracker.current.feed(shell, line, r)) {
      if (r.lines.some(l => l.kind === 'err')) sfx.error()
      return
    }
    sfx.step()
    const n = solved + 1
    setSolved(n)
    if (mode === 'daily') {
      if (!alreadyDaily) update(p => ({ ...touchDay(p), xp: p.xp + DAILY_XP, dailyDone: today, stats: { ...p.stats, daily: p.stats.daily + 1 } }))
      finish(n)
    } else if (mode === 'review') {
      update(p => ({ ...touchDay(p), xp: p.xp + (showAnswer ? 0 : REVIEW_XP), stats: { ...p.stats, review: p.stats.review + 1 } }))
      if (index + 1 >= queue.length) finish(n)
      else setTimeout(() => load(index + 1), 600)
    } else {
      setTimeout(() => load(index + 1), 250)
    }
  }

  if (!drill) return <div className="page"><BackBar to="#/train" title={TITLES[mode]} /><p className="empty">Пока нечего тренировать. Пройди пару уроков.</p></div>

  const panel = (
    <div className="drill__panel">
      {mode === 'speed' && (
        <div className="speed">
          <span className={left <= 10 ? 'speed__time speed__time--hot' : 'speed__time'}>{left}</span>
          <span className="speed__score">решено: <b>{solved}</b></span>
          <span className="speed__best">рекорд: {progress.speedBest}</span>
        </div>
      )}
      {mode === 'review' && <div className="steps">{queue.map((_, i) => <span key={i} className={i < index ? 'steps__d steps__d--done' : i === index ? 'steps__d steps__d--now' : 'steps__d'} />)}</div>}
      <p className="drill__cmd"><code>{drill.cmd}</code></p>
      <p className="drill__task">{inline(drill.task)}</p>
      {alreadyDaily && !finished && <p className="note">Сегодняшняя задача уже решена. Можно повторить ее без опыта.</p>}
      {mode !== 'speed' && !finished && (showAnswer
        ? <pre className="hints__h hints__h--code">{drill.answer}</pre>
        : <button type="button" className="link" onClick={() => setShowAnswer(true)}>Показать ответ{mode === 'review' ? ' (без опыта)' : ''}</button>)}
      {mode === 'speed' && started && !finished && <button type="button" className="link" onClick={() => load(index + 1)}>Пропустить</button>}
    </div>
  )

  return (
    <>
      <PlayLayout
        theme={THEMES[mode]}
        back="#/train"
        title={TITLES[mode]}
        panel={panel}
        mini={
          <MiniTask
            label={mode === 'speed' ? `${left} с, решено ${solved}` : mode === 'review' ? `Упражнение ${index + 1} из ${queue.length}` : 'Задача дня'}
            text={drill.task}
            hint={mode === 'speed' ? undefined : drill.answer}
          />
        }
        panelOpen={panelOpen}
        setPanelOpen={setPanelOpen}
        term={<>
          <Terminal shell={shell} onRun={onRun} explain={progress.settings.explain} title={TITLES[mode]} autoFocus apiRef={api} sessionKey={session} banner="" />
          <QuickKeys api={api} />
        </>}
      />
      {mode === 'speed' && !started && (
        <div className={`win theme-${THEMES[mode]}`} role="dialog" aria-modal="true" aria-label="Старт">
          <div className="win__card">
            <p className="win__kicker">На скорость</p>
            <h2 className="win__title">{SPEED_SECONDS} секунд</h2>
            <p className="win__time">Решай короткие задачи одну за другой. Каждая решенная дает {SPEED_XP} XP. Задачу можно пропустить.</p>
            <div className="win__actions">
              <button type="button" className="btn btn--ghost" onClick={() => go('#/train')}>Назад</button>
              <button type="button" className="btn btn--go" onClick={() => { setStarted(true); api.current?.focus() }} autoFocus>Старт</button>
            </div>
          </div>
        </div>
      )}
      {finished && (
        <div className={`win theme-${THEMES[mode]}`} role="dialog" aria-modal="true" aria-label="Итог">
          <div className="win__card">
            <p className="win__kicker">{TITLES[mode]}</p>
            <h2 className="win__title">{mode === 'speed' ? `Решено: ${solved}` : mode === 'daily' ? 'Задача дня решена' : 'Повторение пройдено'}</h2>
            <p className="win__xp">
              {mode === 'speed' ? `+${solved * SPEED_XP} XP` : mode === 'daily' ? (alreadyDaily ? 'Опыт за сегодня уже получен' : `+${DAILY_XP} XP`) : 'Команды освежены'}
            </p>
            {mode === 'speed' && solved > prevBest && <p className="win__tip">Новый рекорд! Прошлый был {prevBest}.</p>}
            <div className="win__actions">
              <button type="button" className="btn btn--ghost" onClick={() => go('#/train')}>К тренировкам</button>
              {mode === 'speed'
                ? <button type="button" className="btn btn--go" onClick={() => location.reload()} autoFocus>Еще раз</button>
                : <button type="button" className="btn btn--go" onClick={() => go('#/')} autoFocus>На карту</button>}
            </div>
          </div>
        </div>
      )}
    </>
  )
}

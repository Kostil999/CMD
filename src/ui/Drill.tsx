import { useEffect, useMemo, useRef, useState } from 'react'
import type { RunResult } from '../engine'
import type { Drill } from '../content'
import { shellFor, Tracker, recordRun, dailyDrill, reviewSet, speedQueue, marathonQueue, hardSet, dayKey, DAILY_XP, REVIEW_XP, SPEED_XP, SPEED_SECONDS, MARATHON_XP, MARATHON_LIVES, HARD_XP } from '../game'
import { Terminal, type TerminalApi } from './Terminal'
import { QuickKeys } from './QuickKeys'
import { BackBar, type ScreenProps } from './common'
import { PlayLayout, MiniTask } from './PlayLayout'
import { inline } from './Rich'
import { touchDay } from './store'
import { sfx } from './sound'
import { go } from './App'
import { t } from '../i18n'

export type DrillMode = 'daily' | 'review' | 'speed' | 'marathon' | 'hard'
type Mode = DrillMode

const TITLES: Record<Mode, string> = { daily: t('Задача дня'), review: t('Повторение'), speed: t('На скорость'), marathon: t('Марафон'), hard: t('Без страховки') }
const THEMES: Record<Mode, string> = { daily: 'norton', review: 'phosphor', speed: 'neon', marathon: 'amber', hard: 'admin' }

export function DrillScreen({ mode, progress, update }: ScreenProps & { mode: Mode }) {
  const today = dayKey(new Date())
  const queue = useMemo<Drill[]>(() => {
    if (mode === 'daily') return [dailyDrill(progress, today)]
    if (mode === 'review') return reviewSet(progress, today).drills
    if (mode === 'marathon') return marathonQueue(progress)
    if (mode === 'hard') return hardSet(progress)
    return speedQueue(progress)
  }, [mode]) // the queue is fixed for the whole session
  const [index, setIndex] = useState(0)
  const [solved, setSolved] = useState(0)
  const [showAnswer, setShowAnswer] = useState(false)
  const [finished, setFinished] = useState(false)
  const [left, setLeft] = useState(SPEED_SECONDS)
  const [started, setStarted] = useState(mode !== 'speed')
  const [lives, setLives] = useState(MARATHON_LIVES)
  const [gained, setGained] = useState(0)
  const [panelOpen, setPanelOpen] = useState(true)
  const drill = queue[index % queue.length]
  const [shell, setShell] = useState(() => shellFor(drill?.setup))
  const [session, setSession] = useState(0)
  const tracker = useRef(new Tracker(drill?.check))
  const api = useRef<TerminalApi>(null)
  const [alreadyDaily] = useState(mode === 'daily' && progress.dailyDone === today)
  const [prevBest] = useState(mode === 'marathon' ? progress.marathonBest : progress.speedBest)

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
    if (mode === 'marathon') {
      update(p => ({ ...touchDay(p), marathonBest: Math.max(p.marathonBest, n), stats: { ...p.stats, marathons: p.stats.marathons + 1 } }))
    }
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
    } else if (mode === 'marathon' || mode === 'hard') {
      const xp = showAnswer ? 0 : mode === 'hard' ? HARD_XP : drill.hard ? MARATHON_XP * 2 : MARATHON_XP
      setGained(g => g + xp)
      update(p => ({ ...touchDay(p), xp: p.xp + xp, stats: { ...p.stats, hard: p.stats.hard + (drill.hard && !showAnswer ? 1 : 0) } }))
      if (index + 1 >= queue.length) finish(n)
      else setTimeout(() => load(index + 1), 500)
    } else {
      setTimeout(() => load(index + 1), 250)
    }
  }

  if (!drill) return <div className="page"><BackBar to="#/train" title={TITLES[mode]} /><p className="empty">{mode === 'hard' ? t('Сложные упражнения открываются, когда освоишь команды из них. Пройди мир 4 и дальше.') : t('Пока нечего тренировать. Пройди пару уроков.')}</p></div>

  const panel = (
    <div className="drill__panel">
      {mode === 'speed' && (
        <div className="speed">
          <span className={left <= 10 ? 'speed__time speed__time--hot' : 'speed__time'}>{left}</span>
          <span className="speed__score">{t('решено:')} <b>{solved}</b></span>
          <span className="speed__best">{t('рекорд: {0}', progress.speedBest)}</span>
        </div>
      )}
      {mode === 'marathon' && (
        <div className="speed">
          <span className="speed__time" aria-label={t('Жизней: {0}', lives)}>{'#'.repeat(lives)}{'.'.repeat(MARATHON_LIVES - lives)}</span>
          <span className="speed__score">{t('решено:')} <b>{solved}</b> {t('из {0}', queue.length)}</span>
          <span className="speed__best">{t('рекорд: {0}', progress.marathonBest)}</span>
        </div>
      )}
      {(mode === 'review' || mode === 'hard') && <div className="steps">{queue.map((_, i) => <span key={i} className={i < index ? 'steps__d steps__d--done' : i === index ? 'steps__d steps__d--now' : 'steps__d'} />)}</div>}
      <p className="drill__cmd"><code>{drill.cmd}</code></p>
      <p className="drill__task">{inline(drill.task)}</p>
      {alreadyDaily && !finished && <p className="note">{t('Сегодняшняя задача уже решена. Можно повторить ее без опыта.')}</p>}
      {mode !== 'speed' && !finished && (showAnswer
        ? <pre className="hints__h hints__h--code">{drill.answer}</pre>
        : <button type="button" className="link" onClick={() => {
            setShowAnswer(true)
            if (mode === 'marathon') {
              const l = lives - 1
              setLives(l)
              if (l <= 0) finish(solved)
            }
          }}>{mode === 'marathon' ? t('Сдаться: показать ответ (минус жизнь)') : t('Показать ответ{0}', mode === 'review' || mode === 'hard' ? t(' (без опыта)') : '')}</button>)}
      {drill.hard && mode === 'marathon' && <p className="note">{t('Сложная задача: двойной опыт.')}</p>}
      {mode === 'speed' && started && !finished && <button type="button" className="link" onClick={() => load(index + 1)}>{t('Пропустить')}</button>}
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
            label={mode === 'speed' ? t('{0} с, решено {1}', left, solved) : mode === 'review' || mode === 'hard' ? t('Упражнение {0} из {1}', index + 1, queue.length) : mode === 'marathon' ? t('Жизни {0}, решено {1}', lives, solved) : t('Задача дня')}
            text={drill.task}
            hint={mode === 'speed' || mode === 'marathon' ? undefined : drill.answer}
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
        <div className={`win theme-${THEMES[mode]}`} role="dialog" aria-modal="true" aria-label={t('Старт')}>
          <div className="win__card">
            <p className="win__kicker">{t('На скорость')}</p>
            <h2 className="win__title">{t('{0} секунд', SPEED_SECONDS)}</h2>
            <p className="win__time">{t('Решай короткие задачи одну за другой. Каждая решенная дает {0} XP. Задачу можно пропустить.', SPEED_XP)}</p>
            <div className="win__actions">
              <button type="button" className="btn btn--ghost" onClick={() => go('#/train')}>{t('Назад')}</button>
              <button type="button" className="btn btn--go" onClick={() => { setStarted(true); api.current?.focus() }} autoFocus>{t('Старт')}</button>
            </div>
          </div>
        </div>
      )}
      {finished && (
        <div className={`win theme-${THEMES[mode]}`} role="dialog" aria-modal="true" aria-label={t('Итог')}>
          <div className="win__card">
            <p className="win__kicker">{TITLES[mode]}</p>
            <h2 className="win__title">{mode === 'speed' || mode === 'marathon' ? t('Решено: {0}', solved) : mode === 'daily' ? t('Задача дня решена') : mode === 'hard' ? t('Серия пройдена') : t('Повторение пройдено')}</h2>
            <p className="win__xp">
              {mode === 'speed' ? `+${solved * SPEED_XP} XP` : mode === 'marathon' || mode === 'hard' ? `+${gained} XP` : mode === 'daily' ? (alreadyDaily ? t('Опыт за сегодня уже получен') : `+${DAILY_XP} XP`) : t('Команды освежены')}
            </p>
            {mode === 'marathon' && <p className="win__time">{lives > 0 ? t('Все известные задачи пройдены. Учи новые команды, и марафон станет длиннее.') : t('Жизни закончились.')}</p>}
            {(mode === 'speed' || mode === 'marathon') && solved > prevBest && <p className="win__tip">{t('Новый рекорд! Прошлый был {0}.', prevBest)}</p>}
            <div className="win__actions">
              <button type="button" className="btn btn--ghost" onClick={() => go('#/train')}>{t('К тренировкам')}</button>
              {mode === 'speed' || mode === 'marathon' || mode === 'hard'
                ? <button type="button" className="btn btn--go" onClick={() => location.reload()} autoFocus>{t('Еще раз')}</button>
                : <button type="button" className="btn btn--go" onClick={() => go('#/')} autoFocus>{t('На карту')}</button>}
            </div>
          </div>
        </div>
      )}
    </>
  )
}

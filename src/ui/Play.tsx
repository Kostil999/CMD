import { useMemo, useRef, useState } from 'react'
import type { RunResult } from '../engine'
import { WORLDS, TRAIN_SETS } from '../content'
import { shellFor, Tracker, XP, starsFor, worldLessonsDone, lessonUnlocked, worldUnlocked, worldComplete, recordRun } from '../game'
import { Terminal, type TerminalApi } from './Terminal'
import { QuickKeys } from './QuickKeys'
import { BackBar, Stars, type ScreenProps } from './common'
import { Rich, inline } from './Rich'
import { findLesson, findMission, go } from './App'
import { touchDay } from './store'
import { themeOf } from './themes'
import { sfx } from './sound'
import { PlayLayout, MiniTask } from './PlayLayout'
import { useWorldSheets } from './WorldSheets'
import { t } from '../i18n'
import { PROSE_HINT } from '../game/localize'

/** Where to type the hint: a plain command goes into the terminal; several lines are entered one by one. */
function stepHintNote(hint?: string, prose?: boolean): string | undefined {
  if (!hint || prose || PROSE_HINT.test(hint)) return undefined
  return hint.includes('\n') ? t('Набирай в терминале по одной строке, Enter после каждой:') : t('Набери в терминале:')
}

export function LessonScreen({ id, progress, update }: ScreenProps & { id: string }) {
  const found = findLesson(id)
  const [step, setStep] = useState(0)
  const [solved, setSolved] = useState(false)
  const [hint, setHint] = useState(false)
  const [panelOpen, setPanelOpen] = useState(true)
  const [shell, setShell] = useState(() => shellFor(found?.lesson.setup))
  const [session, setSession] = useState(0)
  const tracker = useRef(new Tracker(found?.lesson.steps[0]?.check))
  const api = useRef<TerminalApi>(null)
  const sheets = useWorldSheets(found?.world, found?.lesson)

  if (!found) return <div className="page"><BackBar to="#/" title={t('Не найдено')} /></div>
  const { world, lesson, index } = found
  const wIndex = WORLDS.indexOf(world)
  if (!worldUnlocked(progress, WORLDS, wIndex) || !lessonUnlocked(progress, world, index)) {
    return <div className="page"><BackBar to={`#/w/${world.id}`} title={t('Урок закрыт')} /><p className="empty">{t('Сначала пройди предыдущие уроки.')}</p></div>
  }
  const s = lesson.steps[step]
  const last = step === lesson.steps.length - 1
  const needsAction = !!s.check

  const advance = () => {
    const nextIndex = step + 1
    const best = progress.lessons[lesson.id] ?? 0
    update(p => {
      let q = touchDay(p)
      if (nextIndex > best) {
        q = { ...q, xp: q.xp + XP.step, lessons: { ...q.lessons, [lesson.id]: nextIndex } }
        if (nextIndex === lesson.steps.length) q = { ...q, xp: q.xp + XP.lesson }
      }
      return q
    })
    if (last) {
      sfx.win()
      const nextLesson = world.lessons[index + 1]
      go(nextLesson ? `#/l/${nextLesson.id}` : `#/w/${world.id}`)
      return
    }
    setStep(nextIndex)
    setSolved(false)
    setHint(false)
    setPanelOpen(true)
    document.querySelector('.brief')?.scrollTo({ top: 0 })
    tracker.current.reset(lesson.steps[nextIndex].check)
    // phones: close the keyboard so the full text of the next step is visible; desktop keeps the cursor
    if (matchMedia('(pointer: coarse)').matches) api.current?.blur()
    else api.current?.focus()
  }

  const onRun = (line: string, r: RunResult, explained: number) => {
    update(p => recordRun(p, r, 'lesson', explained))
    // an empty Enter after a solved step (or on a reading step) works like the "Дальше" button
    if (!line.trim() && !r.ask && (solved || !s.check)) { advance(); return }
    if (solved || !s.check) return
    if (tracker.current.feed(shell, line, r)) {
      setSolved(true)
      setPanelOpen(true)
      sfx.step()
    } else if (r.lines.some(l => l.kind === 'err')) sfx.error()
  }

  const restart = () => {
    setShell(shellFor(lesson.setup))
    setSession(x => x + 1)
    setStep(0)
    setSolved(false)
    setHint(false)
    tracker.current.reset(lesson.steps[0].check)
  }

  const hintNote = stepHintNote(s.hint, s.prose)
  const panel = (
    <>
      <div className="steps" aria-label={t('Шаг {0} из {1}', step + 1, lesson.steps.length)}>
        {lesson.steps.map((_, i) => <span key={i} className={i < step ? 'steps__d steps__d--done' : i === step ? 'steps__d steps__d--now' : 'steps__d'} />)}
      </div>
      <h2 className="brief__title">{lesson.title}</h2>
      <div className="brief__text"><Rich text={s.text} /></div>
      {s.task && (
        <div className={solved ? 'task task--solved' : 'task'}>
          <span className="task__label">{solved ? t('Готово') : t('Задание')}</span>
          <p className="task__text">{inline(s.task)}</p>
          {solved && s.done && <p className="task__done">{inline(s.done)}</p>}
          {!solved && s.hint && (hint
            ? <p className="task__hint">{hintNote && <span className="task__hintnote">{hintNote}</span>}<code>{s.hint}</code></p>
            : <button type="button" className="link" onClick={() => setHint(true)}>{t('Подсказка')}</button>)}
        </div>
      )}
      {(!needsAction || solved) && (
        <button
          type="button"
          className="btn btn--go"
          onPointerDown={e => { if (e.pointerType !== 'mouse') e.preventDefault() }}
          onClick={advance}
          autoFocus={solved && matchMedia('(pointer: fine)').matches}
        >
          {last ? t('Завершить урок') : t('Дальше')}
          <span className="btn__hint">{t('или Enter')}</span>
        </button>
      )}
    </>
  )

  return (
    <>
    <PlayLayout
      theme={world.theme}
      back={`#/w/${world.id}`}
      title={`${index + 1}. ${lesson.title}`}
      extra={<>{sheets.buttons}<button type="button" className="ghost ghost--sm" onClick={restart} title={t('Начать урок заново')}>{t('Заново')}</button></>}
      panel={panel}
      mini={
        <MiniTask
          label={solved ? t('Готово') : t('Шаг {0} из {1}', step + 1, lesson.steps.length)}
          text={solved ? (s.done ?? t('Шаг пройден.')) + t(' Enter или кнопка - дальше.') : s.task ?? t('Прочитай текст урока и нажми Enter, чтобы продолжить.')}
          hint={s.hint}
          hintNote={hintNote}
          done={solved || !needsAction}
          onNext={advance}
          nextLabel={last ? t('Завершить') : t('Дальше')}
        />
      }
      panelOpen={panelOpen}
      setPanelOpen={setPanelOpen}
      term={<>
        <Terminal shell={shell} onRun={onRun} explain={progress.settings.explain} title={themeOf(world.theme).frame} autoFocus apiRef={api} sessionKey={session} />
        <QuickKeys api={api} />
      </>}
    />
    {sheets.sheet}
    </>
  )
}

export function MissionScreen({ id, progress, update }: ScreenProps & { id: string }) {
  const found = findMission(id)
  const [shell, setShell] = useState(() => shellFor(found?.mission.setup))
  const [session, setSession] = useState(0)
  const [hints, setHints] = useState(0)
  const [lines, setLines] = useState(0)
  const [result, setResult] = useState<{ stars: 1 | 2 | 3; xp: number } | null>(null)
  const [panelOpen, setPanelOpen] = useState(true)
  const tracker = useRef(new Tracker(found?.mission.check))
  const api = useRef<TerminalApi>(null)
  const startedAt = useMemo(() => Date.now(), [session])
  const sheets = useWorldSheets(found && !TRAIN_SETS.includes(found.world) ? found.world : undefined)

  if (!found) return <div className="page"><BackBar to="#/" title={t('Не найдено')} /></div>
  const { world, mission, index } = found
  const isStory = TRAIN_SETS.includes(world)
  const backTo = isStory ? '#/train' : `#/w/${world.id}`
  const wIndex = WORLDS.indexOf(world)
  const need = isStory ? WORLDS.find(w => w.id === mission.requires) : null
  const open = isStory ? !need || worldComplete(progress, need) : worldUnlocked(progress, WORLDS, wIndex) && worldLessonsDone(progress, world)
  if (!open) {
    return <div className="page"><BackBar to={backTo} title={t('Задача закрыта')} /><p className="empty">{isStory ? t('Сначала пройди мир {0}.', need?.title) : t('Сначала пройди все уроки этого мира.')}</p></div>
  }
  const best = progress.missions[mission.id] ?? 0
  const nextMission = world.missions[index + 1]

  const onRun = (line: string, r: RunResult, explained: number) => {
    update(p => recordRun(p, r, 'mission', explained))
    if (result) return
    if (line.trim()) setLines(n => n + 1)
    if (tracker.current.feed(shell, line, r)) {
      const stars = starsFor(mission, tracker.current.lines, hints)
      const gained = Math.max(0, stars - best) * XP.missionPerStar + (best === 0 && hints === 0 && tracker.current.lines <= mission.par ? XP.firstTry : 0)
      update(p => ({
        ...touchDay(p), xp: p.xp + gained, missions: { ...p.missions, [mission.id]: Math.max(best, stars) },
        stats: { ...p.stats, stories: p.stats.stories + (isStory && best === 0 ? 1 : 0) }
      }))
      setResult({ stars, xp: gained })
      sfx.win()
      for (let i = 0; i < stars; i++) setTimeout(() => sfx.star(i), 500 + i * 250)
    } else if (r.lines.some(l => l.kind === 'err')) sfx.error()
  }

  const reset = () => {
    setShell(shellFor(mission.setup))
    setSession(x => x + 1)
    setLines(0)
    setResult(null)
    tracker.current.reset(mission.check)
  }

  const panel = (
    <>
      <h2 className="brief__title">{mission.title}</h2>
      <div className="brief__text"><p>{inline(mission.story)}</p></div>
      <div className="counter">
        <span>{t('Команд:')} <b className={lines > mission.par ? 'over' : ''}>{lines}</b> {t('из нормы {0}', mission.par)}</span>
        <span>{t('Подсказок: {0}', hints)}</span>
      </div>
      <div className="hints">
        {mission.hints.slice(0, hints).map((h, i) =>
          i === mission.hints.length - 1
            ? <pre key={i} className="hints__h hints__h--code">{h}</pre>
            : <p key={i} className="hints__h">{inline(h)}</p>)}
        {hints < mission.hints.length && !result && (
          <button type="button" className="link" onClick={() => setHints(h => h + 1)}>
            {hints === 0 ? t('Нужна подсказка (минус звезда)') : t('Еще подсказку')}
          </button>
        )}
      </div>
      <p className="best">{t('Лучший результат:')} <Stars n={best} /></p>
    </>
  )

  return (
    <>
      <PlayLayout
        theme={world.theme}
        back={backTo}
        title={isStory ? mission.title : t('Испытание: {0}', mission.title)}
        extra={<>{sheets.buttons}<button type="button" className="ghost ghost--sm" onClick={reset} title={t('Вернуть все как было')}>{t('Сброс')}</button></>}
        panel={panel}
        mini={
          <MiniTask
            label={t('Команд {0} из {1}', lines, mission.par)}
            text={mission.story}
            hint={hints > 0 ? mission.hints[hints - 1] : undefined}
            hintVisible
            aside={hints < mission.hints.length && !result
              ? <button type="button" className="mini__btn" onPointerDown={e => { if (e.pointerType !== 'mouse') e.preventDefault() }} onClick={() => setHints(h => h + 1)}>{hints ? t('Еще подсказку') : t('Подсказка')}</button>
              : undefined}
          />
        }
        panelOpen={panelOpen}
        setPanelOpen={setPanelOpen}
        term={<>
          <Terminal shell={shell} onRun={onRun} explain={progress.settings.explain} title={themeOf(world.theme).frame} autoFocus apiRef={api} sessionKey={session} />
          <QuickKeys api={api} />
        </>}
      />
      {sheets.sheet}
      {result && (
        <div className={`win theme-${world.theme}`} role="dialog" aria-modal="true" aria-label={t('Задача решена')}>
          <div className="win__card">
            <p className="win__kicker">{isStory ? t('Система починена') : t('Задача решена')}</p>
            <h2 className="win__title">{mission.title}</h2>
            <Stars n={result.stars} big />
            <p className="win__xp">{result.xp ? `+${result.xp} XP` : t('Опыт уже получен, это повтор')}</p>
            <p className="win__time">{t('Команд: {0}, норма {1}. Время: {2}', tracker.current.lines, mission.par, fmtTime(Date.now() - startedAt))}</p>
            {result.stars < 3 && <p className="win__tip">{t('Для трех звезд: уложись в норму и обойдись без подсказок.')}</p>}
            <div className="win__sol">
              <span>{t('Один из вариантов решения:')}</span>
              <pre>{mission.solution}</pre>
            </div>
            <div className="win__actions">
              <button type="button" className="btn btn--ghost" onClick={reset}>{t('Еще раз')}</button>
              {nextMission && !isStory
                ? <button type="button" className="btn btn--go" onClick={() => go(`#/m/${nextMission.id}`)} autoFocus>{t('Следующая задача')}</button>
                : <button type="button" className="btn btn--go" onClick={() => go(isStory ? '#/train' : '#/')} autoFocus>{isStory ? t('К тренировкам') : t('На карту миров')}</button>}
            </div>
          </div>
        </div>
      )}
    </>
  )
}

function fmtTime(ms: number): string {
  const s = Math.round(ms / 1000)
  return s < 60 ? t('{0} с', s) : t('{0} мин {1} с', Math.floor(s / 60), s % 60)
}

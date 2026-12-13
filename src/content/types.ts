// Game content model. Pure data + check functions, no UI: reusable in React Native.
import type { Shell, RunResult, ExecutedCommand } from '../engine'

export interface CheckCtx {
  shell: Shell
  /** Result of the command line just entered. */
  result: RunResult
  /** Commands executed by the last line. */
  last: ExecutedCommand[]
  /** All commands executed since this step/task started. */
  all: ExecutedCommand[]
  /** The line just entered. */
  line: string
}

export type Check = (c: CheckCtx) => boolean

export interface Setup {
  /** Extra files/folders on top of the standard disk. Key: path from C:\, value null = folder. */
  files?: Record<string, string | null>
  /** Paths to delete from the standard disk before the lesson. */
  remove?: string[]
  /** Starting folder, default C:\Users\user */
  cwd?: string
  /** Extra preparation: hide files, break the network, start processes. */
  prepare?: (shell: Shell) => void
}

export interface Step {
  /** Explanation. Supports `code`, **bold** and blank-line paragraphs. */
  text: string
  /** What to do. If absent the step is just reading, with a "Дальше" button. */
  task?: string
  hint?: string
  /** The hint is advice in words, not a command to type (set when the hint is translated). */
  prose?: boolean
  /** Exact commands that solve the step, one per line (used by tests and "show solution"). Defaults to hint. */
  solve?: string
  check?: Check
  /** Shown after the step is solved. */
  done?: string
}

export interface Lesson {
  id: string
  title: string
  /** Commands this lesson teaches, shown as chips and added to the player's "deck". */
  teaches: string[]
  setup?: Setup
  steps: Step[]
}

export interface Mission {
  id: string
  title: string
  /** The story of the task: what is needed, not how. */
  story: string
  setup?: Setup
  check: Check
  /** Hints, from soft to almost-solution. Each opened hint lowers the stars. */
  hints: string[]
  /** Number of command lines that gives three stars. */
  par: number
  /** A sample solution shown after solving. */
  solution: string
  /** Story missions: world that must be completed first. */
  requires?: string
}

export interface World {
  id: string
  title: string
  tagline: string
  /** Short emblem drawn in the map: a command or symbol. */
  glyph: string
  lessons: Lesson[]
  missions: Mission[]
  /** Visual theme id: every world has its own era of terminals (see src/ui/themes.ts). */
  theme: string
  /** Not ready yet: shown on the map as coming soon. */
  soon?: boolean
}

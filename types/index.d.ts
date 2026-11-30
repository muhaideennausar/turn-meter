/** What the band shows. A null value has no reading yet. */
export type Meter = {
  /** The number of the current (or last) main turn, from 1. 0 before the first. */
  turn: number
  /** Output tokens per second of the last main turn, while the model streamed. */
  tokPerSec: number | null
  /** Estimated cost of the last turn, in US dollars. */
  turnUsd: number | null
  /** Estimated cost of the session so far, in US dollars. */
  sessionUsd: number | null
  /** How full the context window is, 0 to 100. */
  contextPct: number | null
  /** Output speed of the last few main turns, oldest first, for the sparkline. */
  speeds: number[]
  /** What earlier runs of a reopened chat cost, added to this run's figure. */
  usdBefore?: number
  /** When the session these figures count from began (`$.session.usage().startedAt`). */
  startedAt?: number
}

declare module 'claude-code' {
  interface PluginState {
    'turn-meter': { meter: Shaped<Meter>; isHidden: boolean }
  }
}

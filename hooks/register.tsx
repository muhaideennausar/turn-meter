import { atom, read, update } from 'claude-code'
import type { Color, Register, RenderChildren } from 'claude-code'

import type { Meter } from '../types'

const EMPTY: Meter = {
  turn: 0,
  tokPerSec: null,
  turnUsd: null,
  sessionUsd: null,
  contextPct: null,
  speeds: [],
}

// Change the tag when Meter's fields change: it declines an older stored value.
const meter = atom({ plugin: 'turn-meter', key: 'meter' } as const, EMPTY, {
  shape: 'meter-3',
})
const isHidden = atom({ plugin: 'turn-meter', key: 'isHidden' } as const, false)

export function usd(value: number | null): string {
  if (value === null) return '$0.00'

  return value < 10 ? `$${value.toFixed(2)}` : `$${value.toFixed(1)}`
}

/**
 * The meter as it stands, or all zeros where the session's figures count from
 * a later start than the meter's: after /clear, which starts them over.
 */
function fresh(m: Meter, startedAt: number): Meter {
  return m.startedAt === startedAt ? m : { ...EMPTY, startedAt }
}

export const register: Register = on => {
  // One turn's figures; they start over at a reload, which only skews that turn.
  let turnStartUsd: number | null = null
  let outTokens = 0
  let streamMs = 0

  on('session.start', async ($, e, next) => {
    const started = await next(e)

    await $.command.register({
      name: 'meter',
      description: 'Show or hide the turn meter band',
    })

    const usage = await $.session.usage()
    await update($, meter, m => {
      const f = fresh(m, usage.startedAt)

      return {
        ...f,
        sessionUsd: usage.cost?.usd ?? f.sessionUsd,
        contextPct: usage.context.percent ?? f.contextPct,
      }
    })

    return started
  })

  on('command.run', { command: 'meter' }, async $ => {
    const hidden = await update($, isHidden, h => !h)

    return { text: hidden ? 'Turn meter hidden.' : 'Turn meter shown.' }
  })

  on('turn.start', async ($, e, next) => {
    if (e.agentId !== undefined) return next(e)

    const usage = await $.session.usage()
    turnStartUsd = usage.cost?.usd ?? null
    outTokens = 0
    streamMs = 0
    await update($, meter, m => {
      const f = fresh(m, usage.startedAt)

      return { ...f, turn: f.turn + 1 }
    })

    return next(e)
  })

  // Times each model response from its first streamed piece to its end.
  on('turn.step', async function* ($, e, next) {
    if (e.agentId !== undefined) return yield* next(e)

    const stream = next(e)
    let firstAt: number | null = null
    for await (const chunk of stream) {
      if (firstAt === null && chunk.kind !== 'engine') {
        firstAt = await $.clock.now()
      }
      yield chunk
    }
    const result = await stream.result

    if (result.usage !== null && firstAt !== null) {
      outTokens += result.usage.output_tokens
      streamMs += (await $.clock.now()) - firstAt
    }

    return result
  })

  on('turn.complete', async ($, e, next) => {
    const done = await next(e)
    if (e.agentId !== undefined) return done

    const usage = await $.session.usage()
    const sessionUsd = usage.cost?.usd ?? null
    const turnUsd =
      sessionUsd !== null && turnStartUsd !== null ? sessionUsd - turnStartUsd : null
    const tokPerSec = streamMs > 0 ? outTokens / (streamMs / 1000) : null

    await update($, meter, m => ({
      ...m,
      sessionUsd,
      turnUsd,
      tokPerSec: tokPerSec ?? m.tokPerSec,
      speeds: tokPerSec === null ? m.speeds : [...m.speeds, tokPerSec].slice(-SPARK_POINTS),
      contextPct: usage.context.percent ?? m.contextPct,
    }))

    return done
  })

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    const m = await read($, meter)
    // Shown from load on; a value with no reading yet shows as zero.
    if (e.props.hasSurvey || (await read($, isHidden))) {
      return next(e)
    }

    const ui = $.ui.resolve(e)
    const { Box, Button, Text } = ui
    const Svg = 'Svg' in ui ? ui.Svg : null

    const pct = m.contextPct
    const ctxLevel: Level = pct === null ? 'ok' : pct >= 95 ? 'bad' : pct >= 80 ? 'warn' : 'ok'
    const ctxFrac = clamp01((pct ?? 0) / 100)

    const text = (s: string, color: Color = 'text', weight: Weight = 'semibold') => (
      <Text tabular weight={weight} color={color} wrap="truncate-end">
        {s}
      </Text>
    )
    // Drawn marks are SVGs; the terminal, which has none, gets glyphs.
    const rule = () =>
      Svg ? <Svg source={DIVIDER_SVG} alt="separator" width={2} height={16} /> : <Text color="inactive">│</Text>
    const slash = () =>
      Svg ? <Svg source={SLASH_SVG} alt="of" width={8} height={14} /> : <Text color="inactive">/</Text>
    const icon = (source: string, glyph: string, alt: string) =>
      Svg ? <Svg source={source} alt={alt} width={16} height={16} /> : <Text color="inactive">{glyph}</Text>

    // A block is a hover group: the pointer on it reveals its hint at the right
    // end of the band. A floating card would be cut off by the one-row band.
    const block = (id: TipId, ...children: RenderChildren[]) => (
      <Box key={id} flexDirection="row" gap="sm" alignItems="center" flexShrink={0} hover={{ scope: `tip-${id}` }}>
        {children}
      </Box>
    )
    const hint = (id: TipId) => (
      <Box key={`hint-${id}`} display="none" flexShrink={0} hover={{ scope: `tip-${id}`, display: 'flex' }}>
        <Text color="inactive" italic wrap="truncate-end">
          {TIPS[id]}
        </Text>
      </Box>
    )

    // The trend line only means something once there are two turns to compare.
    const spark =
      m.speeds.length < 2
        ? null
        : Svg ? (
            <Svg source={sparkSvg(m.speeds)} alt="Output speed of recent turns" width={32} height={12} />
          ) : (
            <Text color={GLYPH_COLOR.ok}>{sparkText(m.speeds)}</Text>
          )

    // The context line has a fixed width, so the band keeps the same shape at
    // any window size.
    const line = Svg ? (
      <Svg
        source={lineSvg(ctxFrac, ctxLevel)}
        alt={`Context window ${Math.round(ctxFrac * 100)}% full`}
        width={LINE_PX}
        height={8}
      />
    ) : (
      <Text>
        <Text color={GLYPH_COLOR[ctxLevel]}>{'━'.repeat(lineCells(ctxFrac))}</Text>
        <Text color="inactive">{'─'.repeat(LINE_CELLS - lineCells(ctxFrac))}</Text>
      </Text>
    )

    // The order follows a turn: which turn, how fast it wrote, what it cost,
    // and how full that left the context.
    return (
      <Box flexDirection="row" alignItems="center" gap="md" paddingX="sm">
        {block('turn', icon(ICON_TURN, '↻', TIPS.turn), text(String(m.turn)))}
        {rule()}
        {block(
          'speed',
          icon(ICON_SPEED, '⚡︎', TIPS.speed),
          text(`${Math.round(m.tokPerSec ?? 0)} tok/s`),
          spark,
        )}
        {rule()}
        {block(
          'cost',
          icon(ICON_COST, '$', TIPS.cost),
          text(usd(m.turnUsd)),
          slash(),
          text(usd(m.sessionUsd), 'text', 'regular'),
        )}
        {rule()}
        {block(
          'context',
          icon(ICON_CONTEXT, '≡', TIPS.context),
          line,
          text(`${Math.round(pct ?? 0)}%`, TEXT_COLOR[ctxLevel]),
        )}
        {/* Free space sits here, so the hints and the ✕ stay at the right end. */}
        <Box flexGrow={1} flexShrink={1} />
        {hint('turn')}
        {hint('speed')}
        {hint('cost')}
        {hint('context')}
        <Button key="hide" label="✕" plain dimColor onPress={() => update($, isHidden, () => true)} />
      </Box>
    )
  })
}

type TipId = 'turn' | 'speed' | 'cost' | 'context'

const TIPS: Record<TipId, string> = {
  turn: 'Turn number in this session',
  speed: 'Output speed of the last turn, with the trend of recent turns',
  cost: 'Estimated cost: this turn / whole session (not your bill)',
  context: 'Context window used',
}

type Level = 'ok' | 'warn' | 'bad'
type Weight = 'regular' | 'medium' | 'semibold'

const SPARK_POINTS = 12
const LINE_CELLS = 16
const LINE_PX = 140
const TEXT_COLOR = { ok: 'text', warn: 'warning', bad: 'error' } as const
const GLYPH_COLOR = { ok: 'claude', warn: 'warning', bad: 'error' } as const

const clamp01 = (x: number) => Math.max(0, Math.min(1, x))
const lineCells = (frac: number) => Math.round(clamp01(frac) * LINE_CELLS)

// "Clay": a terracotta accent on a warm cream track, in a light and a dark
// version. An SVG cannot read the app's theme keys, but on the desktop it is
// drawn in the mode the app shows, so each one carries both palettes and lets
// `prefers-color-scheme` pick.
const PALETTE =
  '<style>' +
  '.tr{stroke:#ecdcd2}.trf{fill:#ecdcd2}' +
  '.ok{stroke:#d97757}.okf{fill:#d97757}' +
  '.warn{stroke:#c98a12}.bad{stroke:#c73a3a}' +
  '@media (prefers-color-scheme: dark){' +
  '.tr{stroke:#4d3f39}.trf{fill:#4d3f39}' +
  '.ok{stroke:#e5896a}.okf{fill:#e5896a}' +
  '.warn{stroke:#e3b341}.bad{stroke:#f47067}' +
  '}' +
  '</style>'

// Line icons in the theme's muted ink; both modes, like the gauges.
const INK = '<style>.i{stroke:#8c7b72}@media (prefers-color-scheme: dark){.i{stroke:#bfaea5}}</style>'
const lineIcon = (body: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="none" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">${INK}${body}</svg>`

/** A soft vertical divider between blocks, fading at both ends. */
const DIVIDER_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 2 16">' +
  '<style>.d{stop-color:#cdbab0}@media (prefers-color-scheme: dark){.d{stop-color:#6e5d55}}</style>' +
  '<defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1">' +
  '<stop class="d" offset="0" stop-opacity="0"/><stop class="d" offset="0.25"/>' +
  '<stop class="d" offset="0.75"/><stop class="d" offset="1" stop-opacity="0"/>' +
  '</linearGradient></defs><rect x="0.5" width="1" height="16" fill="url(#g)"/></svg>'

/** A thin slanted stroke between the turn's cost and the session's. */
const SLASH_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 8 14" fill="none" stroke-width="1.3" stroke-linecap="round">${INK}<path class="i" d="M6 2.5 2 11.5"/></svg>`

/** A looping arrow: one more turn around. */
const ICON_TURN = lineIcon('<path class="i" d="M15.6 10a5.6 5.6 0 1 1-1.9-4.2"/><path class="i" d="M14.4 2.6v3.6h-3.6"/>')
/** A lightning bolt. */
const ICON_SPEED = lineIcon('<path class="i" d="M11.2 2.5 5.2 11h4.4l-1 6.5 6.2-8.6h-4.5z"/>')
/** A small stack of coins. */
const ICON_COST = lineIcon(
  '<ellipse class="i" cx="10" cy="5.8" rx="5.2" ry="2.3"/>' +
    '<path class="i" d="M4.8 5.8v4c0 1.3 2.3 2.3 5.2 2.3s5.2-1 5.2-2.3v-4"/>' +
    '<path class="i" d="M4.8 9.8v4c0 1.3 2.3 2.3 5.2 2.3s5.2-1 5.2-2.3v-4"/>',
)
/** Lines of text in a circle: what the context window holds. */
const ICON_CONTEXT = lineIcon(
  '<circle class="i" cx="10" cy="10" r="7.6"/>' + '<path class="i" d="M6.7 7.4h6.6M6.7 10h6.6M6.7 12.6h3.9"/>',
)

/** The context line: a rounded track with `frac` of it filled in the level's color. */
export function lineSvg(frac: number, lvl: Level): string {
  const x0 = 4
  const x1 = LINE_PX - 4
  const end = (x0 + clamp01(frac) * (x1 - x0)).toFixed(1)
  const fill = frac > 0 ? `<line class="${lvl}" x1="${x0}" y1="4" x2="${end}" y2="4"/>` : ''

  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${LINE_PX} 8" fill="none" stroke-width="6" stroke-linecap="round">` +
    `${PALETTE}<line class="tr" x1="${x0}" y1="4" x2="${x1}" y2="4"/>${fill}</svg>`
  )
}

/** A small line chart of recent turns' speed, the newest point marked. */
export function sparkSvg(values: readonly number[]): string {
  const w = 36
  const h = 14
  const head = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" fill="none" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${PALETTE}`
  if (values.length < 2) {
    return `${head}<path class="tr" d="M2 ${h / 2}H${w - 2}"/><circle class="okf" cx="${w - 2.5}" cy="${h / 2}" r="1.8"/></svg>`
  }
  const pts = values.map((v, i): [number, number] => [
    2 + (i * (w - 4.5)) / (values.length - 1),
    h - 2.5 - scale(values, v) * (h - 5),
  ])
  const line = pts.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ')
  const [lx, ly] = pts[pts.length - 1]!
  const area = `M2,${h} L${line.replace(/ /g, ' L')} L${lx.toFixed(1)},${h} Z`

  return (
    `${head}<path class="okf" fill-opacity="0.15" d="${area}"/>` +
    `<polyline class="ok" points="${line}"/><circle class="okf" cx="${lx.toFixed(1)}" cy="${ly.toFixed(1)}" r="1.8"/></svg>`
  )
}

export function sparkText(values: readonly number[]): string {
  const bars = '▁▂▃▄▅▆▇█'
  if (values.length === 0) return '▁'
  const last = values.slice(-8)

  return last.map(v => bars[Math.min(7, Math.round(scale(last, v) * 7))]).join('')
}

/** Where `v` sits between the lowest and highest of `values`, 0 to 1; 0.5 when they are all equal. */
function scale(values: readonly number[], v: number): number {
  const lo = Math.min(...values)
  const hi = Math.max(...values)

  return hi > lo ? (v - lo) / (hi - lo) : 0.5
}

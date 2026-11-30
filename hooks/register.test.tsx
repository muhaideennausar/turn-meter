import { expect, mock, test } from 'claude-code/testing'

import { lineSvg, sparkSvg, sparkText, TERM, tierFor, usd } from './register'

const BAND = {
  plugin: 'turn-meter',
  component: 'AbovePrompt',
  props: {
    hasSurvey: false,
    isCollapsed: false,
    isWorking: false,
    maxRows: 10,
    bodyColumns: 120,
    scroll: { offset: 0, bodyRows: 10 },
    view: {},
  },
} as const

test('formatting helpers', () => {
  expect(usd(0.974)).toBe('$0.97')
  expect(usd(12.34)).toBe('$12.3')
  expect(usd(null)).toBe('$0.00')
})

test('a new session shows zeros', async ($, on) => {
  on('ui.render', ($, e) => {
    const { Text } = $.ui.resolve(e)

    return <Text>engine</Text>
  })

  for (const surface of ['terminal', 'desktop'] as const) {
    const ui = await $.ui.mount({ ...BAND, surface })
    expect((await ui.find({ type: 'Text', text: /^Context window used$/ }))?.text).toBe('Context window used')
    expect((await ui.find({ type: 'Text', text: /cache/i })) ?? null).toBe(null)
    expect((await ui.find({ type: 'Text', text: /^0$/ }))?.text).toBe('0')
    expect((await ui.find({ type: 'Text', text: /^0 tok\/s$/ }))?.text).toBe('0 tok/s')
    expect((await ui.find({ type: 'Text', text: /^0%$/ }))?.text).toBe('0%')
    await ui.unmount()
  }
})

test('the band shows the turn, cost and context after a turn', async ($, on) => {
  let usd = 0.5
  on('session.usage', () => ({
    value: { startedAt: 0, context: { window: 200000, tokens: 22000, percent: 11 }, rateLimits: [], cost: { usd } },
  }))
  on('turn.start', (_, e) => ({ turnId: e.turnId }))
  on('turn.complete', () => ({ text: '' }))

  await $.turn.start({ text: 'hi', turnId: 't1' })
  usd = 1.47
  await $.turn.complete({ answer: '', durationMs: 1000, isAborted: false, turnId: 't1', reason: 'completed' } as never)

  for (const surface of ['terminal', 'desktop'] as const) {
    const ui = await $.ui.mount({ ...BAND, surface })
    expect((await ui.find({ type: 'Text', text: /^1$/ }))?.text).toBe('1')
    expect((await ui.find({ type: 'Text', text: /^\$0\.97$/ }))?.text).toBe('$0.97')
    expect((await ui.find({ type: 'Text', text: /^\$1\.47$/ }))?.text).toBe('$1.47')
    expect((await ui.find({ type: 'Text', text: /^11%$/ }))?.text).toBe('11%')
    await ui.unmount()
  }

  // The band has no hide button of its own (Claude Code draws a [-]); /meter hides it.
  const ui = await $.ui.mount({ ...BAND, surface: 'terminal' })
  expect((await ui.find({ type: 'Button' })) ?? null).toBe(null)
  await ui.unmount()
  await $.command.run({ command: 'meter' } as never)
  const hidden = await $.ui.mount({ ...BAND, surface: 'terminal' })
  expect((await hidden.find({ type: 'Text', text: /^\$0\.97$/ })) ?? null).toBe(null)
  await hidden.unmount()
})

test('context line and sparkline', () => {
  expect(lineSvg(0, 'ok')).not.toContain('class="ok"')
  expect(lineSvg(0.5, 'warn')).toContain('x2="70.0"')
  expect(lineSvg(1, 'bad')).toContain('class="bad"')
  expect(lineSvg(0.3, 'ok')).toContain('viewBox="0 0 140 8"')
  expect(sparkText([])).toBe('▁')
  expect(sparkText([10, 20, 40, 80])).toBe('▁▂▄█')
  expect(sparkSvg([1])).toContain('<path class="tr"')
  expect(sparkSvg([50, 100, 75])).toContain('<polyline')
})

test('figures start over when the session does (/clear)', async ($, on) => {
  let startedAt = 100
  on('session.usage', () => ({
    value: { startedAt, context: { window: 200000, tokens: 0, percent: 5 }, rateLimits: [], cost: { usd: 0 } },
  }))
  on('turn.start', (_, e) => ({ turnId: e.turnId }))
  on('turn.complete', () => ({ text: '' }))

  await $.turn.start({ text: 'a', turnId: 't1' })
  await $.turn.complete({ answer: '', durationMs: 1, isAborted: false, turnId: 't1', reason: 'completed' } as never)
  await $.turn.start({ text: 'b', turnId: 't2' })
  await $.turn.complete({ answer: '', durationMs: 1, isAborted: false, turnId: 't2', reason: 'completed' } as never)

  let ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  expect((await ui.find({ type: 'Text', text: /^2$/ }))?.text).toBe('2')
  await ui.unmount()

  startedAt = 200
  await $.turn.start({ text: 'c', turnId: 't3' })
  ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  expect((await ui.find({ type: 'Text', text: /^1$/ }))?.text).toBe('1')
  await ui.unmount()
})

test('the terminal band sits in a box and reads on any background', async ($, on) => {
  on('session.usage', () => ({
    value: { startedAt: 0, context: { window: 200000, tokens: 180000, percent: 90 }, rateLimits: [], cost: { usd: 0.2 } },
  }))
  on('turn.start', (_, e) => ({ turnId: e.turnId }))
  on('turn.complete', () => ({ text: '' }))
  await $.turn.start({ text: 'hi', turnId: 't1' })
  await $.turn.complete({ answer: '', durationMs: 1, isAborted: false, turnId: 't1', reason: 'completed' } as never)

  const ui = await $.ui.mount({ ...BAND, surface: 'terminal' })
  const boxes = await ui.findAll({ type: 'Box' })
  const frame = boxes.find(b => b.props.borderStyle === 'round')
  expect(frame?.props.borderColor).toBe(TERM.accent)
  expect(frame?.props.width).toBe(120)

  // No run leans on the theme's text or inactive ink, which a light theme
  // paints black on a dark window.
  for (const t of await ui.findAll({ type: 'Text' })) {
    expect(t.props.color === 'text' || t.props.color === 'inactive').toBe(false)
  }
  expect((await ui.find({ type: 'Text', text: /^90%$/ }))?.props.color).toBe(TERM.warn)
  expect((await ui.find({ type: 'Text', text: /^turn$/ }))?.text).toBe('turn')
  await ui.unmount()
})

test('the terminal band narrows with the window', async $ => {
  expect(tierFor(140)).toBe('full')
  expect(tierFor(100)).toBe('full')
  expect(tierFor(80)).toBe('short')
  expect(tierFor(60)).toBe('compact')

  let ui = await $.ui.mount({ ...BAND, props: { ...BAND.props, bodyColumns: 80 }, surface: 'terminal' })
  expect((await ui.find({ type: 'Text', text: /^turn$/ })) ?? null).toBe(null)
  expect((await ui.find({ type: 'Text', text: /^0 tok\/s$/ }))?.text).toBe('0 tok/s')
  expect((await ui.find({ type: 'Text', text: /^─{8}$/ }))?.text).toBe('─'.repeat(8))
  await ui.unmount()

  ui = await $.ui.mount({ ...BAND, props: { ...BAND.props, bodyColumns: 60 }, surface: 'terminal' })
  expect((await ui.find({ type: 'Text', text: /^0 t\/s$/ }))?.text).toBe('0 t/s')
  expect((await ui.find({ type: 'Text', text: /─/ })) ?? null).toBe(null)
  expect((await ui.find({ type: 'Text', text: /^Context window used$/ })) ?? null).toBe(null)
  expect((await ui.find({ type: 'Text', text: /^0%$/ }))?.text).toBe('0%')
  await ui.unmount()
})

test('turn, speed and context move during the turn, cost at its end', async ($, on) => {
  const clock = mock.clock(on, { now: 1000 })
  let percent = 10
  let usd = 0
  on('session.usage', () => ({
    value: { startedAt: 0, context: { window: 200000, tokens: 0, percent }, rateLimits: [], cost: { usd } },
  }))
  on('turn.start', (_, e) => ({ turnId: e.turnId }))
  on('turn.complete', () => ({ text: '' }))
  on('turn.step', async function* (_, e) {
    yield { kind: 'text', index: 0, text: 'x'.repeat(400) }
    await clock.advance(1000)
    yield { kind: 'text', index: 0, text: 'x'.repeat(400) }
    yield { kind: 'text', index: 0, text: '' }
    percent = 30
    usd = 0.4
    return { turnId: e.turnId, index: e.index, answer: '', toolUses: [], stopReason: 'end_turn', usage: { output_tokens: 300 } } as never
  })
  const speed = async (re: RegExp) => {
    const ui = await $.ui.mount({ ...BAND, surface: 'terminal' })
    const t = await ui.find({ type: 'Text', text: re })
    await ui.unmount()
    return t?.text
  }

  await $.turn.start({ text: 'hi', turnId: 't1' })
  expect(await speed(/^1$/)).toBe('1')

  // Live: 800 characters, about 200 tokens, in one second.
  const stream = $.turn.step({ turnId: 't1', index: 0, model: 'm', messageCount: 1 })
  let n = 0
  for await (const _ of stream) {
    if (++n === 3) expect(await speed(/^200 tok\/s$/)).toBe('200 tok/s')
  }
  await stream.result

  // The response's end: the API's count, and the context before the turn ends.
  expect(await speed(/^300 tok\/s$/)).toBe('300 tok/s')
  expect(await speed(/^30%$/)).toBe('30%')
  expect(await speed(/^\$0\.40$/)).toBe(undefined)

  await $.turn.complete({ answer: '', durationMs: 1, isAborted: false, turnId: 't1', reason: 'completed' } as never)
  expect(await speed(/^\$0\.40$/)).toBe('$0.40')
})

test('a reopened chat picks up where it left off', async ($, on) => {
  const store = new Map<string, unknown>([
    ['session:500', { turn: 4, tokPerSec: 90, turnUsd: 0.1, sessionUsd: 2.5, contextPct: 40, speeds: [80, 90], startedAt: 500 }],
  ])
  on('store.get', (_, e) => ({ value: store.get(e.key) }))
  on('store.set', (_, e) => (store.set(e.key, e.value), { value: undefined }) as never)
  on('store.delete', (_, e) => (store.delete(e.key), { value: undefined }) as never)
  let usd = 0
  on('session.usage', () => ({
    value: { startedAt: 500, context: { window: 200000, tokens: 0, percent: 41 }, rateLimits: [], cost: { usd } },
  }))
  on('session.turns', () => ({ value: 6 }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('command.register', () => ({ value: {} }) as never)
  on('turn.start', (_, e) => ({ turnId: e.turnId }))
  on('turn.complete', () => ({ text: '' }))
  const shows = async (re: RegExp) => {
    const ui = await $.ui.mount({ ...BAND, surface: 'terminal' })
    const t = await ui.find({ type: 'Text', text: re })
    await ui.unmount()
    return t?.text
  }

  await $.session.start({ cwd: '/p', surface: 'terminal', isInteractive: true })
  // Six prompts in the transcript beat the four saved; the cost carries over.
  expect(await shows(/^6$/)).toBe('6')
  expect(await shows(/^\$2\.50$/)).toBe('$2.50')
  expect(await shows(/^41%$/)).toBe('41%')
  expect(await shows(/^90 tok\/s$/)).toBe('90 tok/s')

  await $.turn.start({ text: 'again', turnId: 't7' })
  usd = 0.3
  await $.turn.complete({ answer: '', durationMs: 1, isAborted: false, turnId: 't7', reason: 'completed' } as never)
  expect(await shows(/^7$/)).toBe('7')
  expect(await shows(/^\$0\.30$/)).toBe('$0.30')
  expect(await shows(/^\$2\.80$/)).toBe('$2.80')
  const saved = store.get('session:500') as { turn: number; sessionUsd: number }
  expect(saved.turn).toBe(7)
  expect(Math.round(saved.sessionUsd * 100)).toBe(280)
  expect(store.get('recent')).toEqual(['session:500'])
})

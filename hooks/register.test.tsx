import { expect, test } from 'claude-code/testing'

import { lineSvg, sparkSvg, sparkText, usd } from './register'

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

  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  await ui.press({ key: 'hide' })
  expect((await ui.find({ type: 'Text', text: /^\$0\.97$/ })) ?? null).toBe(null)
  await ui.unmount()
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

import { expect, test, type Page } from '@playwright/test'
import { expectNoErrors, openScenario, press, settle, watchErrors } from './harness.js'

// A step without an action (Undo, another player's Undo, a history step) must finish its motion
// within 0.2 s. Each AnimationContext the presenter makes records when its motion ends.

// `fades` holds the opacity each of the step's tweens ends at: 0 pulls an arrow out, 1 drops one in.
type Step = { kind: string; action: string; end: number; fades: number[] }

declare global {
    interface Window {
        steps: Step[]
    }
}

const ACTIONLESS_BUDGET = 0.2

test.beforeEach(({ page }) => watchErrors(page))
test.afterEach(({ page }) => expectNoErrors(page))

async function timeSteps(page: Page) {
    await page.evaluate(() => {
        window.steps = []
        // The presenter is the session's own; the spec reaches in to time each step.
        const presenter = Reflect.get(window.amazonsSession, 'presenter')
        const deps = Reflect.get(presenter, 'deps')
        const create = deps.createAnimationContext
        deps.createAnimationContext = () => {
            const context = create()
            const step: Step = { kind: '', action: '', end: 0, fades: [] }
            window.steps.push(step)
            const play = context.play.bind(context)
            context.play = async () => {
                const children: { startTime(): number; duration(): number }[] =
                    context.actionTimeline.getChildren(false)
                step.end = Math.max(0, ...children.map((c) => c.startTime() + c.duration()))
                const tweens: { vars: { opacity?: number } }[] = context.actionTimeline.getChildren(
                    true,
                    true,
                    false
                )
                step.fades = tweens.flatMap(({ vars }) =>
                    vars.opacity === undefined ? [] : [vars.opacity]
                )
                return play()
            }
            context.step = step
            return context
        }
        window.amazonsSession.addGameStateChangeListener(
            async ({ kind, action, animationContext }) => {
                const step: Step = Reflect.get(animationContext, 'step')
                step.kind = kind
                step.action = action?.type ?? '-'
            }
        )
    })
}

async function act(page: Page, run: () => unknown) {
    await page.evaluate(run)
    await settle(page)
}

async function expectActionlessWithinBudget(page: Page) {
    const steps = await page.evaluate(() => window.steps)
    const actionless = steps.filter((step) => step.action === '-' && step.kind !== '')
    expect(actionless.length).toBeGreaterThan(0)
    for (const step of actionless) {
        expect(step.end, `${step.kind} step`).toBeLessThanOrEqual(ACTIONLESS_BUDGET)
    }
}

test('your own Undo of a shot and of a move', async ({ page }) => {
    await openScenario(page, 'Swap or move')
    await press(page, 'amazon D10')
    await press(page, 'move to D8')
    await settle(page)
    await press(page, 'shoot at B6')
    await settle(page)
    await timeSteps(page)
    await act(page, () => window.amazonsSession.undo())
    await act(page, () => window.amazonsSession.undo())
    await expectActionlessWithinBudget(page)
})

test("another player's Undo of a shot", async ({ page }) => {
    await openScenario(page, 'Swap or move')
    await press(page, 'amazon D10')
    await press(page, 'move to D8')
    await settle(page)
    await press(page, 'shoot at B6')
    await settle(page)
    await timeSteps(page)
    // As another client sees an Undo: no move of this session's is being taken back.
    await page.evaluate(() => {
        window.amazonsSession.willUndo = () => {}
    })
    await act(page, () => window.amazonsSession.undo())
    await expectActionlessWithinBudget(page)
})

test('history steps back and forward, and jumps to either end', async ({ page }) => {
    await openScenario(page, 'Swap or move')
    await press(page, 'amazon D10')
    await press(page, 'move to D8')
    await settle(page)
    await press(page, 'shoot at B6')
    await settle(page)
    await timeSteps(page)
    await act(page, () => window.amazonsSession.history.goToPreviousAction())
    await act(page, () => window.amazonsSession.history.goToNextAction())
    await act(page, () => window.amazonsSession.history.goToBeginning())
    await act(page, () => window.amazonsSession.history.goToEnd())
    await expectActionlessWithinBudget(page)
})

// The exploration's Undo and the shot after it put arrow 1 on another square than the game's, so
// leaving the exploration pulls that arrow out and drops the game's in.
test("leaving an exploration whose arrow stands elsewhere pulls it out and drops the game's in", async ({
    page
}) => {
    await openScenario(page, 'Swap or move')
    await press(page, 'amazon D10')
    await press(page, 'move to D8')
    await settle(page)
    await press(page, 'shoot at B6')
    await settle(page)
    await act(page, () => window.amazonsSession.startExploring())
    await act(page, () => window.amazonsSession.undo())
    await press(page, 'shoot at E7')
    await settle(page)
    await timeSteps(page)
    await act(page, () => window.amazonsSession.explorations.endExploring())
    expect(await page.evaluate(() => window.amazonsSession.isExploring)).toBe(false)
    const steps = await page.evaluate(() => window.steps)
    const leaving = steps.filter((step) => step.action === '-' && step.kind !== '')
    expect(leaving).toHaveLength(1)
    const [{ end, fades }] = leaving
    expect(end).toBeGreaterThan(0)
    expect(end).toBeLessThanOrEqual(ACTIONLESS_BUDGET)
    expect(fades, 'an arrow is pulled out').toContain(0)
    expect(fades, 'an arrow drops in').toContain(1)
})

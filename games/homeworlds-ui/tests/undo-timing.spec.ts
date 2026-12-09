import { expect, test, type Page } from '@playwright/test'
import {
    actionCount,
    expectNoErrors,
    openScenario,
    power,
    press,
    settle,
    watchErrors
} from './harness.js'

// A step without an action (Undo, another player's Undo, a history step) must finish its motion
// within 0.2 s. Each AnimationContext the presenter makes records when its motion ends.

type Step = { kind: string; action: string; end: number }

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
        const presenter = Reflect.get(window.hwSession, 'presenter')
        const deps = Reflect.get(presenter, 'deps')
        const create = deps.createAnimationContext
        deps.createAnimationContext = () => {
            const context = create()
            const step: Step = { kind: '', action: '', end: 0 }
            window.steps.push(step)
            const play = context.play.bind(context)
            context.play = async () => {
                const children: { startTime(): number; duration(): number }[] =
                    context.actionTimeline.getChildren(false)
                step.end = Math.max(0, ...children.map((c) => c.startTime() + c.duration()))
                return play()
            }
            context.step = step
            return context
        }
        window.hwSession.addGameStateChangeListener(async ({ kind, action, animationContext }) => {
            const step: Step = Reflect.get(animationContext, 'step')
            step.kind = kind
            step.action = action?.type ?? '-'
        })
    })
}

async function run(page: Page, step: () => unknown) {
    await page.evaluate(step)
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

// Each action, committed by taps as a player makes it.
const ACTIONS: { name: string; scenario: string; commit: (page: Page) => Promise<unknown> }[] = [
    {
        name: 'a discovery',
        scenario: 'Every power',
        commit: async (page) => {
            await press(page, 'Ship Large green')
            await power(page, 'Move')
            await press(page, /^Bank Large /)
        }
    },
    {
        name: 'a move',
        scenario: 'Middle game',
        commit: async (page) => {
            await press(page, 'Ship Large blue')
            await power(page, 'Move')
            await press(page, /^Move to system /)
        }
    },
    {
        name: 'a capture',
        scenario: 'Every power',
        commit: async (page) => {
            await press(page, 'Ship Large green')
            await power(page, 'Capture')
            await press(page, /^Capture /)
        }
    },
    {
        name: 'a build',
        scenario: 'Every power',
        commit: async (page) => {
            await press(page, 'Ship Large green')
            await power(page, 'Build')
        }
    },
    {
        name: 'a trade',
        scenario: 'Every power',
        commit: async (page) => {
            await press(page, 'Ship Large green')
            await power(page, 'Trade')
            await press(page, 'Bank Large red')
        }
    },
    {
        name: 'a sacrifice',
        scenario: 'Every power',
        commit: async (page) => {
            await press(page, 'Ship Large green')
            await power(page, 'Sacrifice')
        }
    },
    {
        name: 'a catastrophe',
        scenario: 'Catastrophe',
        commit: (page) => press(page, /^Blow up green in system /)
    }
]

async function commit(page: Page, action: (typeof ACTIONS)[number]) {
    await openScenario(page, action.scenario)
    await action.commit(page)
    await expect.poll(() => actionCount(page)).toBe(1)
    await settle(page)
}

for (const action of ACTIONS) {
    test(`your own Undo of ${action.name}`, async ({ page }) => {
        await commit(page, action)
        await timeSteps(page)
        await run(page, () => window.hwSession.undo())
        expect(await actionCount(page)).toBe(0)
        await expectActionlessWithinBudget(page)
    })

    test(`another player's Undo of ${action.name}`, async ({ page }) => {
        await commit(page, action)
        await timeSteps(page)
        // As another client sees an Undo: no move of this session's is being taken back.
        await page.evaluate(() => {
            window.hwSession.willUndo = () => {}
        })
        await run(page, () => window.hwSession.undo())
        expect(await actionCount(page)).toBe(0)
        await expectActionlessWithinBudget(page)
    })

    test(`history steps across ${action.name}`, async ({ page }) => {
        await commit(page, action)
        await timeSteps(page)
        await run(page, () => window.hwSession.history.goToPreviousAction())
        await run(page, () => window.hwSession.history.goToNextAction())
        await run(page, () => window.hwSession.history.goToBeginning())
        await run(page, () => window.hwSession.history.goToEnd())
        await expectActionlessWithinBudget(page)
    })
}

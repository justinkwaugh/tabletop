import { expect, test, type Page } from '@playwright/test'
import { expectNoErrors, openScenario, press, settle, watchErrors } from './harness.js'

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
        const presenter = Reflect.get(window.takSession, 'presenter')
        const deps = Reflect.get(presenter, 'deps')
        const create = deps.createAnimationContext
        deps.createAnimationContext = () => {
            const context = create()
            const step: Step = { kind: '', action: '', end: 0 }
            window.steps.push(step)
            const play = context.play.bind(context)
            context.play = async () => {
                const children: { startTime(): number; duration(): number }[] = [
                    ...context.actionTimeline.getChildren(false),
                    ...context.finalTimeline.getChildren(false)
                ]
                step.end = Math.max(0, ...children.map((c) => c.startTime() + c.duration()))
                return play()
            }
            context.step = step
            return context
        }
        window.takSession.addGameStateChangeListener(async ({ kind, action, animationContext }) => {
            const step: Step = Reflect.get(animationContext, 'step')
            step.kind = kind
            step.action = action?.type ?? '-'
        })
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

test('your own Undo of a placement', async ({ page }) => {
    await openScenario(page, 'Capstone and walls')
    await press(page, 'place a flat on E1')
    await settle(page)
    await timeSteps(page)
    await act(page, () => window.takSession.undo())
    await expectActionlessWithinBudget(page)
})

test('your own Undo of a move, which comes back lifted', async ({ page }) => {
    await openScenario(page, 'Capstone and walls')
    await press(page, 'lift the stack on C3')
    await press(page, 'drop one on each space up to C1')
    await settle(page)
    await timeSteps(page)
    await act(page, () => window.takSession.undo())
    await expectActionlessWithinBudget(page)
})

test('your own Undo of a capstone flattening a wall', async ({ page }) => {
    await openScenario(page, 'Capstone and walls')
    await press(page, 'lift the stack on C3')
    await press(page, 'carry one fewer from C3')
    await press(page, 'carry one fewer from C3')
    await press(page, 'drop a piece on D3')
    await settle(page)
    await timeSteps(page)
    await act(page, () => window.takSession.undo())
    await expectActionlessWithinBudget(page)
})

test('your own Undo of a move onto a stack past the limit', async ({ page }) => {
    await openScenario(page, 'Tall stacks')
    await page.getByRole('button', { name: 'Stack limit' }).click()
    await settle(page)
    await press(page, 'lift the stack on C3')
    await press(page, 'drop a piece on D3')
    await press(page, 'drop a piece on D3')
    await press(page, 'drop a piece on D3')
    await press(page, 'drop a piece on D3')
    await press(page, 'drop a piece on D3')
    await press(page, 'drop a piece on D3')
    await settle(page)
    expect(await page.evaluate(() => window.takSession.gameState.actionCount)).toBe(1)
    await timeSteps(page)
    await act(page, () => window.takSession.undo())
    await expectActionlessWithinBudget(page)
})

test("another player's Undo of a move", async ({ page }) => {
    await openScenario(page, 'Capstone and walls')
    await press(page, 'lift the stack on C3')
    await press(page, 'drop one on each space up to C1')
    await settle(page)
    await timeSteps(page)
    // As another client sees an Undo: no move of this session's is being taken back.
    await page.evaluate(() => {
        window.takSession.willUndo = () => {}
    })
    await act(page, () => window.takSession.undo())
    await expectActionlessWithinBudget(page)
})

test('Undo of a winning road', async ({ page }) => {
    await openScenario(page, 'Winding road')
    await press(page, 'place a flat on E3')
    await settle(page)
    await timeSteps(page)
    await act(page, () => window.takSession.undo())
    await expectActionlessWithinBudget(page)
})

test('history steps back and forward, and jumps to either end, through the end of a game', async ({
    page
}) => {
    await openScenario(page, 'Spread to win')
    // A stone each, then Alice's winning spread.
    await press(page, 'place a flat on B1')
    await expect.poll(() => page.evaluate(() => window.takSession.gameState.actionCount)).toBe(1)
    await settle(page)
    await press(page, 'place a flat on C1')
    await expect.poll(() => page.evaluate(() => window.takSession.gameState.actionCount)).toBe(2)
    await settle(page)
    await press(page, 'lift the stack on A3')
    await press(page, 'carry one fewer from A3')
    await press(page, 'drop one on each space up to E3')
    await settle(page)
    expect(await page.evaluate(() => window.takSession.gameState.result)).toBeDefined()
    await timeSteps(page)
    await act(page, () => window.takSession.history.goToPreviousAction())
    await act(page, () => window.takSession.history.goToPreviousAction())
    await act(page, () => window.takSession.history.goToNextAction())
    await act(page, () => window.takSession.history.goToNextAction())
    await act(page, () => window.takSession.history.goToBeginning())
    await act(page, () => window.takSession.history.goToEnd())
    await expectActionlessWithinBudget(page)
})

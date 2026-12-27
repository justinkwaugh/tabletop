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
        const presenter = Reflect.get(window.ponteSession, 'presenter')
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
        window.ponteSession.addGameStateChangeListener(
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

// Places a tile on the first square open to the player to move.
async function placeAny(page: Page) {
    await act(page, () => window.ponteSession.placeTile([...window.ponteSession.placeable][0]))
}

async function expectActionlessWithinBudget(page: Page) {
    const steps = await page.evaluate(() => window.steps)
    const actionless = steps.filter((step) => step.action === '-' && step.kind !== '')
    expect(actionless.length).toBeGreaterThan(0)
    for (const step of actionless) {
        expect(step.end, `${step.kind} step`).toBeLessThanOrEqual(ACTIONLESS_BUDGET)
    }
}

test('your own Undo of a scoring tile', async ({ page }) => {
    await openScenario(page, 'Scoring chances')
    await press(page, 'place a tile on E2')
    await settle(page)
    await timeSteps(page)
    await act(page, () => window.ponteSession.undo())
    await expectActionlessWithinBudget(page)
})

test('your own Undo of a scoring bridge', async ({ page }) => {
    await openScenario(page, 'Scoring chances')
    await press(page, 'build a bridge from B4')
    await press(page, 'bridge to D4')
    await settle(page)
    await timeSteps(page)
    await act(page, () => window.ponteSession.undo())
    await expectActionlessWithinBudget(page)
})

test('your own Undo of a swap', async ({ page }) => {
    await openScenario(page, 'Swap')
    await act(page, () => window.ponteSession.swapColors())
    await timeSteps(page)
    await act(page, () => window.ponteSession.undo())
    await expectActionlessWithinBudget(page)
})

test("another player's Undo of a tile", async ({ page }) => {
    await openScenario(page, 'Scoring chances')
    await press(page, 'place a tile on E2')
    await settle(page)
    await timeSteps(page)
    // As another client sees an Undo: no move of this session's is being taken back.
    await page.evaluate(() => {
        window.ponteSession.willUndo = () => {}
    })
    await act(page, () => window.ponteSession.undo())
    await expectActionlessWithinBudget(page)
})

test('history steps back and forward, and jumps to either end, through the end of a game', async ({
    page
}) => {
    await openScenario(page, 'Small board end')
    await act(page, () => window.ponteSession.pass())
    // Bob's last turn: two tiles, which end the game.
    await placeAny(page)
    await placeAny(page)
    expect(await page.evaluate(() => window.ponteSession.gameState.result)).toBeDefined()
    await timeSteps(page)
    await act(page, () => window.ponteSession.history.goToPreviousAction())
    await act(page, () => window.ponteSession.history.goToNextAction())
    await act(page, () => window.ponteSession.history.goToBeginning())
    await act(page, () => window.ponteSession.history.goToEnd())
    await expectActionlessWithinBudget(page)
})

// Whether any tile is drawn rising or sinking while `run`'s step plays.
async function drawsMotion(page: Page, run: () => unknown): Promise<boolean> {
    await page.evaluate(() => {
        const board = document.querySelector('svg.ponte-board')
        if (board === null) throw Error('The board is drawn')
        Reflect.set(window, 'sawMotion', false)
        const watch = new MutationObserver(() => {
            if (board.querySelector('.tile .fall')) Reflect.set(window, 'sawMotion', true)
        })
        watch.observe(board, { childList: true, subtree: true })
        Reflect.set(window, 'motionWatch', watch)
    })
    await act(page, run)
    return page.evaluate(() => {
        Reflect.get(window, 'motionWatch').disconnect()
        return Reflect.get(window, 'sawMotion') as boolean
    })
}

test('a history jump across many tiles shows them at once, and a step moves its tile', async ({
    page
}) => {
    await openScenario(page, 'Scoring chances')
    // Three turns of two tiles each.
    for (let tile = 0; tile < 6; tile++) await placeAny(page)
    await timeSteps(page)
    expect(await drawsMotion(page, () => window.ponteSession.history.goToPreviousAction())).toBe(
        true
    )
    expect(await drawsMotion(page, () => window.ponteSession.history.goToBeginning())).toBe(false)
    expect(await drawsMotion(page, () => window.ponteSession.history.goToEnd())).toBe(false)
    await expectActionlessWithinBudget(page)
})

import { expect, test } from '@playwright/test'
import {
    choices,
    expectNoErrors,
    openScenario,
    pickTool,
    press,
    settle,
    watchErrors
} from './harness.js'

// A view switch (another perspective of the game published at once) cuts short the presentation
// under way. The presenter still steps through the rest of its replay; nothing may animate it.

type Step = { action: string; end: number }

declare global {
    interface Window {
        replay: Step[]
        toggled: { landedIn: number } | undefined
        marksAtSecondStep: string[]
    }
}

// Every kind of choice mark on the board.
const MARKS = 'svg.mx-board :is(.wash, .mark, .walk, .span, .teleport, .mark-band, .chosen)'

function markOpacities(marks: string) {
    return [...document.querySelectorAll(marks)].map((node) => getComputedStyle(node).opacity)
}

test.beforeEach(({ page }) => watchErrors(page))
test.afterEach(({ page }) => expectNoErrors(page))

test('a view switch between two replayed actions drops the second', async ({ page }) => {
    await openScenario(page, 'Ruled out')
    await page.evaluate(() => {
        window.replay = []
        const session = window.mexicaSession
        // The presenter is the session's own; the spec reaches in to see what each step drew.
        const presenter = Reflect.get(session, 'presenter')
        const deps = Reflect.get(presenter, 'deps')
        const create = deps.createAnimationContext
        deps.createAnimationContext = () => {
            const context = create()
            const step: Step = { action: '', end: 0 }
            window.replay.push(step)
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
        let switched = false
        session.addGameStateChangeListener(async ({ action, animationContext }) => {
            const step: Step = Reflect.get(animationContext, 'step')
            step.action = action?.type ?? '-'
            if (switched || action?.type !== 'buildTemple') return
            switched = true
            // Once the temple has landed, between the two steps, while the board is idle: the
            // same position published again, as a change of perspective would. Waiting first
            // puts this after the board's own landing, which it adds once it has drawn.
            await new Promise((resolve) => setTimeout(resolve, 50))
            animationContext.afterAnimations(() => {
                const context = Reflect.get(session, 'gameContext')
                Reflect.get(session, 'replacePrimaryGameContext').call(session, context.clone())
            })
        })
    })

    // A 3-level temple on F1 leaves no district for the display's two 4s, which then break.
    await pickTool(page, '3-level temple (3 AP)')
    const square = (await choices(page)).find((name) => name.startsWith('F1'))
    expect(square).toBeDefined()
    await press(page, square ?? '')
    await settle(page)

    const steps = await page.evaluate(() => window.replay.filter((step) => step.action !== ''))
    expect(steps.map((step) => step.action)).toEqual(['buildTemple', 'removeTokens'])
    expect(steps[0].end).toBeGreaterThan(0)
    // Nothing animates the dropped step: the board, the token flights and the score ticker all
    // leave its context empty.
    expect(steps[1].end).toBe(0)
})

test('marks stay hidden between replayed actions until the new state shows', async ({ page }) => {
    await openScenario(page, 'Ruled out')
    await page.evaluate((marks) => {
        window.marksAtSecondStep = []
        window.mexicaSession.addGameStateChangeListener(async ({ action }) => {
            if (action?.type !== 'removeTokens') return
            window.marksAtSecondStep = [...document.querySelectorAll(marks)].map(
                (node) => getComputedStyle(node).opacity
            )
        })
    }, MARKS)
    await pickTool(page, '3-level temple (3 AP)')
    const square = (await choices(page)).find((name) => name.startsWith('F1'))
    await press(page, square ?? '')
    await settle(page)
    const between = await page.evaluate(() => window.marksAtSecondStep)
    expect(between.length).toBeGreaterThan(0)
    expect(new Set(between)).toEqual(new Set(['0']))
    // The new state's marks show once it is published: its temples are spent, but a bridge
    // can still move.
    await pickTool(page, 'Move a bridge (1 AP)')
    const shown = await page.evaluate(markOpacities, MARKS)
    expect(shown.length).toBeGreaterThan(0)
    expect(new Set(shown)).toEqual(new Set(['1']))
})

test('a view toggle mid-founding lands the board, the masks and the counts at once', async ({
    page
}) => {
    await openScenario(page, 'Founding')
    await page.evaluate(() => {
        window.toggled = undefined
        const session = window.mexicaSession
        session.addGameStateChangeListener(async ({ action }) => {
            if (action?.type !== 'foundDistrict') return
            // Within the founding, once it plays: its token landing, its "+N" rising, the card
            // counting. The presenter waits for its listeners before it plays.
            setTimeout(async () => {
                const start = performance.now()
                session.toggleFlatBoard()
                await session.waitForVisibleTransitionSettled()
                window.toggled = { landedIn: performance.now() - start }
            }, 400)
        })
    })
    await press(page, 'Found the district with this token')
    await press(page, 'D3')
    await expect.poll(() => page.evaluate(() => window.toggled)).toBeDefined()
    await settle(page)
    const landedIn = await page.evaluate(() => window.toggled?.landedIn ?? Infinity)
    expect(landedIn).toBeLessThan(300)
    expect(await page.locator('.flier').count()).toBe(0)
    const scores = await page.evaluate(() =>
        window.mexicaSession.gameState.players.map((player) => String(player.score))
    )
    expect(await page.locator('.score b').allTextContents()).toEqual(expect.arrayContaining(scores))
})

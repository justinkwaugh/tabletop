import type { Page } from '@playwright/test'
import { expect, test } from './errorWatch.js'
import {
    createGame,
    playFromHand,
    playToCards,
    playToHands,
    pressInView,
    settled,
    wholeLog
} from './helpers.js'
import { ActionType, MachineState } from '@tabletop/feudum'
import { realGames } from '@tabletop/feudum/testing'
import { openFixture, ScenarioTable } from './scenarioTable.js'

/** docs/phone-rendering.md: what WebKit pays for on a phone, which the other specs cannot see. */

declare global {
    interface Window {
        feudumListenerLog: string[]
    }
}

const WheelAndTouch = ['wheel', 'mousewheel', 'touchstart', 'touchmove']
const Pointer = ['pointerenter', 'pointerleave', 'pointerover', 'pointerout', 'pointercancel']

async function logListeners(page: Page, types: readonly string[] = WheelAndTouch) {
    await page.addInitScript((types) => {
        const watched = new Set(types)
        const log: string[] = []
        window.feudumListenerLog = log
        const { addEventListener, removeEventListener } = EventTarget.prototype
        EventTarget.prototype.addEventListener = function (
            this: EventTarget,
            type: string,
            ...rest: [EventListenerOrEventListenerObject | null, unknown?]
        ) {
            if (watched.has(type)) log.push(`add ${type}`)
            return addEventListener.call(this, type, ...(rest as [EventListener]))
        }
        EventTarget.prototype.removeEventListener = function (
            this: EventTarget,
            type: string,
            ...rest: [EventListenerOrEventListenerObject | null, unknown?]
        ) {
            if (watched.has(type)) log.push(`remove ${type}`)
            return removeEventListener.call(this, type, ...(rest as [EventListener]))
        }
    }, types)
}

async function animatedProperties(page: Page): Promise<Record<string, string[]>> {
    return page.evaluate(() => {
        const timing = new Set(['offset', 'computedOffset', 'easing', 'composite'])
        const found: Record<string, string[]> = {}
        for (const animation of document.getAnimations()) {
            if (!(animation instanceof CSSAnimation)) continue
            const effect = animation.effect as KeyframeEffect
            // A component's keyframes are named after it: its own name ends the scoped one.
            const name = animation.animationName.split('-').slice(-2).join('-')
            const properties = effect
                .getKeyframes()
                .flatMap((frame) => Object.keys(frame).filter((key) => !timing.has(key)))
            found[name] = [...new Set([...(found[name] ?? []), ...properties])].sort()
        }
        return found
    })
}

test('reading a guild and putting it back adds and removes no wheel or touch listener', async ({
    page
}) => {
    await page.setViewportSize({ width: 1440, height: 900 })
    await logListeners(page)
    await createGame(page)
    await playToCards(page)
    await settled(page)
    await page.evaluate(() => window.feudumListenerLog.splice(0))

    const read = (guild: string) => page.locator(`[data-guild-read="${guild}"]`)
    await pressInView(page, page.locator('[data-board-surface] [data-guild-board="merchant"]'))
    await expect(read('merchant')).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(read('merchant')).toHaveCount(0)
    await pressInView(page, page.locator('[data-board-surface] [data-guild-board="monk"]'))
    await expect(read('monk')).toBeVisible()
    const before = await page.locator('[data-board-surface]').boundingBox()
    await page.mouse.move(8, 400)
    await page.mouse.wheel(0, -400)
    await page.waitForTimeout(400)
    expect(await page.locator('[data-board-surface]').boundingBox()).toEqual(before)
    await read('monk').click()
    await expect(read('monk')).toHaveCount(0)

    expect(await page.evaluate(() => window.feudumListenerLog)).toEqual([])
})

test('a map pick, the panel rows it brings and the hand that comes back add and remove no pointer listener', async ({
    page
}) => {
    await logListeners(page, Pointer)
    await createGame(page)
    await playToCards(page)
    await settled(page)
    await page.evaluate(() => window.feudumListenerLog.splice(0))

    for (const card of ['Move', 'Influence']) {
        const press = page
            .locator(
                `[data-hand-mode="playing"] [data-hand-card] button.face[aria-label^="${card}"]`
            )
            .first()
        if ((await press.count()) === 0) continue
        await press.hover()
        await press.click()
        await settled(page)
        await page.getByRole('button', { name: 'Undo', exact: true }).click()
        await settled(page)
    }
    await expect(page.locator('[data-open-site]').first()).toBeAttached()

    expect(await page.evaluate(() => window.feudumListenerLog)).toEqual([])
})

test('the log filling and a line that joins it add and remove no pointer listener', async ({
    page
}) => {
    test.setTimeout(120_000)
    await logListeners(page, Pointer)
    await openFixture(page, 'log-turn')
    await settled(page)
    await page.evaluate(() => window.feudumListenerLog.splice(0))

    await page.getByRole('tab', { name: 'History' }).click()
    const entries = (await wholeLog(page)).locator('[data-history-entry]')
    const before = await entries.count()
    expect(before).toBeGreaterThan(50)
    await page.evaluate(async (type) => {
        const { host, settled } = window.feudumFixture
        const [seat] = host.state.activePlayerIds
        const hand = host.state.players.find(({ playerId }) => playerId === seat)?.hand ?? []
        await host.send(seat, { type, kind: hand[0] })
        await settled()
    }, ActionType.ForfeitCard)
    await expect(entries).toHaveCount(before + 1)

    expect(await page.evaluate(() => window.feudumListenerLog)).toEqual([])
})

test('a piece enlarged over a long log and put back adds and removes no pointer, wheel or touch listener', async ({
    page
}) => {
    test.setTimeout(120_000)
    await logListeners(page, [...Pointer, ...WheelAndTouch])
    await openFixture(page, 'log-turn')
    await page.getByRole('tab', { name: 'History' }).click()
    const entries = (await wholeLog(page)).locator('[data-history-entry]')
    expect(await entries.count()).toBeGreaterThan(50)
    await settled(page)
    await page.evaluate(() => window.feudumListenerLog.splice(0))

    await page.locator('[data-hand-card] [data-enlarge]').first().click()
    const layer = page.locator('[data-table-layer="enlarged"]')
    await expect(layer).toBeVisible()
    await settled(page)
    await layer.locator('[data-enlarged]').click()
    await expect(layer).toHaveCount(0)
    await settled(page)

    expect(await page.evaluate(() => window.feudumListenerLog)).toEqual([])
})

test('the desk resizing from a tall to a short room adds and removes no wheel listener', async ({
    page
}) => {
    await page.setViewportSize({ width: 1850, height: 880 })
    await logListeners(page)
    await createGame(page)
    await playToCards(page)
    await settled(page)
    await page.evaluate(() => window.feudumListenerLog.splice(0))

    await page.setViewportSize({ width: 1280, height: 800 })
    await settled(page)
    await page.setViewportSize({ width: 1850, height: 880 })
    await settled(page)
    await expect(page.locator('[data-board-surface] [data-guild-board]')).toHaveCount(6)

    expect(await page.evaluate(() => window.feudumListenerLog)).toEqual([])
})

test('docs/phone-rendering.md the own plate’s pieces cast their shadows as shapes, with no filter', async ({
    page
}) => {
    await openFixture(page, 'plate-five')
    await settled(page)
    const pictures = page.locator('[data-own-plate] [data-plate-piece]')
    expect(await pictures.count()).toBeGreaterThanOrEqual(9)
    const drawn = await pictures.evaluateAll((all) =>
        all.map((picture) => ({
            filters: [picture, ...picture.querySelectorAll('*')].filter(
                (element) => getComputedStyle(element).filter !== 'none'
            ).length,
            shadowFirst: picture.firstElementChild?.matches('[data-soft-shadow]')
        }))
    )
    expect(drawn).toEqual(drawn.map(() => ({ filters: 0, shadowFirst: true })))
})

function translucent(page: Page) {
    return page.locator('[data-board-surface]').evaluate((svg) =>
        [...svg.querySelectorAll('*')].flatMap((element) => {
            if (!(element instanceof SVGGraphicsElement)) return []
            const opacity = Number(getComputedStyle(element).opacity)
            if (opacity >= 1) return []
            const { width, height } = element.getBBox()
            const pieces = element.querySelectorAll('[data-world]').length
            return [{ tag: element.tagName, opacity, width, height, pieces }]
        })
    )
}

/** A location disc's frame, or a region's stack of tiles. */
const LargestPiece = 100

type Dimmed = Awaited<ReturnType<typeof translucent>>[number]

/** docs/phone-rendering.md, Effects stay piece-sized */
function largerThanAPiece(dims: readonly Dimmed[]): Dimmed[] {
    return dims.filter(
        ({ width, height, pieces }) => pieces > 1 || width > LargestPiece || height > LargestPiece
    )
}

function lateFiveSeatMove() {
    const walk = realGames().find(({ game }) => game.players.length === 5)
    if (!walk) throw new Error('The logic plays a five-seat game')
    const index = walk.steps.findLastIndex(
        ({ input, before }) =>
            input.type === ActionType.Move &&
            before.machineState === MachineState.PlayingCards &&
            before.players.some(
                ({ playerId, hand }) => playerId === input.playerId && (hand ?? []).includes('move')
            )
    )
    const step = walk.steps[index]
    return {
        seat: step.input.playerId,
        scenario: {
            game: walk.game,
            state: step.before,
            actions: walk.steps.slice(0, index).flatMap(({ processed }) => processed)
        }
    }
}

test.describe('the dims of a pick, on a phone that draws the whole board', () => {
    test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })

    for (const [fixture, card] of [
        ['guild-pick', 'Guild'],
        ['cards-migrate', 'Migrate']
    ] as const) {
        test(`${fixture}: what dims is piece-sized, and one veil a raster stands under`, async ({
            page
        }) => {
            test.setTimeout(120_000)
            await openFixture(page, fixture)
            await settled(page)
            await playFromHand(page, new RegExp(`^${card}`))
            await settled(page)
            await expect(
                page.locator('[data-board-surface] [data-pick-role="lit"]').first()
            ).toBeAttached()
            expect(largerThanAPiece(await translucent(page))).toEqual([])
            expect(
                await page.locator('[data-board-surface] [data-dim-veil]').count()
            ).toBeGreaterThan(0)
        })
    }

    test('move-godspeed: a staged Godspeed step is drawn lighter with no fade on its route', async ({
        page
    }) => {
        test.setTimeout(120_000)
        await openFixture(page, 'move-godspeed')
        const table = new ScenarioTable(page, true)
        await table.playCard('Move')
        await table.pressPick('pawn:p1:1')
        await table.pressPick('pawn:p1:2')
        await table.pressPick('space:space.desert.1')
        await table.pressPick('pawn:p1:3')
        await table.pressPick('space:space.forest.1')
        await table.press(page.locator('[data-played-done]'))
        await table.pressPick('pawn:p1:1')
        await table.pressPick('space:space.forest.3')
        const godspeed = page.locator('[data-board-surface] [data-trail="3"]')
        await expect(godspeed).toHaveText('3')
        await settled(page)
        expect(largerThanAPiece(await translucent(page))).toEqual([])
        await expect(godspeed).toHaveAttribute('data-godspeed')
        await expect(page.locator('[data-board-surface] [data-trail="2"]')).not.toHaveAttribute(
            'data-godspeed'
        )
    })

    test('a late five-seat Move: each piece on a space dims as itself', async ({ page }) => {
        test.setTimeout(180_000)
        const { scenario } = lateFiveSeatMove()
        await page.goto('/')
        await page.waitForLoadState('networkidle')
        await expect(page.getByRole('button', { name: 'Scenarios' })).toBeVisible()
        await page.locator('input[aria-label="Scenario file"]').setInputFiles({
            name: 'late-five-seat-move.json',
            mimeType: 'application/json',
            buffer: Buffer.from(JSON.stringify(scenario))
        })
        const move = page.locator('[data-hand-mode="playing"] [data-hand-card="move"]')
        await expect(move).toBeAttached({ timeout: 60_000 })
        await settled(page)
        await playFromHand(page, 'Move')
        await settled(page)
        await expect(
            page.locator('[data-board-surface] [data-pick-role="lit"]').first()
        ).toBeAttached()
        const veiled = page.locator(
            '[data-board-surface] [data-world]:has([data-dim-veil="piece"])'
        )
        expect(await veiled.count()).toBeGreaterThan(20)
        expect(largerThanAPiece(await translucent(page))).toEqual([])
    })
})

test.describe('waiting seats', () => {
    async function stillRing(page: Page, seat: string) {
        const ribbon = page.locator(seat).first()
        await expect(ribbon).toBeVisible()
        for (const part of [ribbon, ribbon.locator('[data-seat-band]')]) {
            const ring = await part.evaluate((element) => {
                const { boxShadow, opacity, animationName } = getComputedStyle(element)
                return { shadow: boxShadow, opacity, animation: animationName }
            })
            expect(ring.shadow).toMatch(/inset/)
            expect(ring.opacity).toBe('1')
            expect(ring.animation).toBe('none')
        }
        expect(await animatedProperties(page)).toEqual({})
    }

    test('docs/phone-rendering.md a seat waiting on its choice shows a static ring, at a desk', async ({
        page
    }) => {
        await createGame(page)
        await playToHands(page)
        await settled(page)
        await stillRing(page, '[data-seat-panel] [data-deciding]')
    })

    test.describe('on a phone', () => {
        test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })

        test('docs/phone-rendering.md a seat waiting on its choice shows a static ring', async ({
            page
        }) => {
            await createGame(page)
            await playToHands(page)
            await settled(page)
            await stillRing(page, '[data-seat-panel] [data-deciding]')
        })
    })
})

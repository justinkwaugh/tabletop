import type { Locator, Page } from '@playwright/test'
import { assertExists, type BoundingBox } from '@tabletop/common'
import { expect, test } from './errorWatch.js'
import type { FeudumGameSession } from '../src/lib/model/session.svelte.js'

declare global {
    interface Window {
        feudumSession: FeudumGameSession
    }
}

export const Seed = '0123456789abcdef0123456789abcdef'

export async function createGame(page: Page, nameOf = (seat: number) => `Seat ${seat}`) {
    await page.route('**/model/sessionContext.svelte.ts*', async (route) => {
        const response = await route.fetch()
        const body = await response.text()
        expect(body).toContain('return getContext();')
        await route.fulfill({
            response,
            body: body.replace(
                'return getContext();',
                'return window.feudumSession = getContext();'
            )
        })
    })
    await page.goto('/')
    await expect(async () => {
        await page.getByRole('button', { name: 'New game', exact: true }).click()
        await expect(page.getByPlaceholder('choose a name for your game')).toBeVisible({
            timeout: 1_000
        })
    }).toPass({ timeout: 45_000 })
    await page.getByPlaceholder('choose a name for your game').fill('Feudum')
    await page.getByPlaceholder('optional reproduction seed').fill(Seed)
    const names = page.getByPlaceholder('player name')
    for (let i = 1; i < (await names.count()); i++) {
        await names.nth(i).fill(nameOf(i + 1))
    }
    await page.getByRole('button', { name: 'Create Game', exact: true }).click()
    await expect
        .poll(() => page.evaluate(() => document.querySelector('dialog:modal') === null))
        .toBe(true)
    await expect.poll(() => page.evaluate(() => !!window.feudumSession)).toBe(true)
}

async function stepSetup(page: Page, stopAtPawn: boolean, stopAtHands = false): Promise<string> {
    return page.evaluate(
        async ([stop, stopHands]) => {
            const session = window.feudumSession
            const goods = session.startingGoodsPanel
            if (goods?.deciding) {
                for (const good of ['iron', 'wood', 'saltpeter', 'food'] as const) {
                    if (!session.startingGoodsPanel?.primary) {
                        session.pressStartingGood(good)
                    }
                }
                await session.sendStartingGoods()
                return session.gameState.machineState
            }
            const pawn = session.startingPawnPanel
            if (pawn?.deciding && !stop) {
                const [first] = pawn.characters
                const space = [...session.boardOffer.targets.keys()].find((target) =>
                    target.startsWith('space:')
                )
                if (first && space) {
                    await session.pressStartingCharacter(first.character)
                    await session.pressBoardTarget(space)
                    if (session.startingPawnPanel?.deciding) {
                        await session.sendStartingPawn()
                    }
                }
                return session.gameState.machineState
            }
            const drafting = session.handPanel?.drafting
            if (drafting && !stopHands) {
                for (const { kind, picked } of session.bottomHand?.cards ?? []) {
                    if (!session.handPanel?.drafting?.complete && !picked) {
                        session.toggleHandCard(kind)
                    }
                }
                await session.finaliseHand()
            }
            return session.gameState.machineState
        },
        [stopAtPawn, stopAtHands] as const
    )
}

export async function playToPawn(page: Page) {
    await expect
        .poll(() => stepSetup(page, true), { timeout: 45_000, intervals: [100] })
        .toBe('PlacingStartingPawn')
}

export async function playToHands(page: Page) {
    await expect
        .poll(() => stepSetup(page, false, true), { timeout: 45_000, intervals: [100] })
        .toBe('SelectingHands')
}

export async function playToCards(page: Page) {
    await expect
        .poll(() => stepSetup(page, false), { timeout: 45_000, intervals: [100] })
        .toBe('PlayingCards')
}

export async function pressGuildArea(
    page: Page,
    guild: string,
    press: (target: Locator) => Promise<void> = (target) => target.click()
): Promise<void> {
    const target = page
        .locator(`[data-board-surface] [data-pick="guild:${guild}"] [role="button"]`)
        .first()
    // A guild board lit at the side a desk's pick does not show is off the view.
    await zoomIntoView(page, target, await boxOf(page.locator('[data-board-view]')))
    // The board's surface clips and never scrolls, so a press reaches only what the view frames.
    await expect(target).toBeInViewport()
    await press(target)
}

export async function boxOf(target: Locator) {
    const box = await target.boundingBox()
    assertExists(box, 'The element is laid out on the page')
    return box
}

export async function grown(read: Locator): Promise<void> {
    let last = ''
    await expect
        .poll(
            async () => {
                const box = JSON.stringify(await read.boundingBox())
                const still = box === last
                last = box
                return still
            },
            { intervals: [100] }
        )
        .toBe(true)
}

/** But for what goes round for good. */
async function drawnStill(page: Page): Promise<void> {
    await page.evaluate(async () => {
        const moving = () =>
            document
                .getAnimations()
                .some(
                    ({ playState, effect }) =>
                        playState === 'running' &&
                        Number(effect?.getComputedTiming().endTime) < Infinity
                )
        const frame = () => new Promise(requestAnimationFrame)
        await frame()
        let last = ''
        let drawn = document.body.innerHTML
        while (moving() || drawn !== last) {
            await frame()
            last = drawn
            drawn = document.body.innerHTML
        }
    })
}

export async function settled(page: Page) {
    await drawnStill(page)
    await page.waitForFunction(() => {
        const session = window.feudumSession
        return !session?.updatingVisibleState && !session?.stepRun.running
    })
    await handStands(page)
}

export async function handStands(page: Page): Promise<void> {
    await page.evaluate(async () => {
        const place = '[data-played-in-hand], [data-bottom-hand]'
        const moving = document.getAnimations().filter((motion) => {
            const { effect } = motion
            const target = effect instanceof KeyframeEffect ? effect.target : null
            return (
                // A refused card's shake and what glows are drawn by the style, and stand.
                !(motion instanceof CSSAnimation) &&
                Number(effect?.getComputedTiming().endTime) < Infinity &&
                (target?.closest(place) || target?.querySelector(place))
            )
        })
        await Promise.all(moving.map(({ finished }) => finished.catch(() => undefined)))
        await new Promise(requestAnimationFrame)
    })
}

export async function declineAfterSteps(page: Page): Promise<void> {
    const crosses = page.locator('[data-board-surface] [data-decline] [role="button"]')
    while ((await crosses.count()) > 0) {
        await crosses.first().click()
        await settled(page)
    }
}

/**
 * A fan takes the press; a carousel brings a side card to the middle first, one press on its outer
 * part per step.
 */
export async function playFromHand(page: Page, name: RegExp | string): Promise<void> {
    const named = typeof name === 'string' ? new RegExp(`^${name}$`) : name
    if ((await page.locator('[data-bottom-hand="carousel"]').count()) > 0) {
        const order = await page
            .locator('[data-hand-dots] [data-dot]')
            .evaluateAll((dots) => dots.map((dot) => dot.getAttribute('data-dot') ?? ''))
        const label = (kind: string) => kind.charAt(0).toUpperCase() + kind.slice(1)
        const target = order.findIndex((kind) => named.test(label(kind)))
        for (let step = 0; step < order.length; step += 1) {
            const focused = await page
                .locator('[data-hand-card][data-focus]')
                .getAttribute('data-hand-card')
            const at = order.indexOf(focused ?? '')
            if (at === target) break
            const next = order[at + Math.sign(target - at)]
            await pressOuterPart(page, page.locator(`[data-hand-card="${next}"]`))
        }
    }
    await page
        .locator('[data-hand-mode="playing"] [data-hand-card] button.face')
        .and(page.getByRole('button', { name: named }))
        .first()
        .click()
    await settled(page)
}

async function pressOuterPart(page: Page, card: Locator): Promise<void> {
    const side = await card.boundingBox()
    const middle = await page.locator('[data-hand-card][data-focus]').boundingBox()
    assertExists(side, 'The side card is drawn')
    assertExists(middle, 'The middle card is drawn')
    const x =
        side.x < middle.x
            ? (side.x + Math.min(side.x + side.width, middle.x)) / 2
            : (Math.max(side.x, middle.x + middle.width) + side.x + side.width) / 2
    await page.mouse.click(x, side.y + side.height / 2)
    await page.waitForTimeout(350)
}

/**
 * Two readings agree, further apart than the view takes to draw itself again at a new zoom. All
 * boxes are read in one round trip, so they come from one frame.
 */
export async function boardAtRest(page: Page, ...parts: readonly Locator[]): Promise<void> {
    const surface = page.locator('[data-board-surface]')
    const guilds = page.locator('[data-board-surface] [data-guild-board]')
    const boxes = (part: Locator) =>
        part.evaluateAll((elements) =>
            elements.map((element) => {
                const { x, y, width, height } = element.getBoundingClientRect()
                return [x, y, width, height]
            })
        )
    let last = ''
    await expect
        .poll(
            async () => {
                const now = JSON.stringify([
                    await surface.boundingBox(),
                    ...(await Promise.all([guilds, ...parts].map(boxes)))
                ])
                const still = now === last
                last = now
                return still
            },
            { intervals: [300] }
        )
        .toBe(true)
}

/** A pick's frame settles once the board rests. */
export async function shot(page: Page, name: string) {
    await boardAtRest(page)
    await page.screenshot({ path: test.info().outputPath(`${name}.png`) })
}

/** docs/game-ui-layout.md */
export async function scoreSpacesCovered(page: Page): Promise<string[]> {
    return page.evaluate(() => {
        const board = document.querySelector('[data-board-view]')
        if (board === null) {
            throw new Error('The table draws its board view')
        }
        const view = board.getBoundingClientRect()
        const row: [string, Element | null | undefined][] = [
            ['zoom', document.querySelector('[data-zoom-row]')]
        ]
        const covered: string[] = []
        for (const space of document.querySelectorAll('[data-score-space]')) {
            const box = space.getBoundingClientRect()
            const shown =
                box.right > view.left &&
                box.left < view.right &&
                box.bottom > view.top &&
                box.top < view.bottom
            for (const [name, element] of row) {
                const over = element?.getBoundingClientRect()
                if (
                    shown &&
                    over &&
                    over.right > box.left + 1 &&
                    over.left < box.right - 1 &&
                    over.bottom > box.top + 1 &&
                    over.top < box.bottom - 1
                ) {
                    covered.push(`space ${space.getAttribute('data-score-space')} under ${name}`)
                }
            }
        }
        return covered
    })
}

export async function zoomToLowerLeft(page: Page, zooms: number) {
    for (let press = 0; press < zooms; press += 1) {
        await page.getByRole('button', { name: 'Zoom in' }).click()
        await page.waitForTimeout(250)
    }
    const view = await boxOf(page.locator('[data-board-view]'))
    const from = { x: view.x + view.width * 0.3, y: view.y + view.height * 0.6 }
    for (let drag = 0; drag < 4; drag += 1) {
        await page.mouse.move(from.x, from.y)
        await page.mouse.down()
        await page.mouse.move(from.x + view.width * 0.6, from.y - view.height * 0.5, { steps: 8 })
        await page.mouse.up()
    }
    await page.waitForTimeout(400)
}

export const Target = 44

export async function reach(target: Locator) {
    return target.evaluate((element, wanted) => {
        const { x, y, width, height } = element.getBoundingClientRect()
        const middle = { x: x + width / 2, y: y + height / 2 }
        const inside = (px: number, py: number) => {
            const hit = document.elementFromPoint(px, py)
            return hit !== null && (hit === element || element.contains(hit))
        }
        const along = (step: (n: number) => [number, number]) => {
            let n = 0
            while (n < wanted && inside(...step(n + 1))) {
                n += 1
            }
            return n
        }
        const across =
            along((n) => [middle.x + n, middle.y]) + along((n) => [middle.x - n, middle.y])
        const down = along((n) => [middle.x, middle.y + n]) + along((n) => [middle.x, middle.y - n])
        return { across: across + 1, down: down + 1 }
    }, Target)
}

/** R-3.16 */
export async function pickGuildOnBoard(
    page: Page,
    guild: string,
    pressing: (target: Locator) => Promise<void> = (target) => target.click()
): Promise<void> {
    await settled(page)
    if ((await page.locator('[data-guild-grown]').count()) === 0) {
        await pressGuildArea(page, guild, pressing)
        await settled(page)
    }
}

/** R-3.16.1 Undefined when it opened alone, or when it is a trade bought on the board. */
export async function openOnGrown(
    page: Page,
    fn: RegExp,
    pressing: (target: Locator) => Promise<void> = (target) => target.click()
): Promise<void> {
    const name = (['trade', 'pull', 'push'] as const).find((one) =>
        fn.test(one.charAt(0).toUpperCase() + one.slice(1))
    )
    const open = page.locator(`[data-guild-grown] [data-guild-open="${name ?? ''}"]`)
    // The board grows out of its place: a press waits for it to stand still.
    const board = page.locator('[data-guild-grown]')
    if ((await board.count()) > 0) {
        await grown(board)
    }
    if ((await open.count()) > 0) {
        await pressing(open)
        await settled(page)
    }
}

/** R-3.16.3 */
export async function openFeast(
    page: Page,
    scene: string,
    guild: string,
    pressing: (target: Locator) => Promise<void> = (target) => target.click()
): Promise<void> {
    await openBenchTable(page, scene)
    await playFromHand(page, /^Guild/)
    await settled(page)
    await pickGuildOnBoard(page, guild, pressing)
    const strip = page.locator('[data-guild-grown] [data-guild-feast]')
    if ((await page.locator('[data-guild-pair]').count()) === 0 && (await strip.count()) > 0) {
        await grown(page.locator('[data-guild-grown]').first())
        await pressing(strip.first())
        await settled(page)
    }
    await grown(page.locator('[data-guild-pair]').last())
}

export async function openBenchTable(page: Page, scene: string) {
    await page.goto('/')
    await page.addScriptTag({
        type: 'module',
        content: `import { openBenchTable } from '/src/lib/testing/benchTablePage.ts'
            await openBenchTable('${scene}')
            document.body.dataset.benchTable = ''`
    })
    await page.waitForSelector('body[data-bench-table]', { timeout: 45_000 })
    await settled(page)
}

export async function openMotionTable(page: Page, call: string) {
    await page.goto('/')
    await page.addScriptTag({
        type: 'module',
        content: `import * as tables from '/src/lib/testing/motionTablePage.ts'
            await tables.${call}
            document.body.dataset.benchTable = ''`
    })
    await page.waitForSelector('body[data-bench-table]', { timeout: 45_000 })
    await settled(page)
    await page.evaluate(() => document.fonts.ready)
}

/** R-1.2.3 The print lies on its side: +1 a quarter turn clockwise, -1 counter-clockwise. */
export async function turnOf(turned: Locator): Promise<number> {
    const matrix = await turned.evaluate((element) => getComputedStyle(element).transform)
    const [a, b] = (/matrix\(([^)]*)\)/.exec(matrix)?.[1] ?? '').split(',').map(Number)
    expect(Math.abs(a ?? 1)).toBeLessThan(1e-6)
    return Math.round(b ?? 0)
}

export const UprightTurn = {
    alchemist: 1,
    merchant: 1,
    farmer: 1,
    knight: -1,
    noble: -1,
    monk: -1
} as const

/** As a hand would: zoomed out towards the width. */
async function zoomIntoView(page: Page, target: Locator, view: BoundingBox): Promise<void> {
    const zoomOut = page.locator('[data-board-view] button[aria-label="Zoom out"]')
    for (let step = 0; step < 8; step += 1) {
        const at = await target.boundingBox()
        assertExists(at, 'The target is drawn')
        const inView =
            Math.min(at.x + at.width, view.x + view.width) - Math.max(at.x, view.x) > 8 &&
            Math.min(at.y + at.height, view.y + view.height) - Math.max(at.y, view.y) > 8
        if (inView || (await zoomOut.isDisabled())) {
            break
        }
        await zoomOut.click()
        await page.waitForTimeout(350)
    }
}

/** The table rests at the view's height, so a guild board at its side is cut. */
export async function pressInView(page: Page, target: Locator): Promise<void> {
    const view = await page.locator('[data-board-view]').boundingBox()
    assertExists(view, 'The board has a view')
    await zoomIntoView(page, target, view)
    const box = await target.boundingBox()
    assertExists(box, 'The target is drawn')
    const left = Math.max(box.x, view.x)
    const right = Math.min(box.x + box.width, view.x + view.width)
    const top = Math.max(box.y, view.y)
    const bottom = Math.min(box.y + box.height, view.y + view.height)
    expect(right - left).toBeGreaterThan(8)
    await page.mouse.click((left + right) / 2, (top + bottom) / 2)
}

export async function cardStill(card: Locator): Promise<void> {
    await card.evaluate((element) =>
        Promise.all(
            element
                .getAnimations({ subtree: true })
                .map(({ finished }) => finished.catch(() => undefined))
        )
    )
}

export async function wholeLog(page: Page): Promise<Locator> {
    const list = page.locator('[data-history-list]')
    await expect(list).toBeVisible()
    await expect(list.locator('[data-history-start]')).toBeAttached()
    return list
}

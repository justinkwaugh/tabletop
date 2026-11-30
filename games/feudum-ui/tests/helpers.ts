import type { Locator, Page } from '@playwright/test'
import { assertExists } from '@tabletop/common'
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
                for (const row of drafting.cards) {
                    if (!session.handPanel?.drafting?.primary.enabled && !row.picked) {
                        session.toggleHandCard(row.kind)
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

/** Contract, Desk layout; Pick framing */
export async function pressGuildArea(
    page: Page,
    guild: string,
    press: (target: Locator) => Promise<void> = (target) => target.click()
): Promise<void> {
    const side = ['alchemist', 'merchant', 'farmer'].includes(guild) ? 'west' : 'east'
    const button = page.locator(`[data-guild-side="${side}"]`)
    const open = page.locator(`[data-guild-view="${side}"]`)
    const chip = page.locator(`[data-focus-chip="${side}"]`)
    if ((await button.count()) > 0 && (await open.count()) === 0) {
        await press(button)
        await settled(page)
    } else if ((await chip.count()) > 0 && (await chip.getAttribute('aria-pressed')) !== 'true') {
        await press(chip)
        await settled(page)
    }
    const target = page
        .locator(
            [`[data-board-surface]`, `[data-guild-view]`]
                .map((holder) => `${holder} [data-pick="guild:${guild}"] [role="button"]`)
                .join(', ')
        )
        .first()
    // The board's surface clips and never scrolls, so a press reaches only what the view frames.
    await expect(target).toBeInViewport()
    await press(target)
}

export async function boxOf(target: Locator) {
    const box = await target.boundingBox()
    assertExists(box, 'The element is laid out on the page')
    return box
}

export async function settled(page: Page) {
    await page.waitForTimeout(300)
    await page.waitForFunction(() => !window.feudumSession?.updatingVisibleState)
}

export async function shot(page: Page, name: string) {
    await page.screenshot({ path: test.info().outputPath(`${name}.png`) })
}

/** Contract, Symbol key and Supply */
export async function scoreSpacesCovered(page: Page): Promise<string[]> {
    return page.evaluate(() => {
        const board = document.querySelector('[data-board-view]')
        if (board === null) {
            throw new Error('The table draws its board view')
        }
        const view = board.getBoundingClientRect()
        const row: [string, Element | null | undefined][] = [
            ['Key', document.querySelector('[data-symbol-key-toggle]')],
            ['Supply', document.querySelector('[data-supply-toggle]')],
            ['zoom', document.querySelector('button[aria-label="Zoom in"]')?.parentElement]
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

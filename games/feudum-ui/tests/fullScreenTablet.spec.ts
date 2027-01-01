import type { Page } from '@playwright/test'
import { ActionType, MachineState } from '@tabletop/feudum'
import { Stand } from './collecting.js'
import { expect } from './errorWatch.js'
import { boxOf } from './helpers.js'
import { undo } from './locators.js'
import { scenario, type ScenarioTable } from './scenarioTable.js'

const Tablets = ['tablet', 'air'] as const
const Wide = ['desk', 'laptop', ...Tablets] as const

const strip = (page: Page) => page.locator('dialog:modal .expanded-hand')
const map = (page: Page) => page.locator('[data-board-surface]')

async function atRest(table: ScenarioTable): Promise<void> {
    await table.settled()
    await table.boardAtRest()
}

async function fullScreen(table: ScenarioTable): Promise<void> {
    await atRest(table)
    await table.press(table.page.getByRole('button', { name: 'Enter full screen' }))
    await atRest(table)
}

async function expectDownToTheStrip(page: Page): Promise<void> {
    const drawn = await boxOf(map(page))
    expect(Math.abs(drawn.y + drawn.height - (await boxOf(strip(page))).y)).toBeLessThan(2)
}

interface Sizes {
    readonly drawn: readonly number[]
    readonly stood: readonly number[]
}

/**
 * An intersection is measured once the frame's layout is settled, just before the paint, so a
 * layout nobody sees is not counted.
 */
async function watchTheSize(page: Page): Promise<() => Promise<Sizes>> {
    const seen = await page.evaluateHandle(() => {
        const [framesOfARest, drawn, stood]: [number, number[], number[]] = [12, [], []]
        let frames = 0
        const look = (width: number) => {
            const last = drawn.at(-1)
            if (last === undefined || Math.abs(width - last) > 1) {
                drawn.push(width)
                frames = 0
            }
            frames += 1
            const now = drawn.at(-1)
            if (frames === framesOfARest && now !== undefined && now !== stood.at(-1)) {
                stood.push(now)
            }
        }
        const eachFrame = () => {
            const surface = document.querySelector('[data-board-surface]')
            if (surface) {
                const painted = new IntersectionObserver(([{ boundingClientRect }]) => {
                    painted.disconnect()
                    look(boundingClientRect.width)
                })
                painted.observe(surface)
            }
            requestAnimationFrame(eachFrame)
        }
        eachFrame()
        return { drawn, stood }
    })
    return () => seen.jsonValue()
}

for (const fixture of ['log-turn', 'cards-explore', 'hands-first-sulfur', 'dawn-collects']) {
    scenario(
        `full screen opens at its one size: ${fixture}`,
        fixture,
        async (table) => {
            const { page } = table
            await atRest(table)
            const sizes = await watchTheSize(page)
            await fullScreen(table)
            expect((await sizes()).drawn).toHaveLength(2)
        },
        Wide
    )
}

for (const fixture of ['log-turn', 'cards-explore', 'hands-first-sulfur']) {
    scenario(
        `the map comes down to the head of the hand's strip: ${fixture}`,
        fixture,
        async (table) => {
            const { page } = table
            await fullScreen(table)
            await expectDownToTheStrip(page)
        },
        Wide
    )
}

scenario(
    'it has one size from the press of full screen on, on every frame of a turn, to the card sent and back at Undo',
    'log-turn',
    async (table) => {
        const { page } = table
        await atRest(table)
        const sizes = await watchTheSize(page)
        await fullScreen(table)
        await table.playCard('Tax')
        await atRest(table)
        await table.press(undo(page))
        await atRest(table)
        expect((await sizes()).drawn).toHaveLength(2)
    },
    Wide
)

async function throughTheDawn(table: ScenarioTable): Promise<void> {
    const { page } = table
    await page.evaluate(() => window.feudumFixture.forfeitRound())
    await table.settled()
    await table.boardAtRest(page.locator(Stand))
    await expectDownToTheStrip(page)
    for (let left = await page.locator(Stand).count(); left > 0; left -= 1) {
        await table.press(page.locator('[data-collect]').first())
        await table.boardAtRest()
    }
    await expect(table.hand()).toHaveCount(1)
    await atRest(table)
}

const Cards = ['move', 'tax', 'guild', 'harvest'] as const

async function othersSetTheirHands(table: ScenarioTable): Promise<void> {
    const others = await table.page.evaluate(() => {
        const { host, seat } = window.feudumFixture
        return host.order.filter((playerId) => playerId !== seat)
    })
    for (const playerId of others) {
        await table.another(playerId, {
            type: ActionType.FinaliseHand,
            revealsInfo: true,
            cards: [...Cards]
        })
    }
}

async function setTheHand(table: ScenarioTable): Promise<void> {
    await table.pickHand(...Cards)
    await table.press(table.king())
}

async function toTheOwnTurn(table: ScenarioTable): Promise<void> {
    await table.page.evaluate(
        async ({ playing, type, kind }) => {
            const { host, seat } = window.feudumFixture
            for (;;) {
                const [asked] = host.state.activePlayerIds
                if (host.state.machineState !== playing || asked === seat) {
                    return
                }
                await host.send(asked, { type, kind })
            }
        },
        { playing: MachineState.PlayingCards, type: ActionType.ForfeitCard, kind: Cards[0] }
    )
}

for (const { when, sets } of [
    { when: 'first', sets: [setTheHand, othersSetTheirHands] },
    { when: 'last', sets: [othersSetTheirHands, setTheHand] }
]) {
    scenario(
        `a dawn's table makes the map smaller as it comes, and the next hand, set ${when}, has it as large again`,
        'dawn-collects',
        async (table) => {
            const { page } = table
            await fullScreen(table)
            const sizes = await watchTheSize(page)
            await throughTheDawn(table)
            for (const set of sets) {
                await set(table)
                await atRest(table)
            }
            await toTheOwnTurn(table)
            await atRest(table)
            await expectDownToTheStrip(page)
            await table.playCard('Tax')
            await atRest(table)
            const { drawn, stood } = await sizes()
            expect(stood, 'the sizes it stood at').toHaveLength(3)
            const [before, beside, after] = stood
            expect(beside).toBeLessThan(before * 0.95)
            expect(Math.abs(after / before - 1)).toBeLessThan(0.01)
            const down = drawn.slice(0, drawn.indexOf(beside) + 1)
            const up = drawn.slice(drawn.indexOf(beside))
            expect(down).toEqual(down.toSorted((one, other) => other - one))
            expect(up).toEqual(up.toSorted((one, other) => one - other))
        },
        ['desk', ...Tablets]
    )
}

for (const fixture of ['log-turn', 'hands-first-sulfur']) {
    scenario(
        `turned upright and back in full screen, it is as large as it was: ${fixture}`,
        fixture,
        async (table) => {
            const { page } = table
            await fullScreen(table)
            const before = await boxOf(map(page))
            const wide = page.viewportSize() ?? { width: 0, height: 0 }
            for (const size of [{ width: wide.height, height: wide.width }, wide]) {
                await page.setViewportSize(size)
                await atRest(table)
            }
            const after = await boxOf(map(page))
            expect(after.width).toBeCloseTo(before.width, 0)
            await expectDownToTheStrip(page)
        },
        Tablets
    )
}

scenario(
    'an entry of the History open as full screen comes stands whole over it, and closed leaves the map down to the strip',
    'log-turn',
    async (table) => {
        const { page } = table
        await atRest(table)
        await table.press(page.getByRole('tab', { name: 'History' }))
        await table.press(page.locator('[data-history-opens]').nth(2))
        const moment = page.locator('[data-moment]')
        await expect(moment).toBeVisible()
        // Nobody can press it there, under the dialog.
        await page
            .getByRole('button', { name: 'Enter full screen' })
            .evaluate((button: HTMLElement) => button.click())
        await atRest(table)
        await expect(strip(page)).toHaveCount(1)
        const { width, height } = page.viewportSize() ?? { width: 0, height: 0 }
        const sheet = await boxOf(page.locator('[data-moment-sheet]'))
        expect(sheet.x).toBeGreaterThanOrEqual(0)
        expect(sheet.y).toBeGreaterThanOrEqual(0)
        expect(sheet.x + sheet.width).toBeLessThanOrEqual(width)
        expect(sheet.y + sheet.height).toBeLessThanOrEqual(height)
        const sizes = await watchTheSize(page)
        await table.press(page.locator('[data-moment-close]'))
        await expect(moment).toHaveCount(0)
        await atRest(table)
        expect((await sizes()).drawn).toHaveLength(1)
        await expectDownToTheStrip(page)
    },
    Tablets
)

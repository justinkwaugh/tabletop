import type { Page } from '@playwright/test'
import { ActionType } from '@tabletop/feudum'
import { expect } from './errorWatch.js'
import { boxOf } from './helpers.js'
import { stepBack, stepForward } from './locators.js'
import { meets } from './pressable.js'
import { boardsPrinted } from './printedBoards.js'
import { scenario, type ScenarioTable, type Width } from './scenarioTable.js'

const Views: readonly Width[] = ['desk', 'tablet', 'phone', 'sideways']
const Sides = {
    west: ['alchemist', 'merchant', 'farmer'],
    east: ['knight', 'noble', 'monk']
} as const

const waitingOn = (table: ScenarioTable, guild?: string) =>
    table.page.locator(`[data-board-surface] [data-waiting${guild ? `^="${guild}:"` : ''}]`)

const Kept =
    '[data-world], [data-veil], [data-barn], [data-purse], [data-coffer], [data-rosary-total]'

const Counts = { two: 2, three: 3, four: 4, five: 5 } as const

function clearOfAll(
    title: string,
    fixture: string,
    { guilds, players, seats }: { guilds: readonly string[]; players: number; seats: number }
) {
    scenario(
        title,
        fixture,
        async (table) => {
            await table.boardAtRest()
            for (const guild of guilds) {
                const markers = waitingOn(table, guild)
                await expect(markers).toHaveCount(seats)
                const boxes = await Promise.all((await markers.all()).map(boxOf))
                const board = await boxOf(table.page.locator(`[data-guild-board="${guild}"]`))
                const drawn = table.page.locator(`[data-board-surface] [data-guild="${guild}"]`)
                // R-4.5.3 With no apprentice in play its printed place is veiled; a board drawn in
                // code has no such place to veil.
                const veiled = players < 4 && boardsPrinted()
                await expect(drawn.locator('[data-veil]')).toHaveCount(veiled ? 1 : 0)
                const kept = await Promise.all((await drawn.locator(Kept).all()).map(boxOf))
                expect(kept.length).toBeGreaterThan(players - seats)
                boxes.forEach((box, index) => {
                    const others = [...boxes.slice(index + 1), ...kept]
                    expect(others.filter((other) => meets(box, other))).toEqual([])
                    expect(box.x).toBeGreaterThanOrEqual(board.x)
                    expect(box.y).toBeGreaterThanOrEqual(board.y)
                    expect(box.x + box.width).toBeLessThanOrEqual(board.x + board.width)
                    expect(box.y + box.height).toBeLessThanOrEqual(board.y + board.height)
                })
            }
        },
        Views
    )
}

for (const [side, guilds] of Object.entries(Sides)) {
    for (const [count, seats] of Object.entries(Counts)) {
        clearOfAll(
            `Contract, Guild standings: ${count} seats waiting on each ${side} board stand on it, clear of all it holds and of each other`,
            `waiting-${side}-${count}`,
            { guilds, players: 5, seats }
        )
    }
}

clearOfAll(
    'R-4.5.3 with three seats, the one that waits stands clear of the printed place no seat may hold',
    'waiting-three-seats',
    { guilds: Sides.west, players: 3, seats: 1 }
)

scenario(
    'S75 R-4.5.2, R-4.5.3 each small marker says its seat’s words, and a press on one reads the board, where it stands no more',
    'standings-crowded',
    async (table) => {
        await table.boardAtRest()
        const markers = waitingOn(table)
        await expect(markers).toHaveCount(2)
        for (const [index, name] of ['Dov', 'Esme'].entries()) {
            const said = `${name}, 1 star, outranked`
            const marker = markers.nth(index)
            await expect(marker.getByRole('img', { name: said, exact: true })).toBeVisible()
            await expect(marker.locator('title')).toHaveText(said)
        }
        const last = markers.last()
        await table.panTo(last)
        await table.press(last)
        const read = table.page.locator('[data-guild-read="merchant"]')
        await table.grown(read)
        await expect(read.locator('[data-waiting]')).toHaveCount(0)
        await expect(
            table.page.locator('[data-guild-read-chip] [data-read-seat][data-faded]')
        ).toHaveCount(2)
        await table.page.keyboard.press('Escape')
        await expect(read).toHaveCount(0)
        await expect(markers).toHaveCount(2)
    },
    Views
)

scenario(
    'Contract, Guild and Feast: a Guild turn’s boards show no seat that waits, lit, dark or grown, until Undo ends it',
    'standings-crowded',
    async (table) => {
        await expect(waitingOn(table)).toHaveCount(2)
        await table.playCard('Guild')
        await expect(
            table.page.locator('[data-pick="guild:merchant"][data-pick-role="lit"]')
        ).toHaveCount(1)
        await expect(waitingOn(table)).toHaveCount(0)
        await table.pressPick('guild:merchant')
        await expect(table.page.locator('[data-guild-pick-layer]').first()).toBeVisible()
        await expect(table.page.locator('[data-waiting]')).toHaveCount(0)
        while ((await table.playedSlot().count()) > 0) {
            await table.press(table.undo())
        }
        await expect(waitingOn(table)).toHaveCount(2)
    },
    Views
)

interface SeatsSeen {
    readonly shown: Readonly<Record<string, number>>
}

declare global {
    interface Window {
        feudumSeatsSeen?: SeatsSeen[]
    }
}

const Names = ['Ana', 'Bram', 'Cleo', 'Dov', 'Esme']

async function seatsSeen(page: Page, change: () => Promise<unknown>): Promise<SeatsSeen[]> {
    await page.evaluate((names) => {
        const frames: SeatsSeen[] = []
        window.feudumSeatsSeen = frames
        const visible = (element: Element) =>
            getComputedStyle(element).visibility === 'visible' &&
            Number(getComputedStyle(element.closest('[data-flight]') ?? element).opacity) > 0
        const sample = () => {
            if (window.feudumSeatsSeen !== frames) {
                return
            }
            const markers = [
                ...document.querySelectorAll(
                    '[data-board-surface] [data-world^="rank:guild.merchant"] [role="img"], [data-waiting^="merchant:"] [role="img"], [data-flight] [data-flight-side]:not([hidden]) [role="img"]:has([data-rank-stars])'
                )
            ].filter(visible)
            const shown = Object.fromEntries(
                names.map((name) => [
                    name,
                    markers.filter((one) => one.getAttribute('aria-label')?.startsWith(name)).length
                ])
            )
            frames.push({ shown })
            requestAnimationFrame(sample)
        }
        sample()
    }, Names)
    await change()
    return page.evaluate(() => {
        const frames = window.feudumSeatsSeen ?? []
        delete window.feudumSeatsSeen
        return frames
    })
}

function expectEachOnce(frames: readonly SeatsSeen[]) {
    const once = Object.fromEntries(Names.map((name) => [name, 1]))
    expect(frames.length).toBeGreaterThan(5)
    expect(frames[0].shown).toEqual(once)
    expect(frames.at(-1)?.shown).toEqual(once)
    const twice = frames.filter(({ shown }) => Object.values(shown).some((times) => times > 1))
    expect(twice).toEqual([])
}

const Before = ['merchant:p1', 'merchant:p5']
const After = ['merchant:p4', 'merchant:p5']

async function waitingNow(table: ScenarioTable): Promise<(string | null)[]> {
    return waitingOn(table).evaluateAll((all) => all.map((one) => one.getAttribute('data-waiting')))
}

async function influenceTheTown(table: ScenarioTable) {
    await table.playCard('Influence')
    const lit = Object.keys(await table.litChips())
    expect(lit).toHaveLength(1)
    await table.pressPick(lit[0])
}

scenario(
    'R-3.8, R-4.5.3 an Influence that takes a place: the seat taking it and the one outranked each show once at a time, there and by Undo',
    'influence-takes-a-place',
    async (table) => {
        await table.boardAtRest()
        expect(await waitingNow(table)).toEqual(Before)
        const taken = await seatsSeen(table.page, async () => {
            await influenceTheTown(table)
            await table.boardAtRest()
        })
        expect(await waitingNow(table)).toEqual(After)
        expectEachOnce(taken)
        const undone = await seatsSeen(table.page, async () => {
            await table.press(table.undo())
            await table.boardAtRest()
        })
        expect(await waitingNow(table)).toEqual(Before)
        expectEachOnce(undone)
    }
)

scenario(
    'R-3.8, R-4.5.3 an Influence that takes a place, stepped back and forward in History: each seat shows once at a time',
    'influence-takes-a-place',
    async (table) => {
        await influenceTheTown(table)
        await table.boardAtRest()
        // The first press only enters History, at the state it stands in.
        await table.press(stepBack(table.page))
        for (const [step, waits] of [
            [stepBack, Before],
            [stepForward, After]
        ] as const) {
            const stepped = await seatsSeen(table.page, async () => {
                await table.press(step(table.page))
                await table.boardAtRest()
            })
            expect(await waitingNow(table)).toEqual(waits)
            expectEachOnce(stepped)
        }
    }
)

scenario(
    'Contract, Guild standings: a seat watching another’s Guild turn sees the small markers all through it',
    'standings-crowded',
    async (table) => {
        const waits = ['merchant:p4', 'merchant:p5']
        await table.showSeat('p3')
        await table.boardAtRest()
        expect(await waitingNow(table)).toEqual(waits)
        const seen = await seatsSeen(table.page, async () => {
            await table.another('p1', {
                type: ActionType.GuildAction,
                guildId: 'merchant',
                fn: 'trade',
                params: { goods: ['iron', 'iron'] }
            })
            await table.boardAtRest()
        })
        expect(await waitingNow(table)).toEqual(waits)
        expectEachOnce(seen)
        expect(seen.filter(({ shown }) => shown.Dov !== 1 || shown.Esme !== 1)).toEqual([])
    }
)

scenario(
    'R-4.5.3 another seat watching the Influence sees the same seats wait, before and after',
    'influence-takes-a-place',
    async (table) => {
        await table.showSeat('p3')
        await table.boardAtRest()
        expect(await waitingNow(table)).toEqual(Before)
        const seen = await seatsSeen(table.page, async () => {
            await table.another('p1', { type: ActionType.Influence })
            await table.boardAtRest()
        })
        expect(await waitingNow(table)).toEqual(After)
        expectEachOnce(seen)
    },
    ['desktop']
)

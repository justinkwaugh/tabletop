import type { Locator } from '@playwright/test'
import { assertExists } from '@tabletop/common'
import { ActionType } from '@tabletop/feudum'
import { expect, test } from './errorWatch.js'
import { boxOf } from './helpers.js'
import { EveryWidth, meets } from './pressable.js'
import { openFixture, scenario, ScenarioTable, type Width } from './scenarioTable.js'

interface BandWatch {
    readonly words: Set<string>
    frames: number
    waited: number
    running: boolean
}

declare global {
    interface Window {
        feudumBand?: BandWatch
        feudumBoxes?: { readonly frames: BoxFrame[]; running: boolean }
        feudumNames?: { readonly alone: number[]; frames: number; faded: boolean; running: boolean }
        feudumSpoken?: { readonly said: string[]; unheard: number }
    }
}

/** What only a screen reader has is not seen. */
async function watchBand({ page }: ScenarioTable): Promise<void> {
    await page.evaluate(() => {
        const watch: BandWatch = { words: new Set<string>(), frames: 0, waited: 0, running: true }
        window.feudumBand = watch
        const read = () => {
            const band = document.querySelector('[data-turn-controls]')
            const title = band?.querySelector('[data-table-header] .title')
            const waiting = band?.querySelector('[data-header-waiting]')
            if (band && (waiting || title?.textContent?.trim() === 'Your turn')) {
                watch.frames += 1
                watch.waited += waiting ? 1 : 0
                const texts = document.createTreeWalker(band, NodeFilter.SHOW_TEXT)
                for (let text = texts.nextNode(); text; text = texts.nextNode()) {
                    const words = text.textContent?.trim()
                    const known = text.parentElement?.closest(
                        '.title, [data-header-waiting], [data-plate-place], .undo, .sr-only'
                    )
                    if (words && !known) {
                        watch.words.add(words)
                    }
                }
            }
            if (watch.running) {
                requestAnimationFrame(read)
            }
        }
        read()
    })
}

const bandSeen = ({ page }: ScenarioTable) =>
    page.evaluate(() => {
        const watch = window.feudumBand
        if (!watch) {
            throw new Error('The band is watched')
        }
        watch.running = false
        return { words: [...watch.words], frames: watch.frames }
    })

const Forest2 = 'space:space.forest.2'
const Forest3 = 'space:space.forest.3'
const Desert3 = 'space:space.desert.3'

const Cards: Readonly<
    Record<
        string,
        {
            readonly fixture: string
            readonly before?: (table: ScenarioTable) => Promise<void>
            readonly send: (table: ScenarioTable) => Promise<void>
        }
    >
> = {
    Tax: { fixture: 'cards-tax-plain', send: (table) => table.startCard('Tax') },
    Migrate: {
        fixture: 'cards-migrate',
        before: async (table) => {
            await table.playCard('Migrate')
            await table.pressPick(Desert3)
        },
        send: (table) => table.press(table.popupRowStarting('Monk, '))
    },
    Influence: {
        fixture: 'cards-merchant-under-marker',
        before: (table) => table.playCard('Influence'),
        send: (table) => table.pressPick(Forest2)
    },
    Improve: {
        fixture: 'cards-improve-town',
        before: async (table) => {
            await table.playCard('Improve')
            await table.pressPick(Forest3)
        },
        send: (table) => table.press(table.popupRow('Noble feudum'))
    },
    'Tend Landscape': {
        fixture: 'cards-tend-landscape',
        before: async (table) => {
            await table.playCard('Improve')
            await table.pressPick(Forest2)
            await table.press(table.popupRowStarting('Orchard'))
        },
        send: (table) => table.pressPick(Forest2)
    },
    Explore: {
        fixture: 'cards-explore-no-iron',
        before: (table) => table.playCard('Explore'),
        send: (table) =>
            table.press(table.page.locator('[data-writ-fan] [data-writ-offer] > button').last())
    },
    Harvest: {
        fixture: 'cards-harvest-beads',
        before: async (table) => {
            await table.playCard('Harvest')
            await table.pressPick(Desert3)
        },
        send: (table) =>
            table.press(table.popupRow('Favours: 6 onto the farm, 3 to you, beads turn to seals'))
    }
}

for (const [card, { fixture, before, send }] of Object.entries(Cards)) {
    scenario(
        `Contract, Playing a card: ${card} done and its turn passed, the band above the map holds only the turn’s words or the seat waited on, the plate and Undo`,
        fixture,
        async (table) => {
            await before?.(table)
            await watchBand(table)
            await send(table)
            await expect(table.headerWaiting()).toHaveText(/^Waiting on\s+(Bram|Cleo)$/)
            await table.settled()
            await expect
                .poll(() => table.page.evaluate(() => window.feudumBand?.waited ?? 0))
                .toBeGreaterThan(5)
            const { words, frames } = await bandSeen(table)
            expect(frames).toBeGreaterThan(10)
            expect(words).toEqual([])
        },
        ['desk', 'phone']
    )
}

const Waits: readonly (readonly [
    what: string,
    fixture: string,
    seat: string | undefined,
    on: string
])[] = [
    ['a card turn', 'conquer-asks', 'p3', 'Bram'],
    ['a Guild turn', 'guild-merchant-trade-watched', undefined, 'Ana'],
    ['an attacked seat asked to defend', 'conquer-asked-defend', 'p2', 'Ana'],
    ['a seat asked to defend, for a third', 'conquer-asked-defend', 'p3', 'Ana'],
    ['the military service question', 'conquer-service-ask', 'p3', 'Bram']
]
const waitTitle = (what: string) =>
    `Contract, Watching: ${what} reads “Waiting on” and the seat’s ringed chip in the turn band, and no sentence stands under it`

async function expectWaitsOn(
    table: ScenarioTable,
    seat: string | undefined,
    on: string
): Promise<void> {
    if (seat) {
        await table.showSeat(seat)
    }
    const line = table.headerWaiting()
    await expect(line).toHaveText(`Waiting on ${on}`)
    const chip = line.locator('[data-seat-chip]')
    await expect(chip).toHaveCount(1)
    expect(await chip.evaluate((one) => getComputedStyle(one).boxShadow)).not.toBe('none')

    const parts: readonly Locator[] = [line.locator('[data-waiting-words]'), chip]
    const band = await boxOf(table.page.locator('[data-table-header]'))
    const plate = await boxOf(table.page.locator('[data-own-plate]'))
    for (const part of parts) {
        const box = await boxOf(part)
        expect(box.x).toBeGreaterThanOrEqual(band.x)
        expect(box.y).toBeGreaterThanOrEqual(band.y)
        expect(box.y + box.height).toBeLessThanOrEqual(band.y + band.height)
        expect(meets(box, plate), 'clear of the plate').toBe(false)
        if ((await table.undo().count()) > 0) {
            expect(meets(box, await boxOf(table.undo())), 'clear of Undo').toBe(false)
        }
    }

    await watchBand(table)
    await expect.poll(() => table.page.evaluate(() => window.feudumBand?.frames ?? 0)).not.toBe(0)
    expect((await bandSeen(table)).words).toEqual([])

    await expect(table.spokenLine()).toContainText(`Waiting on ${on}.`)
    await expect(table.spokenLine()).toHaveClass(/^sr-only/)
    await expect(table.spokenLine()).toHaveAttribute('aria-live', 'polite')
}

for (const [what, fixture, seat, on] of Waits) {
    scenario(waitTitle(what), fixture, (table) => expectWaitsOn(table, seat, on), EveryWidth)
}

async function watchNames({ page }: ScenarioTable): Promise<void> {
    await page.evaluate(() => {
        const watch = { alone: new Array<number>(), frames: 0, faded: false, running: true }
        window.feudumNames = watch
        const shown = (one: Element) => Number(getComputedStyle(one).opacity)
        const read = () => {
            const words = document.querySelector('[data-waiting-words]')
            if (words) {
                const chips = [...document.querySelectorAll('[data-waiting-seat]')].map(shown)
                watch.frames += 1
                watch.faded ||= chips.some((chip) => chip < 1)
                watch.alone.push(shown(words) - Math.max(0, ...chips))
            }
            if (watch.running) {
                requestAnimationFrame(read)
            }
        }
        read()
    })
}

for (const [seat, then] of [
    ['p2', 'Your turn'],
    ['p3', 'Waiting on Bram']
]) {
    scenario(
        `Contract, Watching: “Waiting on” never stands without a name as the asked seat answers, before ${then}`,
        'conquer-asked-defend',
        async (table) => {
            await table.showSeat(seat)
            await expect(table.headerWaiting()).toHaveText('Waiting on Ana')
            await watchNames(table)
            await table.another('p1', {
                type: ActionType.AnswerAttack,
                flipDefend: true,
                revealsInfo: true
            })
            await expect(table.page.locator('[data-table-header]')).toContainText(
                then === 'Your turn' ? then : 'Bram'
            )
            await table.settled()
            const names = await table.page.evaluate(() => {
                if (window.feudumNames) {
                    window.feudumNames.running = false
                }
                return window.feudumNames
            })
            assertExists(names, 'The names are watched')
            expect(names.frames).toBeGreaterThan(5)
            expect(names.faded, 'the chip fades').toBe(true)
            expect(Math.max(...names.alone)).toBeLessThanOrEqual(0.01)
        },
        ['desk', 'phone']
    )
}

async function listen({ page }: ScenarioTable): Promise<void> {
    await page.evaluate(() => {
        const line = document.querySelector('[data-spoken-line]')
        if (!line) {
            throw new Error('The table has a spoken line')
        }
        const heard = { said: new Array<string>(), unheard: 0 }
        window.feudumSpoken = heard
        new MutationObserver(() => {
            heard.said.push(line.textContent ?? '')
            heard.unheard += line.closest('[inert]') ? 1 : 0
        }).observe(line, { childList: true, characterData: true, subtree: true })
    })
}

const heardBy = async ({ page }: ScenarioTable) => {
    const heard = await page.evaluate(() => window.feudumSpoken)
    assertExists(heard, 'The spoken line is listened to')
    return heard
}

scenario(
    'Contract, Watching: a screen reader hears once for each send whom the table waits on and what the last seat did',
    'conquer-asks',
    async (table) => {
        await table.playCard('Conquer')
        await table.pressPick('pawn:p1:1')
        await listen(table)
        const sword = table.page.locator('[data-fight-send] [role="button"]')
        await table.boardAtRest()
        await table.panTo(sword)
        await table.press(sword)
        await expect(table.headerWaiting()).toHaveText('Waiting on Ana')
        const asked = await heardBy(table)
        expect(asked.said).toEqual([expect.stringMatching(/^Waiting on Ana\. You attacked /)])

        await table.showSeat('p3')
        await listen(table)
        await table.another('p1', {
            type: ActionType.AnswerAttack,
            flipDefend: false,
            revealsInfo: true
        })
        await expect(table.headerWaiting()).toHaveText('Waiting on Bram')
        const answered = await heardBy(table)
        expect(answered.said).toEqual([expect.stringMatching(/^Waiting on Bram\. Ana /)])
        expect(asked.unheard + answered.unheard).toBe(0)
    },
    ['desk', 'phone']
)

interface BoxFrame {
    readonly band: readonly number[]
    readonly plate: readonly number[]
    readonly view: readonly number[]
    readonly waiting: boolean
    readonly slot: boolean
    readonly shown: number
}

async function watchBoxes({ page }: ScenarioTable): Promise<void> {
    await page.evaluate(() => {
        const watch = { frames: new Array<BoxFrame>(), running: true }
        window.feudumBoxes = watch
        const boxOf = (selector: string) => {
            const box = document.querySelector(selector)?.getBoundingClientRect()
            return box ? [box.x, box.y, box.width, box.height] : []
        }
        const read = () => {
            watch.frames.push({
                band: boxOf('[data-turn-controls]'),
                plate: boxOf('[data-own-plate]'),
                view: boxOf('[data-board-view]'),
                waiting: document.querySelector('[data-header-waiting]') !== null,
                slot: document.querySelector('[data-held-place], [data-bottom-hand]') !== null,
                shown: window.feudumSession.gameState.actionCount
            })
            if (watch.running) {
                requestAnimationFrame(read)
            }
        }
        read()
    })
}

async function boxesSeen({ page }: ScenarioTable): Promise<readonly BoxFrame[]> {
    const watch = await page.evaluate(() => {
        if (window.feudumBoxes) {
            window.feudumBoxes.running = false
        }
        return window.feudumBoxes
    })
    assertExists(watch, 'The boxes are watched')
    return watch.frames
}

const furthest = (from: readonly number[], to: readonly number[]) =>
    Math.max(...from.map((edge, at) => Math.abs(edge - to[at])))

function expectBandHolds(frames: readonly BoxFrame[]): void {
    const [first] = frames
    assertExists(first, 'The boxes are read before the send')
    const moved = (part: 'band' | 'view', edges: number, some = frames) =>
        Math.max(
            ...some.map((frame) =>
                furthest(first[part].slice(0, edges), frame[part].slice(0, edges))
            )
        )
    expect(first.band).toHaveLength(4)
    expect(frames.some(({ waiting }) => waiting)).toBe(true)
    const [band, view] = [moved('band', 4), moved('view', 3)]
    expect({ band: band <= 1, view: view <= 1 }, `band ${band} px, view ${view} px`).toEqual({
        band: true,
        view: true
    })
    const standing = frames.filter(({ slot }) => slot === first.slot)
    expect(moved('view', 4, standing), 'the view, its height too').toBeLessThanOrEqual(1)
    const emptied = frames.filter(({ slot }) => slot !== first.slot)
    for (const { view: box } of emptied) {
        expect(box[3], 'the view only grows as the slot empties').toBeGreaterThanOrEqual(
            first.view[3] - 1
        )
    }
}

const Sends: Readonly<
    Record<
        string,
        {
            readonly fixture: string
            readonly before: (table: ScenarioTable) => Promise<void>
            readonly send: (table: ScenarioTable) => Promise<void>
            readonly widths?: readonly Width[]
            readonly on?: string
        }
    >
> = {
    'a Move': {
        fixture: 'move-reach-two',
        before: async (table) => {
            await table.playCard('Move')
            await table.boardAtRest()
        },
        send: (table) => table.pressPick(Forest3),
        on: 'Bram'
    },
    'an Improve': {
        fixture: 'cards-improve-town',
        before: async (table) => {
            await table.playCard('Improve')
            await table.pressPick(Forest3)
        },
        send: (table) => table.press(table.popupRow('Noble feudum')),
        on: 'Bram',
        // At 1024 px a tile gained can send the plate to a line of its own.
        widths: ['desk', 'laptop', 'phone', 'sideways']
    },
    'a Conquer asked': {
        fixture: 'conquer-asks',
        before: async (table) => {
            await table.playCard('Conquer')
            await table.pressPick('pawn:p1:1')
            const sword = table.page.locator('[data-fight-send] [role="button"]')
            await table.boardAtRest()
            await table.panTo(sword)
        },
        send: (table) => table.press(table.page.locator('[data-fight-send] [role="button"]')),
        on: 'Ana'
    },
    'an answer to a Conquer': {
        fixture: 'conquer-asked-defend',
        before: (table) => table.showSeat('p2'),
        send: (table) =>
            table.another('p1', {
                type: ActionType.AnswerAttack,
                flipDefend: true,
                revealsInfo: true
            })
    }
}

async function expectSendHolds(
    table: ScenarioTable,
    { before, send, on }: (typeof Sends)[string]
): Promise<void> {
    await before(table)
    await table.settled()
    await watchBoxes(table)
    await send(table)
    await (on
        ? expect(table.headerWaiting()).toHaveText(`Waiting on ${on}`)
        : expect(table.page.locator('[data-table-header] .title')).toHaveText('Your turn'))
    await table.settled()
    await table.boardAtRest()
    expectBandHolds(await boxesSeen(table))
}

const holdsTitle = (what: string) =>
    `Contract, Watching: the turn band and the board’s view keep their boxes from before ${what} is sent until after it is done`
const MorePhones = [
    { width: 390, height: 844 },
    { width: 667, height: 375 }
] as const

for (const [what, steps] of Object.entries(Sends)) {
    scenario(
        holdsTitle(what),
        steps.fixture,
        (table) => expectSendHolds(table, steps),
        steps.widths ?? EveryWidth
    )
}

for (const viewport of MorePhones) {
    test.describe(`${viewport.width} x ${viewport.height}`, () => {
        test.use({ viewport, hasTouch: true, isMobile: true })
        for (const [what, steps] of Object.entries(Sends)) {
            test(holdsTitle(what), async ({ page }) => {
                await openFixture(page, steps.fixture)
                await expectSendHolds(new ScenarioTable(page, true), steps)
            })
        }
        for (const [what, fixture, seat, on] of Waits) {
            test(waitTitle(what), async ({ page }) => {
                await openFixture(page, fixture)
                await expectWaitsOn(new ScenarioTable(page, true), seat, on)
            })
        }
    })
}

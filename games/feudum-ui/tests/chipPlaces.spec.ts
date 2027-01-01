import { expect, test } from '@playwright/test'
import type { BoundingBox } from '@tabletop/common'
import { boxOf } from './helpers.js'
import { EveryWidth, expectLitFramed, expectPressable, meets } from './pressable.js'
import { boardsPrinted, NoPrint } from './printedBoards.js'
import { scenario, type ScenarioTable } from './scenarioTable.js'

/** In px. */
interface Part {
    readonly name: string
    readonly box: BoundingBox
}

interface BoardParts {
    readonly chips: readonly Part[]
    readonly others: readonly Part[]
}

const chipsOf = ({ page }: ScenarioTable) =>
    page.locator('[data-game-stack] [data-chip] > rect:first-of-type')
const crossesOf = ({ page }: ScenarioTable) =>
    page.locator('[data-game-stack] [data-decline] > circle')
const pressesOf = ({ page }: ScenarioTable) =>
    page.locator('[data-game-stack] :is([data-chip-press], [data-decline] [role="button"])')

async function partsOf(table: ScenarioTable): Promise<BoardParts> {
    return table.page.locator('[data-game-stack]').evaluate((view): BoardParts => {
        const partOf = (kind: string, shape: Element) => {
            const { x, y, width, height } = shape.getBoundingClientRect()
            const named = shape.closest('[aria-label]')?.getAttribute('aria-label') ?? ''
            return { name: `${kind} ${named}`.trim(), box: { x, y, width, height } }
        }
        const all = (kind: string, selector: string) =>
            [...view.querySelectorAll(selector)].map((shape) => partOf(kind, shape))
        return {
            chips: [
                ...all('chip', '[data-chip] > rect:first-of-type'),
                ...all('cross', '[data-decline] > circle')
            ],
            others: [
                ...all('piece', 'button:is([data-trade-role="lit"], [data-pair-role="lit"])'),
                ...all('tab', 'button[data-trade-role="lit"] [data-trade-tab]'),
                ...all('the tally', '[data-fight-tally]'),
                ...all('the played card', '[data-pick-card]'),
                // An upright phone's one grown board stands over the zoom row.
                ...(view.querySelector(
                    ':scope > [data-guild-pick-layer] :not([data-guild-pair])[data-guild-grown]'
                )
                    ? []
                    : all('zoom', 'button[aria-label^="Zoom "]'))
            ]
        }
    })
}

/** By a target past an edge of a phone's view, which glows for it, a chip need not stand whole. */
async function expectChipsClear(table: ScenarioTable, count: number): Promise<void> {
    await expect(chipsOf(table)).toHaveCount(count)
    await table.boardAtRest(chipsOf(table), crossesOf(table))
    const { chips, others } = await partsOf(table)
    const meeting = chips.flatMap((chip, index) =>
        [...chips.slice(index + 1), ...others]
            .filter((other) => meets(chip.box, other.box))
            .map((other) => `${chip.name} meets ${other.name}`)
    )
    expect(meeting).toEqual([])
    const crosses = (await crossesOf(table).count()) > 0 ? [crossesOf(table)] : []
    await expectLitFramed(table, [chipsOf(table), ...crosses])
    await expectPressable(table, pressesOf(table))
}

/** In px. */
const ByItsOwn = 5.5

/** A ring is its round line as drawn, without the glow or the empty corners about it. */
async function straysOf(table: ScenarioTable): Promise<{ measured: number; strays: string[] }> {
    return table.page.locator('[data-board-surface]').evaluate((surface, nearer) => {
        const drawn = (shape: Element) => shape.getBoundingClientRect()
        const offRing = (box: DOMRect, ring: DOMRect) => {
            const x = ring.left + ring.width / 2
            const y = ring.top + ring.height / 2
            const across = Math.max(0, box.left - x, x - box.right)
            const down = Math.max(0, box.top - y, y - box.bottom)
            return Math.hypot(across, down) - ring.width / 2
        }
        // A picked piece's ring is drawn raised with it.
        const lines = surface.querySelectorAll(
            '[data-pick][data-pick-role="lit"] > rect:first-of-type, [data-pick][data-pick-role="picked"] [data-pick-core] rect'
        )
        const rings = new Map(
            [...lines].map((line) => [
                line.closest('[data-pick]')?.getAttribute('data-pick'),
                drawn(line)
            ])
        )
        const measured = [...surface.querySelectorAll('[data-chip]')].flatMap((chip) => {
            const holder = chip.closest('[data-chip-of], [data-pick]')
            const of = holder?.getAttribute('data-chip-of') ?? holder?.getAttribute('data-pick')
            const body = chip.querySelector('rect')
            const own = of && rings.get(of)
            if (!body || !own) {
                return []
            }
            const box = drawn(body)
            const off = offRing(box, own)
            return [
                [...rings]
                    .filter(([name]) => name !== of)
                    .filter(([, ring]) => offRing(box, ring) < off + nearer)
                    .map(
                        ([name, ring]) =>
                            `${of}'s chip, ${Math.round(off)} px off it, ${Math.round(offRing(box, ring))} px off ${name}`
                    )
            ]
        })
        return { measured: measured.length, strays: measured.flat() }
    }, ByItsOwn)
}

const Harvested = {
    desk: { chips: 4, numbers: 0 },
    laptop: { chips: 4, numbers: 0 },
    tablet: { chips: 1, numbers: 3 },
    phone: { chips: 2, numbers: 0 },
    sideways: { chips: 4, numbers: 0 }
} as const

const numbersOf = ({ page }: ScenarioTable) =>
    page.locator('[data-board-surface] [data-chip="haul-count"]')

const ringsInView = ({ page }: ScenarioTable): Promise<number> =>
    page.locator('[data-board-view]').evaluate((board) => {
        const view = board.getBoundingClientRect()
        const rings = board.querySelectorAll(
            '[data-pick]:is([data-pick-role="lit"], [data-pick-role="picked"]) > rect:first-of-type'
        )
        return [...rings].filter((ring) => {
            const { left, right, top, bottom } = ring.getBoundingClientRect()
            return right > view.left && left < view.right && bottom > view.top && top < view.bottom
        }).length
    })

const zoom = ({ page }: ScenarioTable, name: 'Zoom in' | 'Zoom out') =>
    page.locator(`[data-board-view] button[aria-label="${name}"]`)

async function openGuild(table: ScenarioTable, guild: string, fn: 'trade' | 'push') {
    await table.playCard('Guild')
    await table.pressPick(`guild:${guild}`)
    await table.openOnGrown(fn)
}

scenario(
    'S44 R-4.2.4 Contract, Pick conventions: the chips that tame and their red crosses stand apart, whole in view',
    'guild-knight-trade',
    async (table) => {
        await openGuild(table, 'knight', 'trade')
        await table.press(table.tradePiece('row:seat'))
        await expectChipsClear(table, 2)
    },
    EveryWidth
)

scenario(
    'S42 R-4.6.1 Contract, Pick conventions: the Rows and the Columns chip stand clear, whole in view',
    'guild-farmer-push',
    async (table) => {
        test.skip(!boardsPrinted(), NoPrint)
        await openGuild(table, 'farmer', 'push')
        await table.pressPair('good:iron', 'good:iron', 'good:wood')
        await expectChipsClear(table, 2)
    },
    EveryWidth
)

for (const width of EveryWidth) {
    const { chips, numbers } = Harvested[width]
    scenario(
        "S21 R-4.1 Contract, Pick conventions: a Harvest's chips and the Farmer's favour stand clear, whole in view",
        'cards-harvest-farmer',
        async (table) => {
            await table.playCard('Harvest')
            await expectChipsClear(table, chips)
            await expect(numbersOf(table)).toHaveCount(numbers)
        },
        [width]
    )
}

scenario(
    'S21 R-4.1 Contract, Pick framing: held sideways, a Harvest’s chips stay by their own spaces as a hand zooms in, and on the whole table and back',
    'cards-harvest-farmer',
    async (table) => {
        await table.playCard('Harvest')
        await table.boardAtRest(chipsOf(table))
        const { chips } = Harvested.sideways
        await expect(chipsOf(table)).toHaveCount(chips)
        expect(await straysOf(table)).toEqual({ measured: chips, strays: [] })
        // Zoomed in, only a farm whose ring is past the view has no tab. The minus shows the whole
        // table, too small for the tabs: each farm there wears its number.
        const farms = await table.lit().and(table.page.locator('[data-pick^="space:"]')).count()
        for (const press of ['Zoom in', 'Zoom in', 'Zoom out', 'Zoom in'] as const) {
            await zoom(table, press).click()
            await table.boardAtRest(chipsOf(table))
            await expect(numbersOf(table), press).toHaveCount(press === 'Zoom out' ? farms : 0)
            const measured = press === 'Zoom out' ? 1 : await ringsInView(table)
            expect(measured, press).toBeGreaterThan(0)
            await expect.poll(() => straysOf(table), press).toEqual({ measured, strays: [] })
        }
    },
    ['sideways']
)

scenario(
    'S37 R-4.8.2 Contract, Pick conventions: a Conquer’s chips stand clear, and its picked target’s of the tally',
    'conquer-monster',
    async (table) => {
        await table.playCard('Conquer')
        await expectChipsClear(table, await chipsOf(table).count())
        await table.pressPick('monster:behemoth')
        await expectChipsClear(table, await chipsOf(table).count())
    },
    EveryWidth
)

scenario(
    'S36 R-4.8.2 Contract, Pick conventions: the attacker’s extras and their red crosses stand clear, whole in view',
    'conquer-commit-writs',
    async (table) => {
        await expectChipsClear(table, 5)
    },
    EveryWidth
)

scenario(
    'S40a R-4.10.2 Contract, Pick conventions: the Wine chips stand clear of the pieces still lit, whole in view',
    'guild-pick',
    async (table) => {
        await openGuild(table, 'merchant', 'trade')
        await table.press(
            table
                .grownGuild()
                .locator('[data-trade-piece][data-trade-role="lit"][aria-label^="Sulfur,"]')
                .first()
        )
        await expectChipsClear(table, 2)
        const { chips } = await partsOf(table)
        const stars = await table.grownGuild().locator('[data-rank-stars]').all()
        expect(stars.length).toBeGreaterThan(0)
        for (const marker of stars) {
            const box = await boxOf(marker)
            expect(chips.filter((chip) => meets(chip.box, box))).toEqual([])
        }
    },
    EveryWidth
)

scenario(
    'S49 R-4.7 Contract, Pick framing: a reeve offer’s chip and its red cross stand clear, whole in view',
    'reeve-asked',
    async (table) => {
        await expectChipsClear(table, 1)
    },
    EveryWidth
)

/** R-4.6.2 */
const Trades = [
    ['merchant', 'guild-pick'],
    ['alchemist', 'guild-pick'],
    ['noble', 'guild-noble-trade'],
    ['knight', 'guild-knight-trade'],
    ['monk', 'guild-monk-trade']
] as const

/**
 * On a phone the pieces' presses reach wider than the pieces: a finger on one price would buy the
 * other.
 */
async function tabsAstray(table: ScenarioTable): Promise<{ tabs: number; astray: string[] }> {
    const astray: string[] = []
    const tabs = await table.grownGuild().locator('button [data-trade-tab]').all()
    for (const tab of tabs) {
        const wrong = await tab.evaluate((element) => {
            const own = element.closest('button')
            const nameOf = (one: Element | null | undefined) =>
                one?.getAttribute('aria-label') ?? ''
            const box = element.getBoundingClientRect()
            const hit = element.ownerDocument
                .elementFromPoint(box.left + box.width / 2, box.top + box.height / 2)
                ?.closest('[data-guild-grown] button')
            const taken =
                hit && hit !== own ? [`${nameOf(own)}'s tab stands on ${nameOf(hit)}'s press`] : []
            const covers = [
                ...(element.closest('[data-guild-grown]')?.querySelectorAll('button') ?? [])
            ]
                .filter((one) => one !== own)
                .filter((one) => {
                    const other = one.getBoundingClientRect()
                    return (
                        Math.min(other.right, box.right) - Math.max(other.left, box.left) > 0.5 &&
                        Math.min(other.bottom, box.bottom) - Math.max(other.top, box.top) > 0.5
                    )
                })
                .map((one) => `${nameOf(own)}'s tab covers ${nameOf(one)}`)
            return [...taken, ...covers]
        })
        astray.push(...wrong)
    }
    return { tabs: tabs.length, astray }
}

for (const [guild, fixture] of Trades) {
    scenario(
        `R-4.6.2 Contract, Pick conventions: no price tab of the ${guild} covers another piece or its press`,
        fixture,
        async (table) => {
            await openGuild(table, guild, 'trade')
            await table.boardAtRest(table.grownGuild())
            const { tabs, astray } = await tabsAstray(table)
            expect(tabs).toBeGreaterThan(0)
            expect(astray).toEqual([])
        },
        EveryWidth
    )
}

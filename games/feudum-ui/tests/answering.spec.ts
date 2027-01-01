import { expect, type Locator } from '@playwright/test'
import type { BoundingBox } from '@tabletop/common'
import { boxOf } from './helpers.js'
import { expectFramed, expectPressable, expectTargetSize, meets, shapeOf } from './pressable.js'
import { scenario, type ScenarioTable, type Width } from './scenarioTable.js'

const AskedSizes: readonly Width[] = ['desk', 'phone', 'upright', 'sideways', 'narrow']
const Phones: readonly Width[] = ['phone', 'upright', 'sideways', 'narrow']

/**
 * In the Conquer fixtures Bram (p2) attacks Ana (p1); in the Starve ones Ana starves Bram's serf.
 */
const BramFarmer = 'pawn:p2:1'
const BramSerf = 'marker:space.forest.2:p2:serf'
const BramSeal = 'seal:space.forest.2:serf'

const onBoard = (table: ScenarioTable, selector: string) =>
    table.page.locator(`[data-board-surface] ${selector}`)
const chipPress = (table: ScenarioTable) =>
    onBoard(table, '[data-answer] [data-answer-chip] [data-chip-press]')
const crossPress = (table: ScenarioTable) =>
    onBoard(table, '[data-answer] [data-decline] [role="button"]')
const litCard = (table: ScenarioTable) =>
    table.page.locator('[data-hand-mode="answering"] [data-hand-card][data-picked] button.face')
const starveSend = (table: ScenarioTable) => onBoard(table, '[data-starve-send] [data-chip-press]')
const sealPress = (table: ScenarioTable) =>
    onBoard(table, `[data-pick="${BramSeal}"] [role="button"]`)

async function drawnOf(
    parts: Readonly<Record<string, Locator>>
): Promise<{ name: string; part: Locator; box: BoundingBox }[]> {
    const named = await Promise.all(
        Object.entries(parts).map(async ([name, all]) =>
            Promise.all(
                (await all.all()).map(async (part, index) => ({
                    name: `${name} ${index}`,
                    part,
                    box: await shapeOf(part)
                }))
            )
        )
    )
    return named.flat()
}

type Drawn = Awaited<ReturnType<typeof drawnOf>>

function meetings(drawn: Drawn, others: Drawn = []): string[] {
    return drawn.flatMap((one, index) =>
        [...drawn.slice(index + 1), ...others]
            .filter((other) => meets(one.box, other.box))
            .map((other) => `${one.name} meets ${other.name}`)
    )
}

const answerParts = (table: ScenarioTable): Readonly<Record<string, Locator>> => ({
    chip: onBoard(table, '[data-answer-chip] [data-chip] > rect:first-child'),
    cross: onBoard(table, '[data-answer] [data-decline] > circle'),
    tally: onBoard(table, '[data-tally-panel]'),
    raised: onBoard(table, '[data-pick-role="picked"] [data-pick-raised] > rect:first-child'),
    card: litCard(table)
})

for (const { fixture, chips } of [
    { fixture: 'conquer-asked-defend', chips: 1 },
    { fixture: 'conquer-asked-no-defend', chips: 0 },
    { fixture: 'starve-asked-defend', chips: 1 },
    { fixture: 'starve-asked-no-defend', chips: 0 }
] as const) {
    scenario(
        `R-3.14 Contract, Asked out of turn: ${fixture}: the chip, the cross, the tally and the raised piece stand whole and apart, each a finger's press on a phone`,
        fixture,
        async (table) => {
            const parts = answerParts(table)
            await expect(parts.chip).toHaveCount(chips)
            await expect(parts.cross).toHaveCount(1)
            await expect(parts.raised).toHaveCount(1)
            const attacked = fixture.startsWith('conquer')
            await expect(parts.tally).toHaveCount(attacked ? 1 : 0)
            await expect(parts.card).toHaveCount(chips)
            await table.boardAtRest(parts.cross, parts.raised)
            if (chips > 0) {
                await table.handAtRest()
                await expect(parts.card).toBeInViewport({ ratio: 0.99 })
                await expectPressable(table, parts.card)
            }
            const drawn = await drawnOf(parts)
            const named = (kind: string) => drawn.filter(({ name }) => name.startsWith(kind))
            await expectFramed(
                table,
                drawn.filter((one) => !named('card').includes(one)).map(({ part }) => part)
            )
            expect(meetings(drawn)).toEqual([])
            // A piece that rises may pass its neighbour.
            const attackers = await drawnOf({
                attacker: onBoard(
                    table,
                    attacked ? '[data-world^="pawn:p2:"]' : '[data-world^="pawn:p1:"]'
                )
            })
            expect(attackers.length).toBeGreaterThan(0)
            const still = drawn.filter((one) => !named('raised').includes(one))
            expect(meetings(still, attackers)).toEqual([])
            if (table.phone) {
                await expectTargetSize(table, chipPress(table).or(crossPress(table)).or(parts.card))
            }
        },
        AskedSizes
    )
}

const starveParts = (table: ScenarioTable): Readonly<Record<string, Locator>> => ({
    ring: onBoard(
        table,
        ':is([data-pick-role="lit"], [data-pick-role="picked"] [data-pick-raised]) > rect:first-child'
    ),
    tab: onBoard(table, '[data-chip="tab"] > rect:first-child'),
    send: onBoard(table, '[data-starve-send] [data-chip] > rect:first-child')
})

scenario(
    'R-3.13.2 Contract, Playing a card: the Starve’s chip is the Noble and the struck food its tab had, where the tab stood, and covers no lit target',
    'starve-asks',
    async (table) => {
        await table.playCard('Conquer')
        await table.boardAtRest()
        const lit = await drawnOf(starveParts(table))
        expect(lit.map(({ name }) => name)).toEqual(['ring 0', 'ring 1', 'tab 0', 'tab 1'])
        expect(meetings(lit)).toEqual([])
        await expectFramed(
            table,
            lit.map(({ part }) => part)
        )
        const pictures = (chip: Locator) =>
            chip.locator(':is([data-pawn-cube], [data-starved-food])')
        await expect(pictures(table.chip(BramSerf))).toHaveCount(2)

        await table.pressPick(BramSerf)
        await expect(starveSend(table)).toHaveCount(1)
        await expect(onBoard(table, '[data-starve-send] [data-starved-food]')).toHaveCount(1)
        await expect(pictures(onBoard(table, '[data-starve-send] [data-chip]'))).toHaveCount(2)
        await expect(table.chip(BramFarmer)).toHaveCount(1)
        await table.boardAtRest()
        const drawn = await drawnOf(starveParts(table))
        await expectFramed(
            table,
            drawn.map(({ part }) => part)
        )
        expect(meetings(drawn)).toEqual([])
        if (table.phone) {
            await expectTargetSize(table, starveSend(table))
        }
    },
    AskedSizes
)

scenario(
    'R-3.13.2 Contract, Watching: once sent, the starved marker is ringed in the starver’s colour for her and for a watcher',
    'starve-asks',
    async (table) => {
        await table.playCard('Conquer')
        await table.pressPick(BramSerf)
        await table.boardAtRest()
        await table.press(starveSend(table))
        await table.settled()
        const ana = await table.page.evaluate(() => window.feudumSession.paintOf('p1').fill)
        for (const seat of ['p1', 'p3']) {
            await table.showSeat(seat)
            const rings = await table
                .pick(BramSerf)
                .locator('rect[stroke]')
                .evaluateAll((all) => all.map((ring) => ring.getAttribute('stroke')))
            expect(rings.filter((stroke) => stroke !== 'none')).toEqual([ana])
        }
        await table.showSeat('p1')
        await expect(table.undo()).toBeVisible()
    },
    ['desk', 'phone']
)

scenario(
    'S39 R-3.14.2 The seal is a finger’s press on a phone, at rest and under a card’s pick, though it is drawn small',
    'starve-reclaim',
    async (table) => {
        const drawn = await boxOf(onBoard(table, `[data-pick="${BramSeal}"] > rect:first-child`))
        expect(drawn.width).toBeLessThan(44)
        // A press is sized for the map's scale, which a page just opened has yet to measure.
        await table.boardAtRest(sealPress(table))
        await expectTargetSize(table, sealPress(table))
        await table.playCard('Migrate')
        await table.boardAtRest(sealPress(table))
        await expectTargetSize(table, sealPress(table))
        await expectPressable(table, table.lit().locator('[role="button"]'))
    },
    Phones
)

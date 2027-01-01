import { expect, type Locator } from '@playwright/test'
import type { BoundingBox, GameAction } from '@tabletop/common'
import { ActionType } from '@tabletop/feudum'
import { boxOf, shot as shotOf } from './helpers.js'
import { ZoomRow } from './locators.js'
import { mapPlace, type MapPlace } from './mapPlace.js'
import { EveryWidth, expectPressable, expectTargetSize, meets } from './pressable.js'
import { scenario, type ScenarioTable, type Width } from './scenarioTable.js'

/**
 * R-3.15 In cards-repeat Ana (p1) forfeited Conquer, then played Defend, Move and Explore, and
 * holds Repeat with a saltpeter.
 */
const fan = (table: ScenarioTable) => table.page.locator('[data-hand-mode="replaying"]')
const litCards = (table: ScenarioTable) =>
    fan(table).locator('[data-hand-card] button.face:not([aria-disabled])')
const placed = (table: ScenarioTable, kind: string) =>
    table.playedSlot().locator(`[data-played-place="${kind}"]`)
const dejaVuChip = (table: ScenarioTable) => table.playedSlot().locator('[data-played-deja-vu]')
const dejaVuCross = (table: ScenarioTable) => table.playedSlot().locator('[data-played-decline]')

const sentActions = (table: ScenarioTable): Promise<GameAction[]> =>
    table.page.evaluate(() => window.feudumFixture.host.actions)

async function sentBy(table: ScenarioTable, press: () => Promise<void>): Promise<GameAction[]> {
    const before = (await sentActions(table)).length
    await press()
    await table.settled()
    return (await sentActions(table)).slice(before).filter(({ source }) => source === 'user')
}

const named = (actions: readonly GameAction[]) =>
    actions.map((action) => [
        action.type,
        Reflect.get(action, 'asRepeat'),
        Reflect.get(action, 'kind')
    ])

async function shot(table: ScenarioTable, name: string): Promise<void> {
    const size = table.page.viewportSize()
    await shotOf(table.page, `repeat-${name}-${size?.width ?? 0}x${size?.height ?? 0}`)
}

/** A carousel's dots stand for all of them. */
async function roundCards(table: ScenarioTable): Promise<(string | null)[]> {
    const dots = fan(table).locator('[data-hand-dots] [data-dot]')
    if ((await dots.count()) > 0) {
        return dots.evaluateAll((all) => all.map((dot) => dot.getAttribute('data-dot')))
    }
    return fan(table)
        .locator('[data-hand-card]')
        .evaluateAll((all) => all.map((card) => card.getAttribute('data-hand-card')))
}

/** A carousel brings it to the middle first. */
async function expectLitPressable(table: ScenarioTable, labels: readonly string[]) {
    for (const label of labels) {
        if (table.phone) {
            await table.bringToFocus(label.toLowerCase())
            await table.handAtRest()
        }
        await expectPressable(table, table.replayCard(label))
    }
}

async function expectInView(table: ScenarioTable, ...parts: readonly Locator[]) {
    await table.boardAtRest(...parts)
    for (const part of parts) {
        await expect(part).toBeInViewport()
    }
}

scenario(
    "S23 R-3.15 with Repeat in the slot the round's cards stand in the hand's place: Move and Explore lit and raised, Conquer and Defend dark",
    'cards-repeat',
    async (table) => {
        await table.playCard('Repeat')
        await expect(fan(table)).toBeVisible()
        expect(await roundCards(table)).toEqual(['conquer', 'defend', 'move', 'explore'])
        await expect(table.replayCard('Move')).toHaveAttribute('aria-label', 'Move')
        await expect(table.replayCard('Explore')).toHaveAttribute(
            'aria-label',
            'Explore · Déjà Vu · 1 saltpeter'
        )
        await expect(
            fan(table).locator('[data-hand-card="explore"] [data-deja-vu-tab]')
        ).toHaveCount(1)
        await expect(fan(table).locator('[data-hand-card="move"] [data-deja-vu-tab]')).toHaveCount(
            0
        )
        await expect(placed(table, 'repeat')).toBeVisible()
        await expect(table.forfeit()).toBeVisible()
        await expect(table.panel().locator('[data-rows="replays"]')).toHaveCount(0)
        await expect(table.panel()).not.toContainText('Déjà Vu')
        await expectInView(table, placed(table, 'repeat'), table.forfeit())
        await shot(table, 'fan')
        await expectLitPressable(table, ['Move', 'Explore'])
        await expectPressable(table, table.forfeit())
        for (const label of ['Conquer', 'Defend']) {
            await expect(table.replayCard(label)).toHaveAttribute('aria-disabled', 'true')
            if (table.phone) {
                await table.bringToFocus(label.toLowerCase())
            }
            // aria-disabled holds a test's press back, so it is forced: a hand's press still lands.
            const card = table.replayCard(label)
            const press = () =>
                table.phone
                    ? card.tap({ force: true })
                    : card.click({ force: true, position: { x: 6, y: 40 } })
            expect(await sentBy(table, press)).toEqual([])
            await expect(fan(table)).toBeVisible()
            await expect(placed(table, label.toLowerCase())).toHaveCount(0)
        }
    },
    EveryWidth
)

scenario(
    'S23 R-3.15 a lit Move stands beside Repeat (on a phone over it, Repeat peeking out); Undo before its first step puts it back',
    'cards-repeat',
    async (table) => {
        await table.playCard('Repeat')
        expect(await sentBy(table, () => table.replay('Move'))).toEqual([])
        await expect(fan(table)).toHaveCount(0)
        await expect(placed(table, 'move')).toBeVisible()
        await expect(table.playedSlot().locator('[data-steps-left]')).toHaveAttribute(
            'data-steps-left',
            '1'
        )
        const repeat = await boxOf(placed(table, 'repeat'))
        const move = await boxOf(placed(table, 'move'))
        // The tablet's touch hand is laid out as a desk's: only a phone stacks the two.
        if ((table.page.viewportSize()?.width ?? 0) < 1024) {
            expect(Math.round(move.x - repeat.x)).toBe(20)
        } else {
            expect(move.x).toBeGreaterThanOrEqual(repeat.x + repeat.width)
        }
        await expectInView(table, placed(table, 'repeat'), placed(table, 'move'), table.forfeit())
        await expectPressable(table, table.forfeit())
        await shot(table, 'move-picked')
        await table.press(table.undo())
        await expect(placed(table, 'move')).toHaveCount(0)
        await expect(fan(table)).toBeVisible()
        await expect(litCards(table).first()).toBeVisible()
        await expect(table.replayCard('Move')).not.toHaveAttribute('aria-disabled', 'true')
    },
    EveryWidth
)

scenario(
    'S23 R-3.15.2 Déjà Vu: Explore stands with its saltpeter chip and a red cross, still, sending nothing; the cross puts it back',
    'cards-repeat',
    async (table) => {
        const saltpeter = await table.goodsHeld('p1', 'saltpeter')
        await table.playCard('Repeat')
        expect(await sentBy(table, () => table.replay('Explore'))).toEqual([])
        await expect(placed(table, 'explore')).toBeVisible()
        await expect(dejaVuChip(table)).toHaveAttribute('aria-label', 'Déjà Vu · 1 saltpeter')
        await expect(dejaVuChip(table)).toBeEnabled()
        await expect(dejaVuCross(table)).toHaveAttribute('aria-label', 'Put Explore back')
        await expect(table.lit()).toHaveCount(0)
        await expectInView(table, dejaVuChip(table), dejaVuCross(table), table.forfeit())
        await expectPressable(table, dejaVuChip(table))
        await expectPressable(table, dejaVuCross(table))
        await shot(table, 'deja-vu-chip')
        expect(await table.goodsHeld('p1', 'saltpeter')).toBe(saltpeter)
        expect(await sentBy(table, () => table.press(dejaVuCross(table)))).toEqual([])
        await expect(placed(table, 'explore')).toHaveCount(0)
        await expect(fan(table)).toBeVisible()
        await expect(table.replayCard('Explore')).not.toHaveAttribute('aria-disabled', 'true')
        expect(await table.goodsHeld('p1', 'saltpeter')).toBe(saltpeter)
    },
    EveryWidth
)

scenario(
    "S23 R-3.15.2 Déjà Vu: Explore's chip sends the one Action, the deal; the saltpeter flies into the card; Undo and Forfeit go",
    'cards-repeat',
    async (table) => {
        const saltpeter = await table.goodsHeld('p1', 'saltpeter')
        await table.playCard('Repeat')
        await table.replay('Explore')
        let sent: GameAction[] = []
        const flights = await table.flightsOf(async () => {
            sent = await sentBy(table, () => table.press(dejaVuChip(table)))
        })
        expect(named(sent)).toEqual([[ActionType.Explore, 'deja-vu', undefined]])
        expect(flights.some((flight) => /^goods: .*[Ss]altpeter/.test(flight))).toBe(true)
        expect(await table.goodsHeld('p1', 'saltpeter')).toBe(saltpeter - 1)
        await expect(table.page.locator('[data-writ-fan] [data-writ-offer]').first()).toBeVisible()
        await expect(table.undo()).toHaveCount(0)
        await expect(table.forfeit()).toHaveCount(0)
        await expect(dejaVuChip(table)).toHaveCount(0)
        await shot(table, 'deja-vu-dealt')
    }
)

scenario(
    "S23 R-3.15.2 Déjà Vu on Migrate: the chip stages the saltpeter, the card's own picks follow, and its last press sends one Migrate",
    'repeat-deja-vu-migrate',
    async (table) => {
        await table.playCard('Repeat')
        await expect(table.replayCard('Migrate')).toHaveAttribute(
            'aria-label',
            'Migrate · Déjà Vu · 1 saltpeter'
        )
        await table.replay('Migrate')
        await expect(table.lit()).toHaveCount(0)
        await expectInView(table, dejaVuChip(table), dejaVuCross(table))
        await expectPressable(table, dejaVuChip(table))
        await expectPressable(table, dejaVuCross(table))
        expect(await sentBy(table, () => table.press(dejaVuChip(table)))).toEqual([])
        await expect(dejaVuChip(table)).toHaveCount(0)
        await expect(table.lit().first()).toBeVisible()
        await shot(table, 'deja-vu-migrate')
        const space = await table.lit().first().getAttribute('data-pick')
        const sent = await sentBy(table, async () => {
            await table.pressPick(space ?? '')
            await table.press(table.popup().getByRole('button').first())
        })
        expect(named(sent)).toEqual([[ActionType.Migrate, 'deja-vu', undefined]])
    },
    EveryWidth
)

scenario(
    'R-4.3-H3 short of a saltpeter with a tile held: the Déjà Vu chip is lit, its saltpeter ringed red and named as short',
    'repeat-deja-vu-short',
    async (table) => {
        await table.playCard('Repeat')
        await table.replay('Explore')
        await expect(dejaVuChip(table)).toHaveAttribute(
            'aria-label',
            'Déjà Vu · 1 saltpeter, short'
        )
        await expect(dejaVuChip(table)).toBeEnabled()
        await expect(dejaVuChip(table)).toHaveAttribute('data-played-deja-vu', 'short')
        await expect(table.page.locator('button[data-tile-pays]')).toHaveCount(0)
        await expect(dejaVuCross(table)).toBeEnabled()
        await shot(table, 'deja-vu-short')
    }
)

scenario(
    'R-3.15-H1 a Move forfeited this round is lit, and replays as its own card',
    'repeat-forfeited-move',
    async (table) => {
        await table.playCard('Repeat')
        expect(await roundCards(table)).toEqual(['move'])
        await expect(table.replayCard('Move')).toHaveAttribute('aria-label', 'Move')
        await expectLitPressable(table, ['Move'])
        await table.replay('Move')
        await expect(placed(table, 'move')).toBeVisible()
        await expect(table.playedSlot().locator('[data-steps-left]')).toHaveCount(1)
    },
    EveryWidth
)

scenario(
    'R-3.15 nothing to replay: Repeat lands with its Forfeit chip alone and no words; Forfeit sends the Repeat',
    'repeat-nothing',
    async (table) => {
        await table.playCard('Repeat')
        expect(await roundCards(table)).toEqual(['defend'])
        await expect(table.replayCard('Defend')).toHaveAttribute('aria-disabled', 'true')
        await expect(litCards(table)).toHaveCount(0)
        await expect(table.page.getByText('Nothing to replay')).toHaveCount(0)
        await expect(table.playedSlot().locator('button')).toHaveCount(1)
        await expectInView(table, placed(table, 'repeat'), table.forfeit())
        await expectPressable(table, table.forfeit())
        await shot(table, 'nothing')
        const sent = await sentBy(table, () => table.press(table.forfeit()))
        expect(named(sent)).toEqual([[ActionType.ForfeitCard, undefined, 'repeat']])
    },
    EveryWidth
)

scenario(
    'R-3.15 a game stored mid-replay shows from its State: the writs Déjà Vu drew, dealt beside the card, with no Undo',
    'repeat-deja-vu-dealt',
    async (table) => {
        await expect(table.page.locator('[data-writ-fan] [data-writ-offer]').first()).toBeVisible()
        await expect(table.undo()).toHaveCount(0)
        await expect(fan(table)).toHaveCount(0)
        await expect(dejaVuChip(table)).toHaveCount(0)
        await shot(table, 'stored-dealt')
    }
)

const EverySize: readonly Width[] = [
    'desk',
    'tablet',
    'slim',
    'phone',
    'upright',
    'sideways',
    'narrow'
]

const holdOf = (table: ScenarioTable) =>
    table.page.locator('.feudum-table').getAttribute('data-phone')
const cardIn = (table: ScenarioTable, kind: string) =>
    table.playedSlot().locator(`[data-played-card="${kind}"]`)
const chipsIn = (table: ScenarioTable) => table.playedSlot().locator('button.chip')

const drawnBox = (part: Locator): Promise<BoundingBox> =>
    part.evaluate((drawn) => {
        const { x, y, width, height } = drawn.getBoundingClientRect()
        return { x, y, width, height }
    })

/** Its glow counts as far as half its blur. */
const framedBox = (part: Locator): Promise<BoundingBox> =>
    part.evaluate((drawn) => {
        const { x, y, width, height } = drawn.getBoundingClientRect()
        const past = getComputedStyle(drawn)
            .boxShadow.split(/,(?![^(]*\))/)
            .map((shadow) => {
                const [, , blur = 0, spread = 0] = [...shadow.matchAll(/(-?[\d.]+)px/g)].map(
                    ([, px]) => Number(px)
                )
                return spread + blur / 2
            })
            .reduce((most, one) => Math.max(most, one), 0)
        return { x: x - past, y: y - past, width: width + 2 * past, height: height + 2 * past }
    })

/** R-3.15 Left to right. */
const drawnCards = async (table: ScenarioTable): Promise<BoundingBox[]> =>
    Promise.all((await fan(table).locator('[data-hand-card] .face').all()).map(drawnBox))

async function expectWhole(
    table: ScenarioTable,
    parts: readonly (readonly [string, BoundingBox])[]
): Promise<void> {
    const column = await boxOf(table.page.locator('[data-game-stack]'))
    const { width, height } = table.page.viewportSize() ?? { width: 0, height: 0 }
    const left = Math.max(0, column.x)
    const right = Math.min(width, column.x + column.width)
    const cut = parts
        .filter(
            ([, box]) =>
                box.x < left - 0.5 ||
                box.x + box.width > right + 0.5 ||
                box.y < -0.5 ||
                box.y + box.height > height + 0.5
        )
        .map(([name, { x, y, width: wide, height: tall }]) => {
            const edges = [x, y, x + wide, y + tall].map((edge) => edge.toFixed(1)).join(' ')
            return `${name}: ${edges} in ${left} to ${right}, ${height} high`
        })
    expect(cut).toEqual([])
}

async function expectMapStands(table: ScenarioTable, before: MapPlace, when: string) {
    const now = await mapPlace(table)
    expect(now.scale, `${when}: the map's size`).toBeCloseTo(before.scale, 4)
    expect(now.scale / now.rest, `${when}: the map against its rest`).toBeCloseTo(1, 2)
    const sides =
        (await holdOf(table)) === 'sideways'
            ? (['x', 'y', 'width'] as const)
            : (['x', 'y', 'width', 'height'] as const)
    for (const side of sides) {
        expect(Math.abs(now.view[side] - before.view[side]), `${when}: view ${side}`).toBeLessThan(
            1
        )
    }
}

for (const fixture of ['cards-repeat', 'repeat-forfeited-move', 'repeat-nothing'] as const) {
    scenario(
        `R-3.15 Contract, Playing a card: Repeat stands beside the round's cards, all of it whole on the screen and nothing over another's press, the map as it stood: ${fixture}`,
        fixture,
        async (table) => {
            const before = await mapPlace(table)
            await table.playCard('Repeat')
            await expect(fan(table)).toBeVisible()
            await table.handAtRest()
            await table.boardAtRest(table.playedSlot(), fan(table))
            await expectMapStands(table, before, 'the round’s cards up')
            await expect(table.page.locator('[data-writs-veil]')).toHaveCount(0)

            const repeat = await drawnBox(cardIn(table, 'repeat'))
            const forfeit = await drawnBox(table.forfeit())
            const cards = await drawnCards(table)
            const dots = fan(table).locator('[data-hand-dots]')
            const zoomRow = await boxOf(table.page.locator(ZoomRow))
            const parts: (readonly [string, BoundingBox])[] = [
                ['Repeat', await framedBox(cardIn(table, 'repeat'))],
                ['Forfeit', forfeit],
                ...cards.map((box, at) => [`card ${at}`, box] as const),
                ...((await dots.count()) > 0 ? [['the dots', await drawnBox(dots)] as const] : [])
            ]
            await expectWhole(table, parts)
            // The row cuts what passes its own edges, so a card there is not whole.
            if ((await dots.count()) > 0) {
                const row = await drawnBox(fan(table).locator('[data-hand-row]'))
                for (const card of cards) {
                    expect(card.x).toBeGreaterThanOrEqual(row.x - 0.5)
                    expect(card.x + card.width).toBeLessThanOrEqual(row.x + row.width + 0.5)
                }
            }
            for (const card of cards) {
                expect(meets(card, repeat), 'a card over Repeat').toBe(false)
                expect(meets(card, forfeit), 'a card over Forfeit').toBe(false)
                expect(meets(card, zoomRow), 'a card over the zoom row').toBe(false)
            }
            expect(meets(repeat, zoomRow), 'Repeat over the zoom row').toBe(false)

            await expectPressable(table, table.forfeit())
            await expectPressable(table, fan(table).locator('[data-enlarge]'))
            const folded = table.page.locator('[data-writs-fold]')
            if ((await folded.count()) > 0) {
                await expectPressable(table, folded)
            }
            if (table.phone) {
                await expectTargetSize(table, table.forfeit())
            }
        },
        EverySize
    )
}

scenario(
    'R-3.3, R-3.15 with a sulfur in the pouch the map keeps its size too, from the hand to the round’s cards',
    'repeat-forfeited-move',
    async (table) => {
        const without = await mapPlace(table)
        await table.page.evaluate(() =>
            window.feudumFixture.host.edit((state) => {
                state.getPlayerState('p1').pouch = 'sulfur'
            })
        )
        await table.page.evaluate(() => window.feudumFixture.reload())
        await expect(table.page.locator('[data-sulfur-token]')).toBeVisible()
        await expectMapStands(table, without, 'the sulfur in the pouch')
        await table.playCard('Repeat')
        await table.boardAtRest(table.playedSlot(), fan(table))
        await expectMapStands(table, without, 'the round’s cards up')
    },
    EverySize
)

scenario(
    "R-3.15 Contract, Desk layout: on a desk Repeat stands 18 px left of the round's cards, the two centred together under the map",
    'cards-repeat',
    async (table) => {
        await table.playCard('Repeat')
        await table.boardAtRest(table.playedSlot(), fan(table))
        const repeat = await drawnBox(cardIn(table, 'repeat'))
        const cards = await drawnCards(table)
        const left = Math.min(...cards.map(({ x }) => x))
        const right = Math.max(...cards.map(({ x, width }) => x + width))
        // A lit card is raised along its own lean, a pixel of it sideways.
        expect(Math.abs(left - repeat.x - repeat.width - 18)).toBeLessThan(1.5)
        const view = await boxOf(table.page.locator('[data-board-view]'))
        const middle = view.x + view.width / 2
        expect(Math.abs((repeat.x + right) / 2 - middle)).toBeLessThan(1.5)
    },
    ['desk', 'laptop']
)

scenario(
    'R-3.15 Contract, Phone layout: every card of the round brought to the middle leaves Repeat and the others drawn beside it whole',
    'cards-repeat',
    async (table) => {
        await table.playCard('Repeat')
        for (const kind of ['conquer', 'defend', 'move', 'explore']) {
            await table.bringToFocus(kind)
            await table.handAtRest()
            const row = await drawnBox(fan(table).locator('[data-hand-row]'))
            const repeat = await drawnBox(cardIn(table, 'repeat'))
            const cards = await drawnCards(table)
            for (const card of cards) {
                expect(card.x, kind).toBeGreaterThanOrEqual(row.x - 0.5)
                expect(card.x + card.width, kind).toBeLessThanOrEqual(row.x + row.width + 0.5)
                expect(meets(card, repeat), kind).toBe(false)
            }
            await expectWhole(
                table,
                cards.map((box, at) => [`${kind} in the middle, card ${at}`, box] as const)
            )
        }
    },
    ['tablet', 'slim', 'phone', 'upright', 'sideways', 'narrow']
)

scenario(
    'R-3.15 a card picked stands beside Repeat, on a phone over it, and Déjà Vu’s chips stand clear of both, the map as it stood',
    'cards-repeat',
    async (table) => {
        const before = await mapPlace(table)
        await table.playCard('Repeat')
        await table.replay('Explore')
        await table.boardAtRest(table.playedSlot())
        await expectMapStands(table, before, 'Explore picked')
        const repeat = await drawnBox(cardIn(table, 'repeat'))
        const explore = await drawnBox(cardIn(table, 'explore'))
        const hold = await holdOf(table)
        if (hold) {
            expect(Math.round(explore.x - repeat.x)).toBe(20)
        } else {
            expect(explore.x).toBeGreaterThanOrEqual(repeat.x + repeat.width)
        }
        const [salt, cross, flag] = await Promise.all(
            [dejaVuChip(table), dejaVuCross(table), table.forfeit()].map(drawnBox)
        )
        await expectWhole(table, [
            ['Repeat', await framedBox(cardIn(table, 'repeat'))],
            ['Explore', await framedBox(cardIn(table, 'explore'))],
            ['the saltpeter', salt],
            ['the cross', cross],
            ['Forfeit', flag]
        ])
        if (hold === 'sideways') {
            expect(salt.x + salt.width).toBeLessThanOrEqual(cross.x)
            expect(cross.x + cross.width).toBeLessThanOrEqual(repeat.x)
            expect(flag.x).toBeGreaterThanOrEqual(explore.x + explore.width)
        }
        await expectPressable(table, chipsIn(table))
        if (table.phone) {
            await expectTargetSize(table, chipsIn(table))
        }
        await expect(table.page.locator('[data-writs-veil]')).toHaveCount(0)
    },
    EverySize
)

/** R-3.15.2 */
async function expectDealt(table: ScenarioTable): Promise<void> {
    const offers = table.page.locator('[data-writ-fan] [data-writ-offer]')
    await expect(offers.first()).toBeVisible()
    await expect(table.page.locator('[data-writs-veil]')).toHaveCount(1)
    await table.boardAtRest(offers, table.playedSlot())
    for (const kind of ['repeat', 'explore']) {
        await expect(cardIn(table, kind)).toBeVisible()
        await expect(cardIn(table, kind)).not.toHaveAttribute('data-card-ended')
        await expect(cardIn(table, kind)).not.toHaveCSS('box-shadow', 'none')
    }
    await expect(chipsIn(table)).toHaveCount(0)
    await expect(table.undo()).toHaveCount(0)
    const played = await Promise.all(
        ['repeat', 'explore'].map((kind) => framedBox(cardIn(table, kind)))
    )
    const hold = await holdOf(table)
    const { width: across } = await boxOf(table.page.locator('[data-board-view]'))
    for (const offer of await offers.all()) {
        const box = await drawnBox(offer)
        for (const card of played) {
            expect(meets(box, card), 'a writ over a played card').toBe(false)
        }
        // An upright tablet's view is too narrow for two of 190 px, and draws them smaller.
        if (hold === 'upright' || across > 600) {
            await expect(offer).toHaveCSS('width', hold === 'upright' ? '98px' : '190px')
        }
    }
    await expectWhole(table, [
        ['Repeat', played[0]],
        ['Explore', played[1]]
    ])
}

function expectSamePlace(now: MapPlace, before: MapPlace) {
    expect(now.scale).toBeCloseTo(before.scale, 4)
    for (const side of ['x', 'y', 'width', 'height'] as const) {
        expect(Math.abs(now.view[side] - before.view[side]), `view ${side}`).toBeLessThan(1)
        expect(Math.abs(now.table[side] - before.table[side]), `map ${side}`).toBeLessThan(1)
    }
}

scenario(
    'R-3.15.2 Contract, Playing a card: Déjà Vu’s deal leaves the map its size and place, with no chip on Repeat nor Explore',
    'cards-repeat',
    async (table) => {
        await table.playCard('Repeat')
        await table.replay('Explore')
        await table.boardAtRest(table.playedSlot())
        const before = await mapPlace(table)
        const stood = await drawnBox(cardIn(table, 'explore'))
        await table.press(dejaVuChip(table))
        await expectDealt(table)
        expectSamePlace(await mapPlace(table), before)
        const stands = await drawnBox(cardIn(table, 'explore'))
        expect(Math.abs(stands.x - stood.x)).toBeLessThan(1)
        expect(Math.abs(stands.y - stood.y)).toBeLessThan(1)
    },
    EverySize
)

scenario(
    'R-3.15.2 a page loaded with Déjà Vu’s writs drawn stands as the deal left it: the map at its rest, no chip, no writ over a played card',
    'repeat-deja-vu-dealt',
    async (table) => {
        await expectDealt(table)
        const { scale, rest } = await mapPlace(table)
        expect(scale / rest).toBeCloseTo(1, 2)
    },
    EverySize
)

const writOffers = (table: ScenarioTable) =>
    table.page.locator('[data-writ-fan] [data-writ-offer]').first()

for (const [title, fixture, play, asked] of [
    [
        'R-3.15.2 Déjà Vu’s deal',
        'cards-repeat',
        async (table: ScenarioTable) => {
            await table.playCard('Repeat')
            await table.replay('Explore')
            await table.press(dejaVuChip(table))
        },
        writOffers
    ],
    [
        'R-3.9 an Explore played alone',
        'cards-explore',
        (table: ScenarioTable) => table.playCard('Explore'),
        writOffers
    ],
    [
        'R-3.7.5 a Move that asks for a voyage disc',
        'voyage-repeat',
        async (table: ScenarioTable) => {
            await table.playCard('Repeat')
            await table.replay('Move')
            await table.pressPick('space:space.forest.2')
        },
        (table: ScenarioTable) => table.pick('voyage:1')
    ]
] as const) {
    scenario(
        `Contract, Playing a card: ${title} leaves the map where a page loaded again finds it, its view as large`,
        fixture,
        async (table) => {
            await play(table)
            await expect(asked(table)).toBeVisible()
            await table.settled()
            const live = await mapPlace(table)
            await table.page.evaluate(() => window.feudumFixture.reload())
            await expect(asked(table)).toBeVisible()
            await table.boardAtRest(asked(table), table.playedSlot())
            expectSamePlace(await mapPlace(table), live)
        },
        EverySize
    )
}

scenario(
    'R-3.15.2 short of a saltpeter with a tile held, the chip that asks for one and the cross stand on Explore as the paid one’s do, and the cross puts it back',
    'repeat-deja-vu-short',
    async (table) => {
        const before = await mapPlace(table)
        await table.playCard('Repeat')
        await table.replay('Explore')
        await expect(dejaVuChip(table)).toHaveAttribute(
            'aria-label',
            'Déjà Vu · 1 saltpeter, short'
        )
        await expectPressable(table, dejaVuChip(table))
        await expectMapStands(table, before, 'Explore picked')
        await expectPressable(table, dejaVuCross(table))
        await table.press(dejaVuCross(table))
        await expect(fan(table)).toBeVisible()
        await expect(placed(table, 'explore')).toHaveCount(0)
    },
    EverySize
)

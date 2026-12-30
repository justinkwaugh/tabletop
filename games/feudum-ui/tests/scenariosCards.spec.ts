import { expect, type Locator } from '@playwright/test'
import { assertExists } from '@tabletop/common'
import { ActionType } from '@tabletop/feudum'
import { expectOverItsFarm } from './harvestPopup.js'
import { boxOf, reach, shot as shotOf } from './helpers.js'
import { scenario, ScenarioTable } from './scenarioTable.js'
import {
    chipSizeOn,
    EveryWidth,
    expectFramed,
    expectFramedOrMarked,
    expectPressable,
    meets,
    shapeOf
} from './pressable.js'
import { expectReplayLands, replayLast } from './replayWatch.js'
import { expectUndoEndedByTheDraw, watchUndo } from './undoWatch.js'

const Forest2 = 'space:space.forest.2'

/**
 * The popup's width against the max width its placement gave it, and the rows its pictures stand
 * in.
 */
async function popupFit(
    table: ScenarioTable
): Promise<{ readonly width: number; readonly maxWidth: number; readonly rows: number }> {
    return table.popup().evaluate((popup) => {
        const tops = [...popup.querySelectorAll('[data-picture]')].map((picture) =>
            Math.round(picture.getBoundingClientRect().top)
        )
        return {
            width: popup.getBoundingClientRect().width,
            maxWidth: Number.parseFloat(getComputedStyle(popup).maxWidth),
            rows: new Set(tops).size
        }
    })
}

async function shot(table: ScenarioTable, name: string): Promise<void> {
    const size = table.page.viewportSize()
    await shotOf(table.page, `${name}-${size?.width ?? 0}x${size?.height ?? 0}`)
}
const Forest3 = 'space:space.forest.3'
const Desert3 = 'space:space.desert.3'
const Desert4 = 'space:space.desert.4'
const StartingSpaces = [
    Forest2,
    Forest3,
    Desert3,
    Desert4,
    'space:space.badlands.1',
    'space:space.badlands.4'
]

function playedMark(panel: Locator, kind: string): Locator {
    return panel.locator('[data-card-mark]', {
        has: panel.page().locator(`[data-seat-card="${kind}"][data-card-played]`)
    })
}

const preview = (table: ScenarioTable, space: string) =>
    table.page.locator(
        `[data-board-surface] [data-marker-preview="${space.replace('space:', '')}"]`
    )

async function merchantPick(table: ScenarioTable): Promise<string> {
    const lit = await table.litChips()
    expect(
        Object.entries(lit).filter(([target, label]) => target.startsWith('space:') && label)
    ).toEqual([])
    const merchants = Object.keys(lit).filter((target) => target.startsWith('pawn:'))
    expect(merchants).toHaveLength(1)
    return merchants[0]
}

scenario(
    'S10 R-3.8, R-3.8.3 Influence: previews, the shilling chip, a space press sends',
    'cards-merchant-under-marker',
    async (table) => {
        await table.playCard('Influence')
        await expect(table.primary()).toHaveCount(0)
        const merchant = await merchantPick(table)
        await expect(table.chip(merchant)).toHaveAccessibleName('Money is Influence · 1 shilling')
        await expect(table.chip(merchant)).toHaveAttribute('data-chip', 'rose')
        await expect(preview(table, Forest2)).toHaveAttribute('data-preview-role', 'serf')
        // docs/phone-rendering.md, Motion stays still: a preview is a static highlight, a ring.
        const previews = table.page.locator('[data-board-surface] [data-marker-preview]')
        expect(
            await previews.evaluateAll(
                (all) => all.flatMap((one) => one.getAnimations({ subtree: true })).length
            )
        ).toBe(0)
        await expect(previews.locator('[data-preview-ring]')).toHaveCount(await previews.count())
        await table.pressPick(merchant)
        await expect(preview(table, Forest2)).toHaveAttribute('data-preview-role', 'ruler')
        await expect(table.chip(merchant)).toHaveCount(0)
        await table.press(table.undo())
        await expect(table.chip(merchant)).toHaveCount(1)
        await expect(preview(table, Forest2)).toHaveAttribute('data-preview-role', 'serf')
        await table.press(table.undo())
        await expect(table.playedSlot()).toHaveCount(0)
        await expect(table.card('Influence')).toBeVisible()

        await table.playCard('Influence')
        await table.pressPick(merchant)
        await table.pressPick(Forest2)
        await expect(table.undo()).toBeVisible()
        await expect(table.page.locator('[data-board-surface] [data-marker-preview]')).toHaveCount(
            0
        )
        await expect(table.hand()).toHaveCount(0)
    }
)

scenario(
    "S10 R-3.8-H1 a preview's cross leaves its space out",
    'cards-influence-two',
    async (table) => {
        await table.playCard('Influence')
        const previews = table.page.locator('[data-board-surface] [data-marker-preview]')
        await expect(previews).toHaveCount(2)
        await expect(previews.locator('[data-decline]')).toHaveCount(2)
        const dropped = (await previews.first().getAttribute('data-marker-preview')) ?? ''
        await table.press(previews.first().locator('[data-decline] [role="button"]'))
        await expect(previews).toHaveCount(1)
        await expect(previews.first()).not.toHaveAttribute('data-marker-preview', dropped)
        // With one space left, leaving it out is the Forfeit on the card: no cross.
        await expect(previews.locator('[data-decline]')).toHaveCount(0)
        const [kept] = Object.keys(await table.litChips())
        await table.pressPick(kept)
        await expect(table.undo()).toBeVisible()
        await expect(previews).toHaveCount(0)
    }
)

/** In px. */
const SideMargin = 4

async function expectCrossesUnderMarkers(table: ScenarioTable): Promise<void> {
    await table.boardAtRest()
    const previews = table.page.locator('[data-board-surface] [data-marker-preview]')
    const crosses = previews.locator('[data-decline]')
    const drawn = await previews.evaluateAll((all) =>
        all.map((preview) => {
            const boxOf = (element: Element | null | undefined) => {
                const { x, y, width, height } = (element ?? preview).getBoundingClientRect()
                return { x, y, width, height }
            }
            const space = preview.getAttribute('data-marker-preview') ?? ''
            return {
                space,
                marker: boxOf(preview.querySelector('[data-preview-ring]')),
                cross: boxOf(preview.querySelector('[data-decline] circle')),
                ring: boxOf(
                    document.querySelector(
                        `[data-board-surface] [data-pick="space:${space}"] [data-pick-core], [data-board-surface] [data-pick="space:${space}"]`
                    )
                )
            }
        })
    )
    expect(drawn.length).toBeGreaterThan(1)
    await expect(crosses).toHaveCount(drawn.length)
    const chips = await Promise.all(
        (await table.page.locator('[data-board-surface] [data-chip] > rect').all()).map(shapeOf)
    )
    const round = ({ x, y, width, height }: (typeof drawn)[number]['cross']) => ({
        x: x + width / 2,
        y: y + height / 2,
        radius: width / 2
    })
    const between = (one: ReturnType<typeof round>, other: ReturnType<typeof round>) =>
        Math.hypot(one.x - other.x, one.y - other.y) - one.radius - other.radius
    const { cross: across } = chipSizeOn(table)
    const view = await boxOf(table.page.locator('[data-board-view]'))
    const wrong: string[] = []
    for (const { space, marker, cross } of drawn) {
        expect(Math.abs(cross.width - across)).toBeLessThan(2)
        const under = round(marker).x
        const { radius } = round(cross)
        const least = view.x + SideMargin + radius
        const most = view.x + view.width - SideMargin - radius
        expect(Math.abs(round(cross).x - Math.min(most, Math.max(least, under)))).toBeLessThan(1)
        expect(cross.y).toBeGreaterThanOrEqual(marker.y + marker.height)
        for (const other of drawn) {
            if (between(round(cross), round(other.marker)) < 0) {
                wrong.push(`${space}'s cross meets ${other.space}'s marker`)
            }
            if (between(round(cross), round(other.ring)) < -1) {
                wrong.push(`${space}'s cross meets ${other.space}`)
            }
            if (other.space !== space && between(round(cross), round(other.cross)) < 0) {
                wrong.push(`${space}'s cross meets ${other.space}'s`)
            }
        }
        if (chips.some((chip) => meets(chip, cross))) {
            wrong.push(`${space}'s cross meets a chip`)
        }
    }
    expect(wrong).toEqual([])
    await expectFramedOrMarked(table, await crosses.locator('circle').all())
}

for (const fixture of ['cards-influence-two', 'cards-influence-money-two']) {
    scenario(
        `S10 R-3.8-H1 each red cross stands under its marker, over nothing (${fixture})`,
        fixture,
        async (table) => {
            await table.playCard('Influence')
            await expectCrossesUnderMarkers(table)
            await expectPressable(
                table,
                table.page.locator('[data-marker-preview] [data-decline] [role="button"]')
            )
        },
        EveryWidth
    )
}

scenario(
    'S10 R-3.8.3 the merchant’s shilling: the coin on its chip and its red cross, the marker clear of both',
    'cards-merchant-under-marker',
    async (table) => {
        await table.playCard('Influence')
        const merchant = await merchantPick(table)
        const marks = [
            table.chip(merchant).locator('> rect').first(),
            ...(await table.page.locator('[data-board-surface] [data-decline] circle').all()),
            ...(await table.page
                .locator('[data-board-surface] [data-marker-preview] [data-preview-ring]')
                .all())
        ]
        await expectFramed(table, marks)
        const boxes = await Promise.all(marks.map(shapeOf))
        const over = boxes.flatMap((one, index) =>
            boxes.slice(index + 1).filter((other) => meets(one, other))
        )
        expect(over).toEqual([])
    },
    EveryWidth
)

scenario(
    'S10 R-3.8-H1 short of markers: none stands on a space, the one left is over the card; a press places it',
    'cards-influence-short',
    async (table) => {
        await table.playCard('Influence')
        expect(Object.keys(await table.litChips()).length).toBeGreaterThan(1)
        await expect(preview(table, Forest2)).toHaveCount(0)
        await expect(table.page.locator('[data-board-surface] [data-marker-preview]')).toHaveCount(
            0
        )
        await expect(table.page.locator('[data-markers-left]')).toHaveCount(1)
        await expectPressable(table, litButtons(table))
        const [space] = Object.keys(await table.litChips())
        const flights = await table.flightsOf(() => table.pressPick(space))
        expect(flights.filter((flight) => flight.startsWith('markers:'))).toHaveLength(1)
        await expect(table.undo()).toBeVisible()
    },
    EveryWidth
)

scenario(
    'S10 R-1.1, R-3.8.3 short of markers: the merchant’s shilling places its own, and Done sends it alone',
    'cards-influence-money-short',
    async (table) => {
        const forfeit = table.page.locator('[data-played-forfeit]')
        const done = table.page.locator('[data-played-done]')
        await table.playCard('Influence')
        const merchant = await merchantPick(table)
        await expect(table.chip(merchant)).toHaveAccessibleName('Money is Influence · 1 shilling')
        await expect(table.page.locator('[data-markers-left="2"]')).toHaveCount(1)
        await expect(forfeit).toHaveCount(1)
        await expect(done).toHaveCount(0)
        await expectFramed(table, [
            table.chip(merchant).locator('> rect').first(),
            ...(await table.page.locator('[data-board-surface] [data-decline] circle').all())
        ])

        await table.pressPick(merchant)
        await expect(preview(table, Forest2)).toHaveAttribute('data-preview-role', 'ruler')
        await expect(table.chip(merchant)).toHaveCount(0)
        await expect(table.page.locator('[data-markers-left="1"]')).toHaveCount(1)
        await expect(forfeit).toHaveCount(0)
        await expectPressable(table, done)

        const flights = await table.flightsOf(() => table.press(done))
        // The ruler's rank moves with it: those markers are named with their stars.
        expect(
            flights.filter((flight) => /^markers: .* influence marker$/.test(flight))
        ).toHaveLength(1)
        await expect(table.undo()).toBeVisible()
    },
    EveryWidth
)

scenario('S11 R-3.13-H1 Forfeit only', 'cards-last-conquer', async (table) => {
    await expect(table.panel().locator('[data-rows="card"]')).toHaveCount(0)
    await expect(table.forfeit()).toHaveCount(1)
    await expect(table.forfeit()).toHaveAccessibleName('Forfeit')
    await expect(table.primary()).toHaveCount(0)
    await expect(table.panel().locator('[data-refusal-line]')).toHaveText("Can't be played last.")
    await table.press(table.forfeit())
    const panel = await table.seatPanel('p1')
    await expect(playedMark(panel, 'conquer')).toHaveAttribute('data-card-mark', 'forfeited')
    await table.closeSeatPanel()
})

scenario('S12 R-3.3 Two cards', 'cards-sulfur-pouch', async (table) => {
    await expect(table.panel().getByText('2 cards')).toHaveCount(0)
    await expect(table.twoCards()).toHaveAttribute('aria-pressed', 'false')
    await table.press(table.twoCards())
    await expect(table.twoCards()).toHaveAttribute('aria-pressed', 'true')
    await table.playCard('Tax')
    await expect(table.raised()).toHaveAttribute('data-hand-card', 'tax')
    await expect(table.playedSlot()).toHaveCount(0)
    await table.playCard('Tax')
    await expect(table.raised()).toHaveCount(0)
    await table.playCard('Tax')
    await table.playCard('Guild')
    await expect(table.hand()).toHaveCount(0)
    const played = table.playedSlot().locator('[data-played-card]')
    await expect(played).toHaveCount(2)
    expect(
        await played.evaluateAll((all) => all.map((one) => one.getAttribute('data-played-card')))
    ).toEqual(['tax', 'guild'])
    // Tax has nothing to answer: the second card's press sent it.
    await expect(table.playedSlot().locator('[data-played-card="tax"]')).toBeVisible()
    await expect(table.undo()).toBeVisible()
    const panel = await table.seatPanel('p1')
    await expect(panel.locator('[data-pouch][data-pouch-spent]')).toHaveCount(1)
    await table.closeSeatPanel()
})

scenario('S13 R-3.6 Migrate onto the board', 'cards-migrate', async (table) => {
    await table.playCard('Migrate')
    await expect(table.panel().locator('[data-rows="flow"] [data-row]')).toHaveCount(0)
    expect(await table.litChips()).toEqual({
        'pawn:p1:1': '',
        [Forest2]: '',
        ...Object.fromEntries(
            StartingSpaces.filter((space) => space !== Forest2).map((space) => [space, ''])
        )
    })
    await table.pressPick(Desert3)
    await expect(table.popup()).toBeVisible()
    await expect(table.popup().locator('[data-cost-tab]')).toHaveAttribute('aria-label', '1 food')
    await expect(table.popup().locator('[data-cost-tab] [aria-label="food"]')).toHaveCount(1)
    await expect(table.popup().locator('[data-cost-tab] [data-cost-count]')).toHaveCount(0)
    // The popup takes the side covering the fewest lit spaces. The table may still slide to bring
    // it into view.
    await table.settled()
    await table.boardAtRest(table.popup())
    expect(await table.litUnderPopup()).toEqual([])
    if (table.phone) {
        expect(await table.phonePopupPlace()).toEqual({
            touchingItsSpace: true,
            clearOfZoomRow: true,
            clearOfHandPlace: true
        })
    } else {
        expect(await table.pawnsUnderPopup()).toEqual([])
    }
    const view = await boxOf(table.page.locator('[data-board-view]'))
    const popup = await boxOf(table.popup())
    expect(popup.x).toBeGreaterThanOrEqual(view.x - 1)
    expect(popup.y).toBeGreaterThanOrEqual(view.y - 1)
    expect(popup.x + popup.width).toBeLessThanOrEqual(view.x + view.width + 1)
    expect(popup.y + popup.height).toBeLessThanOrEqual(view.y + view.height + 1)
    expect(await table.piecesNamed('rank:guild.monk')).toEqual([])
    await expect(table.popup().locator('[data-popup-dice] [data-die]')).toHaveCount(6)
    const flights = await table.flightsOf(() => table.press(table.popupRowStarting('Monk, ')))
    expect(flights).toContain("pawns: Ana's monk pawn")
    expect(await table.piecesNamed('rank:guild.monk')).toEqual(['rank:guild.monk.track.master'])
    await expect(table.undo()).toBeVisible()
    await table.press(table.undo())
    expect(await table.piecesNamed('rank:guild.monk')).toEqual([])
    await expect(table.inHand()).toHaveCount(4)
    expect(await table.piecesNamed('pawn:p1')).toHaveLength(1)
})

async function sentBy(table: ScenarioTable, press: () => Promise<void>) {
    const actions = () => table.page.evaluate(() => window.feudumFixture.host.actions)
    const before = (await actions()).length
    await press()
    return (await actions()).slice(before).filter(({ source }) => source === 'user')
}

async function askingAtDesert3(table: ScenarioTable): Promise<void> {
    await table.playCard('Migrate')
    await table.pressPick(Desert3)
    await expect(table.popup()).toHaveAttribute('data-board-popup', Desert3)
    await table.boardAtRest(table.popup())
}

const EveryHold = ['desktop', 'phone', 'sideways'] as const

scenario(
    'S13 Contract, Pick conventions: a press on a dim part of the board closes the popup of characters, sends nothing and leaves Migrate picked',
    'cards-migrate',
    async (table) => {
        await askingAtDesert3(table)
        expect(await table.mapDims()).toBe(true)
        expect(await sentBy(table, () => table.pressBare())).toEqual([])
        await expect(table.popup()).toHaveCount(0)
        await expect(table.playedSlot().locator('[data-played-card="migrate"]')).toBeVisible()
        expect(Object.keys(await table.litChips()).toSorted()).toEqual(
            ['pawn:p1:1', ...StartingSpaces].toSorted()
        )
    },
    EveryHold
)

scenario(
    'S13 Contract, Pick conventions: in full screen, with the food in hand, a press on the own plate closes the popup of characters, as one elsewhere on the board',
    'cards-migrate',
    async (table) => {
        await table.press(table.page.getByRole('button', { name: 'Enter full screen' }))
        await table.boardAtRest()
        await askingAtDesert3(table)
        const own = table.page.locator('[data-own-plate] [data-plate-cell]').first()
        const { x, y, width, height } = await boxOf(own)
        await (table.phone
            ? table.page.touchscreen.tap(x + width / 2, y + height / 2)
            : table.page.mouse.click(x + width / 2, y + height / 2))
        await expect(table.popup()).toHaveCount(0)
        await expect(table.playedSlot().locator('[data-played-card="migrate"]')).toBeVisible()
    },
    ['desktop', 'phone']
)

scenario(
    'S13 Contract, Pick conventions: a press on another lit space leaves the popup of characters open there',
    'cards-migrate',
    async (table) => {
        await askingAtDesert3(table)
        expect(await sentBy(table, () => table.pressPick(Desert4))).toEqual([])
        await expect(table.popup()).toHaveCount(1)
        await expect(table.popup()).toHaveAttribute('data-board-popup', Desert4)
    },
    EveryHold
)

scenario(
    'S13 S14 Contract, Pick conventions: a press on the seat’s own lit pawn closes the popup of characters and sends that pawn off, as one Migrate',
    'cards-migrate',
    async (table) => {
        await askingAtDesert3(table)
        const sent = await sentBy(table, () => table.pressPick('pawn:p1:1'))
        expect(sent).toEqual([
            expect.objectContaining({ type: ActionType.Migrate, playerId: 'p1', onto: 'off' })
        ])
        await expect(table.popup()).toHaveCount(0)
        expect(await table.piecesNamed('pawn:p1')).toEqual([])
    },
    EveryHold
)

scenario('S14 R-3.6 Migrate off', 'cards-migrate', async (table) => {
    await table.playCard('Migrate')
    expect(await table.litChips()).toMatchObject({ 'pawn:p1:1': '' })
    const flights = await table.flightsOf(() => table.pressPick('pawn:p1:1'))
    expect(flights).toContain("pawns: Ana's alchemist pawn")
    expect(await table.piecesNamed('pawn:p1')).toEqual([])
    await expect(table.inHand()).toHaveCount(0)
})

scenario(
    "S13 R-3.6 Migrate as the hand's last card: the space, then the character, sends it",
    'cards-last-migrate',
    async (table) => {
        await expect(table.playedSlot().locator('[data-played-card="migrate"]')).toBeVisible()
        expect(await table.litChips()).toMatchObject({ [Desert3]: '', [Forest3]: '' })
        await expect(table.cardSend()).toHaveCount(0)
        await table.pressPick(Desert3)
        await expect(table.popup()).toBeVisible()
        await expect(table.cardSend()).toHaveCount(0)
        const flights = await table.flightsOf(() => table.press(table.popupRowStarting('Monk, ')))
        expect(flights).toContain("pawns: Ana's monk pawn")
        expect(await table.piecesNamed('rank:guild.monk')).toEqual(['rank:guild.monk.track.master'])
        await expect(table.cardSend()).toHaveCount(0)
        await expect(table.undo()).toBeVisible()
    }
)

scenario(
    'S14 R-3.6.1 Migrate with every pawn on the map',
    'cards-migrate-all-on',
    async (table) => {
        await table.playCard('Migrate')
        await expect(table.flowLine()).toHaveText('No pawn in supply.')
        expect(Object.values(await table.litChips())).toEqual(['', '', ''])
        await table.pressPick('pawn:p1:3')
        expect(await table.piecesNamed('pawn:p1')).toHaveLength(2)
    }
)

async function expectEachPressable(table: ScenarioTable, targets: readonly string[]) {
    await table.boardAtRest()
    const onTop = await table.page.evaluate((names) => {
        return names.map((name) => {
            const press = document.querySelector(
                `[data-board-surface] [data-pick="${name}"] [role="button"]`
            )
            const rect = press?.getBoundingClientRect()
            const top = rect
                ? document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2)
                : null
            return { name, press: !!press && press === top }
        })
    }, targets)
    expect(onTop).toEqual(targets.map((name) => ({ name, press: true })))
}

scenario('S14 R-3.6 Migrate with two pawns on one space', 'cards-migrate-two-on', async (table) => {
    await table.playCard('Migrate')
    const pawns = Object.keys(await table.litChips()).filter((target) =>
        target.startsWith('pawn:p1:')
    )
    expect(pawns).toHaveLength(2)
    await expectEachPressable(table, pawns)
    const [, second = ''] = pawns
    await table.pressPick(second)
    expect(await table.piecesNamed('pawn:p1')).toHaveLength(1)
    await expect(table.page.locator(`[data-board-surface] [data-world="${second}"]`)).toHaveCount(0)
})

scenario(
    'S14 R-3.6 Migrate with three pawns on one space',
    'cards-migrate-all-on',
    async (table) => {
        await table.playCard('Migrate')
        const pawns = Object.keys(await table.litChips())
        expect(pawns).toHaveLength(3)
        await expectEachPressable(table, pawns)
        const [, middle = ''] = pawns
        await table.pressPick(middle)
        expect(await table.piecesNamed('pawn:p1')).toHaveLength(2)
        await expect(
            table.page.locator(`[data-board-surface] [data-world="${middle}"]`)
        ).toHaveCount(0)
    }
)

const litButtons = (table: ScenarioTable) => table.lit().locator('[role="button"]')
const popupButtons = (table: ScenarioTable) => table.popup().locator('[data-row] button')

scenario(
    'S15 R-3.9 Improve to a feudum: the tab, the popup of feudum discs; the pick sends',
    'cards-improve-town',
    async (table) => {
        await table.playCard('Improve')
        expect(await table.litChips()).toEqual({ [Forest3]: 'town to feudum · 1 seal' })
        await expect(table.panel().locator('[data-rows="modes"]')).toHaveCount(0)
        await expect(table.flowLine()).toHaveCount(0)
        await expect(table.chip(Forest3).locator('svg')).not.toHaveCount(0)
        await expectPressable(table, litButtons(table))
        await table.pressPick(Forest3)
        await expect(table.popup()).toHaveAttribute('data-popup-pictures', '')
        await expect(table.popup().locator('[data-row]')).toHaveCount(6)
        await expect(table.popup().locator('[data-popup-heading]')).toHaveCount(0)
        await expect(table.primary()).toHaveCount(0)
        await expect(table.cardSend()).toHaveCount(0)
        await expectPressable(table, popupButtons(table))
        await shot(table, 'improve-feudum-popup')
        await table.pressPick(Forest3)
        await expect(table.popup()).toHaveCount(0)
        await table.pressPick(Forest3)
        const disc = await table.scoreShown('p1')
        const scoreMotion = await table.scoreMotion('p1')
        const before = await table.page.locator(`[data-world="disc:space.forest.3"]`).innerHTML()
        const flights = await table.flightsOf(() => table.press(table.popupRow('Noble feudum')))
        expect(flights).toEqual(
            expect.arrayContaining([
                'board: disc:space.forest.3',
                scoreMotion,
                'tiles: forest tile, epoch I'
            ])
        )
        expect(await table.page.locator(`[data-world="disc:space.forest.3"]`).innerHTML()).not.toBe(
            before
        )
        await expect(table.undo()).toHaveCount(0)
        const panel = await table.seatPanel('p1')
        await expect(panel.locator('[data-supply-tile]')).toHaveCount(1)
        await table.closeSeatPanel()
        expect(await table.scoreShown('p1')).not.toBe(disc)
    },
    EveryWidth
)

scenario(
    'S15a R-3.9-H1 Improve a farm: two town discs as pictures, and the pick sends',
    'cards-improve-farm',
    async (table) => {
        await table.playCard('Improve')
        const chips = await table.litChips()
        const [farm] = Object.keys(chips)
        expect(chips).toEqual({ [farm]: 'farm to town · 1 iron' })
        await table.pressPick(farm)
        await expect(table.popup()).toHaveAttribute('data-popup-pictures', '')
        await expect(table.popup().locator('[data-popup-heading]')).toHaveCount(0)
        for (const back of ['farm', 'outpost']) {
            const choice = table.popupRow(`Town disc, back: ${back}`)
            await expect(choice).toHaveAccessibleName(`Town disc, back: ${back}`)
            await expect(choice).toHaveAttribute('data-picture', 'disc')
            expect(await choice.locator('[data-disc-back]').count()).toBe(1)
        }
        await expectPressable(table, popupButtons(table))
        await shot(table, 'improve-farm-popup')
        const flights = await table.flightsOf(() =>
            table.press(table.popupRow('Town disc, back: outpost'))
        )
        expect(flights).toContain(`board: disc:${farm.replace('space:', '')}`)
    },
    EveryWidth
)

scenario(
    'S16 R-4.3.2 Improve with a prohibited tile, epoch I',
    'cards-tile-gone-epoch-1',
    async (table) => {
        await table.playCard('Improve')
        await expect(table.flowLine()).toHaveCount(0)
        expect(await table.litChips()).toEqual({ [Forest3]: 'town to feudum · 1 seal' })
        await expect(table.stacksLit()).toHaveCount(0)
        await table.pressPick(Forest3)
        const flights = await table.flightsOf(() => table.press(table.popupRow('Monk feudum')))
        expect(flights).toContain('board: disc:space.forest.3')
        expect(flights.filter((flight) => flight.startsWith('tiles:'))).toEqual([])
        await expect(table.undo()).toBeVisible()
        const panel = await table.seatPanel('p1')
        await expect(panel.locator('[data-supply-tile]')).toHaveCount(0)
        await table.closeSeatPanel()
    }
)

scenario(
    'S16 R-4.3.2 Improve with a prohibited tile, epoch III: stacks lit with a 0 badge',
    'cards-tile-gone-epoch-3',
    async (table) => {
        await table.playCard('Improve')
        await table.pressPick(Forest3)
        await table.press(table.popupRow('Monk feudum'))
        await expect(table.flowLine()).toHaveCount(0)
        expect(await table.litChips()).toEqual({
            'stack:desert': 'no vp',
            'stack:badlands': 'no vp',
            'stack:mountain': 'no vp'
        })
        for (const stack of ['stack:desert', 'stack:badlands', 'stack:mountain']) {
            await expect(table.chip(stack).locator('[data-chip-badge]')).toHaveText('0')
            await expect(table.chip(stack)).toHaveAttribute('data-chip', 'cost-tab')
        }
        await table.boardAtRest()
        const stacks = ['desert', 'badlands', 'mountain']
        const tabs: { left: number; right: number }[] = []
        for (const region of stacks) {
            const tab = table.chip(`stack:${region}`).locator('> rect').first()
            const { x, y, width, height } = await shapeOf(tab)
            expect(Math.abs(height - 37)).toBeLessThan(4)
            const stack = await shapeOf(
                table.page.locator(`[data-board-surface] [data-world="stack:${region}"]`)
            )
            expect(y + height).toBeLessThan(stack.y + stack.height / 3)
            expect(Math.abs(x + width / 2 - stack.x - stack.width / 2)).toBeLessThan(2)
            tabs.push({ left: x, right: x + width })
        }
        for (const [index, { right }] of tabs.slice(0, -1).entries()) {
            expect(right).toBeLessThan(tabs[index + 1].left)
        }
        await expectFramed(
            table,
            stacks.map((region) =>
                table.page.locator(`[data-board-surface] [data-world="stack:${region}"]`)
            )
        )
        await expect(table.primary()).toHaveCount(0)
        await expect(table.cardSend()).toHaveCount(0)
        await expectPressable(table, litButtons(table))
        await shot(table, 'improve-earlier-tile')
        const flights = await table.flightsOf(() => table.pressPick('stack:desert'))
        expect(flights.filter((flight) => flight.startsWith('tiles:'))).toHaveLength(1)
        await expect(table.undo()).toHaveCount(0)
    },
    EveryWidth
)

scenario(
    'S17 R-3.9.3 TendLandscape: the popup of tiles, the fill, and Collect',
    'cards-tend-landscape',
    async (table) => {
        await table.playCard('Improve')
        await expect(table.panel().locator('[data-rows="modes"]')).toHaveCount(0)
        await expect(table.panel().locator('[data-rows="flow"]')).toHaveCount(0)
        expect(Object.keys(await table.litChips())).toEqual([Forest2])
        await table.pressPick(Forest2)
        await expect(table.popup()).toHaveAttribute('data-popup-pictures', '')
        await expect(table.popup().locator('[data-cost-tab]')).toHaveCount(1)
        await expectPressable(table, popupButtons(table))
        await shot(table, 'tend-popup')
        await table.press(table.popupRowStarting('Orchard'))
        await expect(table.popup()).toHaveCount(0)
        const preview = table.page.locator('[data-landscape-preview="space.forest.2"]')
        await expect(preview).toHaveAttribute('data-landscape-filled', '3')
        await expect(preview).toHaveAttribute('data-landscape-of', 'orchard')
        expect(await table.litChips()).toEqual({ [Forest2]: 'Collect 3 food · 1 to the ruler' })
        await expect(table.page.locator('[data-board-surface] [data-decline]')).toHaveCount(1)
        expect(await table.declinesInView()).toEqual([true])
        await expectPressable(
            table,
            table.page.locator(
                '[data-board-surface] [data-pick-role] [role="button"], [data-board-surface] [data-decline] [role="button"]'
            )
        )
        await shot(table, 'tend-collect')
        const seatFood = await table.goodsHeld('p2', 'food')
        const rulerFood = await table.goodsHeld('p1', 'food')
        const flights = await table.flightsOf(() => table.pressPick(Forest2))
        expect(flights.filter((flight) => flight === 'goods: food')).toHaveLength(3)
        expect(flights).toContain('tiles: orchard')
        expect(await table.piecesNamed('landscape:')).toEqual(['landscape:space.forest.2'])
        await expect(
            table.page.locator('[data-world="landscape:space.forest.2"] [aria-label="orchard"]')
        ).toBeAttached()
        await expect(table.page.locator('[data-landscape-preview]')).toHaveCount(0)
        expect(await table.goodsHeld('p2', 'food')).toBe(seatFood + 2)
        expect(await table.goodsHeld('p1', 'food')).toBe(rulerFood + 1)
        await expect(table.spokenLine()).toContainText(
            'You tended the orchard at the second forest from the left · filled 3 · +2 vp · collected: kept 2, paid Ana 1'
        )
    },
    EveryWidth
)

scenario(
    'S17 R-3.9.3 TendLandscape: the red cross leaves the goods',
    'cards-tend-landscape',
    async (table) => {
        await table.playCard('Improve')
        await table.pressPick(Forest2)
        await table.press(table.popupRowStarting('Orchard'))
        const seatFood = await table.goodsHeld('p2', 'food')
        const cross = table.page.locator('[data-board-surface] [data-decline] [role="button"]')
        const flights = await table.flightsOf(() => table.press(cross))
        expect(flights).toContain('tiles: orchard')
        expect(await table.goodsHeld('p2', 'food')).toBe(seatFood)
    }
)

const tendCross = (table: ScenarioTable) =>
    table.page.locator('[data-board-surface] [data-decline] [role="button"]')

scenario(
    'S17 R-3.9.3 TendLandscape with one tile: the popup offers it; the Collect chip sends',
    'cards-tend-one-tile',
    async (table) => {
        await table.playCard('Improve')
        await table.pressPick(Forest2)
        await expect(table.popup().locator('[data-row]')).toHaveCount(1)
        await expectPressable(table, popupButtons(table))
        await shot(table, 'tend-one-tile')
        await table.press(table.popupRowStarting('Orchard'))
        expect(await table.litChips()).toEqual({ [Forest2]: 'Collect 3 food · 1 to the ruler' })
        await expect(tendCross(table)).toHaveCount(1)
        await expect(table.page.locator('[data-played-send]')).toHaveCount(0)
        await shot(table, 'tend-one-tile-collect')
        const seatFood = await table.goodsHeld('p2', 'food')
        const flights = await table.flightsOf(() => table.pressPick(Forest2))
        expect(flights).toContain('tiles: orchard')
        expect(await table.goodsHeld('p2', 'food')).toBe(seatFood + 2)
    },
    ['desk', 'tablet', 'phone', 'sideways']
)

scenario(
    'S17 R-3.9.3 TendLandscape with one tile: the red cross sends, leaving the goods',
    'cards-tend-one-tile',
    async (table) => {
        await table.playCard('Improve')
        await table.pressPick(Forest2)
        await table.press(table.popupRowStarting('Orchard'))
        const seatFood = await table.goodsHeld('p2', 'food')
        const flights = await table.flightsOf(() => table.press(tendCross(table)))
        expect(flights).toContain('tiles: orchard')
        expect(await table.goodsHeld('p2', 'food')).toBe(seatFood)
    }
)

scenario(
    'S17a R-3.9.1, R-3.9.3 Improve or Tend Landscape: one pick lights both',
    'cards-improve-or-tend',
    async (table) => {
        await table.playCard('Improve')
        const chips = await table.litChips()
        expect(Object.keys(chips)).toHaveLength(2)
        expect(chips[Forest2]).toBe('Tend Landscape · 1 wood')
        const [farm] = Object.keys(chips).filter((target) => target !== Forest2)
        expect(chips[farm]).toMatch(/^(farm to town · 1 iron|outpost to farm · 1 wood)$/)
        await expect(table.panel().locator('[data-rows="modes"]')).toHaveCount(0)
        await shot(table, 'improve-or-tend')
        await expectPressable(table, litButtons(table))
        await table.pressPick(Forest2)
        await expect(table.popup().locator('[data-cost-tab]')).toHaveCount(1)
        await table.pressPick(Forest2)
        await expect(table.popup()).toHaveCount(0)
    },
    EveryWidth
)

const fanWrits = (table: ScenarioTable) =>
    table.page.locator('[data-writ-fan] [data-writ-offer] > button')
const magnifiers = (table: ScenarioTable) =>
    table.page.locator('[data-writ-fan] [data-writ-offer] [data-enlarge]')
const shovelsChip = (table: ScenarioTable) => table.page.locator('[data-played-shovels]')
const shovelsCross = (table: ScenarioTable) => table.page.locator('[data-played-decline]')

const drawPresses = (table: ScenarioTable) =>
    table.page.locator(
        '[data-writ-fan] [data-writ-offer] > button, [data-writ-fan] [data-enlarge], [data-played-in-hand] button.chip'
    )

scenario(
    'S18 R-X.2 Explore: Undo takes no press from the first writ in the air on',
    'cards-explore-no-iron',
    async (table) => {
        await watchUndo(table.page)
        await table.playCard('Explore')
        await expect(fanWrits(table)).toHaveCount(3)
        await expectUndoEndedByTheDraw(table.page)
    },
    EveryWidth
)

scenario(
    'S18 R-4.4.1 Explore: the card press deals the writs; a writ press keeps it',
    'cards-explore-no-iron',
    async (table) => {
        const flights = await table.flightsOf(() => table.playCard('Explore'))
        expect(flights.filter((flight) => flight.startsWith('writs:'))).toHaveLength(3)
        expect(flights).not.toContain('writs: Writ back')
        await expect(table.primary()).toHaveCount(0)
        await expect(table.forfeit()).toHaveCount(0)
        await expect(table.undo()).toHaveCount(0)
        await expect(fanWrits(table)).toHaveCount(3)
        await expect(magnifiers(table)).toHaveCount(3)
        await expect(table.panel().locator('[data-writ-offer]')).toHaveCount(0)
        await expect(table.playedSlot().locator('[data-played-card="explore"]')).toHaveCount(1)
        await expect(shovelsChip(table)).toHaveCount(0)
        await expectPressable(table, drawPresses(table))
        await shot(table, 'explore-deal')
        const kept = await fanWrits(table).last().getAttribute('aria-label')
        const keep = await table.flightsOf(() => table.press(fanWrits(table).last()))
        expect(keep.filter((flight) => flight.startsWith('writs:'))).toHaveLength(3)
        expect(keep).toContain(`writs: ${kept}`)
        await expect(table.page.locator('[data-writ-fan]')).toHaveCount(0)
        const panel = await table.seatPanel('p1')
        await expect(panel.locator('[data-deck-note]')).toHaveAttribute(
            'data-deck-note',
            'you know 2 under the deck'
        )
        await table.closeSeatPanel()

        await table.showSeat('p2')
        const seen = await table.seatPanel('p1')
        await expect(seen.locator('[data-writ-back]')).toHaveCount(1)
        await expect(seen.locator('[data-writ-face]')).toHaveCount(0)
        await expect(seen.locator('[data-deck-note]')).toHaveCount(0)
        await table.closeSeatPanel()
    },
    EveryWidth
)

scenario(
    'S18 R-4.4.1 Explore: a magnifier reads the writ',
    'cards-explore-no-iron',
    async (table) => {
        await table.playCard('Explore')
        const name = await fanWrits(table).first().getAttribute('aria-label')
        await table.press(magnifiers(table).first())
        await expect(table.page.locator('[data-table-layer="enlarged"]')).toBeVisible()
        await expect(fanWrits(table)).toHaveCount(3)
        expect(name).not.toBeNull()
    }
)

async function expectWholeDeal(table: ScenarioTable, writs: number): Promise<void> {
    await expect(fanWrits(table)).toHaveCount(writs)
    await expect(table.page.locator('[data-played-in-hand] [data-played-card]')).toBeInViewport({
        ratio: 1
    })
    // A mouse's magnifier is its small chip; a finger's presses are 44 px.
    const touch = await table.page.evaluate(() => matchMedia('(pointer: coarse)').matches)
    const view = await boxOf(table.page.locator('[data-board-view]'))
    for (const [at, writ] of (await fanWrits(table).all()).entries()) {
        await writ.evaluate((element) => element.scrollIntoView({ block: 'nearest' }))
        const box = await boxOf(writ)
        expect(box.x).toBeGreaterThanOrEqual(view.x)
        expect(box.x + box.width).toBeLessThanOrEqual(view.x + view.width)
        expect(box.y).toBeGreaterThanOrEqual(view.y)
        expect(box.y + box.height).toBeLessThanOrEqual(view.y + view.height)
        await expectPressable(table, writ)
        await expectPressable(table, magnifiers(table).nth(at))
        for (const press of touch ? [writ, magnifiers(table).nth(at)] : []) {
            const { across, down } = await reach(press)
            expect(across).toBeGreaterThanOrEqual(43)
            expect(down).toBeGreaterThanOrEqual(43)
        }
    }
}

scenario(
    'S18 R-4.4.1 Explore with five writs: each writ and its magnifier is a 44 px press',
    'cards-explore-five',
    async (table) => {
        await table.playCard('Explore')
        await expectWholeDeal(table, 5)
        await shot(table, 'explore-five-writs')
        const kept = await fanWrits(table).nth(2).getAttribute('aria-label')
        const keep = await table.flightsOf(() => table.press(fanWrits(table).nth(2)))
        expect(keep).toContain(`writs: ${kept}`)
    },
    ['desk', 'tablet', 'phone', 'sideways']
)

for (const [fixture, writs, name] of [
    ['cards-explore-six', 6, 'six'],
    ['cards-explore-most', 16, 'max']
] as const) {
    scenario(
        `S18 R-4.4.1 Explore with ${writs} writs: every writ whole over the map, every press its own`,
        fixture,
        async (table) => {
            await table.playCard('Explore')
            await expectWholeDeal(table, writs)
            await shot(table, `explore-${name}-writs`)
            const last = fanWrits(table).last()
            const kept = await last.getAttribute('aria-label')
            const keep = await table.flightsOf(() => table.press(last))
            expect(keep).toContain(`writs: ${kept}`)
        },
        ['desk', 'tablet', 'phone', 'sideways']
    )
}

scenario('S18 R-4.4.1 Explore: others see three backs', 'cards-explore', async (table) => {
    await table.showSeat('p2')
    const flights = await table.flightsOf(() =>
        table.another('p1', { type: ActionType.Explore, revealsInfo: true })
    )
    expect(flights.filter((flight) => flight.startsWith('writs:'))).toEqual([
        'writs: Writ back',
        'writs: Writ back',
        'writs: Writ back'
    ])
    await expect(table.page.locator('[data-writ-fan]')).toHaveCount(0)
    await expect(table.headerWaiting()).toHaveText('Waiting on Ana')
    await expect(table.headerWaiting().locator('[data-seat-chip]')).toHaveCount(1)
})

function joinsTheBack(table: ScenarioTable): boolean {
    const { width, height } = table.page.viewportSize() ?? { width: 0, height: 0 }
    return width < height && width < 768
}

scenario(
    'S19 R-3.10.2 Shovels & Swords: the chip and its cross on the played card, once a writ is kept',
    'cards-explore',
    async (table) => {
        await table.playCard('Explore')
        await expect(shovelsChip(table)).toHaveCount(0)
        await expect(shovelsCross(table)).toHaveCount(0)
        await table.press(fanWrits(table).last())
        await expect(table.page.locator('[data-kept-writs] [data-writ-offer]')).toHaveCount(1)
        await expect(shovelsChip(table)).toHaveAccessibleName(
            'Keep, then Shovels & Swords · 1 iron · draw 2 more'
        )
        await expectPressable(table, drawPresses(table))
        await shot(table, 'explore-shovels')
        const flights = await table.flightsOf(() => table.press(shovelsChip(table)))
        expect(flights.filter((flight) => flight.startsWith('writs:'))).toHaveLength(
            joinsTheBack(table) ? 3 : 2
        )
        await expect(fanWrits(table)).toHaveCount(2)
        await expect(shovelsChip(table)).toHaveCount(0)
        await table.press(fanWrits(table).last())
        await expect(table.page.locator('[data-writ-fan]')).toHaveCount(0)
    },
    EveryWidth
)

scenario(
    'S19 R-4.4-H1 Shovels & Swords with two tiles: the chip rings its iron red and asks, the tiles glow with no popup; the tile pressed sends',
    'cards-explore-two-tiles',
    async (table) => {
        await table.playCard('Explore')
        await table.press(fanWrits(table).first())
        await table.press(shovelsChip(table))
        const tiles = table.page.locator('button[data-tile-pays]')
        await expect(tiles).toHaveCount(2)
        await expect(tiles.first()).toHaveAccessibleName(/ tile pays 1 iron$/)
        await expect(tiles.first()).not.toHaveAttribute('title')
        await expect(shovelsChip(table)).toHaveAccessibleName(/1 iron, short/)
        await expect(tiles.first().locator('svg').first()).toBeVisible()
        await expectPressable(table, tiles)
        await shot(table, 'explore-cover')
        const flights = await table.flightsOf(() => table.press(tiles.last()))
        expect(flights.filter((flight) => flight.startsWith('writs:'))).toHaveLength(
            joinsTheBack(table) ? 3 : 2
        )
        await expect(tiles).toHaveCount(0)
        await expect(fanWrits(table)).toHaveCount(2)
    },
    ['desk', 'tablet', 'phone', 'sideways']
)

scenario('S19 R-3.10.2 Shovels & Swords: the cross keeps alone', 'cards-explore', async (table) => {
    await table.playCard('Explore')
    await table.press(fanWrits(table).first())
    await table.press(shovelsCross(table))
    await expect(table.page.locator('[data-writ-fan]')).toHaveCount(0)
    const panel = await table.seatPanel('p1')
    await expect(panel.locator('[data-deck-note]')).toHaveAttribute(
        'data-deck-note',
        'you know 2 under the deck'
    )
    await table.closeSeatPanel()
})

/** The supplied art fills its frame; the art drawn in code sits inside. */
async function tabPieceWidths(table: ScenarioTable, target: string): Promise<number[]> {
    return table
        .chip(target)
        .locator('svg')
        .evaluateAll((pieces) =>
            pieces.flatMap((piece) => {
                const frame = piece instanceof SVGSVGElement ? piece.getScreenCTM() : null
                return piece instanceof SVGSVGElement && frame
                    ? [Math.round(piece.width.baseVal.value * Math.hypot(frame.a, frame.b))]
                    : []
            })
        )
}

const goodPictures = (table: ScenarioTable) => table.popup().locator('[data-picture="good"]')
const popupCross = (table: ScenarioTable) => table.popup().locator('[data-popup-decline]')
const pips = (table: ScenarioTable, fill: 'filled' | 'empty') =>
    table.popup().locator(`[data-cost-pip="${fill}"]`)
const popupPresses = (table: ScenarioTable) =>
    table.popup().locator('[data-picture], [data-popup-decline], [data-popup-send]')

scenario(
    'S20 R-3.11 Harvest without a Farmer: the tab, two rows; the favours’ row sends',
    'cards-harvest-beads',
    async (table) => {
        await table.playCard('Harvest')
        expect(await table.litChips()).toEqual({ [Desert3]: 'Harvest 9' })
        await expect(table.chip(Desert3)).toHaveAttribute('data-chip', 'haul')
        const widths = await tabPieceWidths(table, Desert3)
        expect(widths).toHaveLength(3)
        if (table.page.viewportSize()?.width === 1440) {
            for (const width of widths) {
                expect(width).toBeGreaterThan(20)
            }
        }
        await expect(table.panel().locator('[data-rows="modes"]')).toHaveCount(0)
        await expectPressable(table, litButtons(table))
        await shot(table, 'harvest-tab')
        await table.pressPick(Desert3)
        await expect(table.popup().locator('[data-popup-ways]')).toHaveCount(1)
        await expect(table.popup().locator('[data-cost-tab]')).toHaveCount(0)
        await expect(table.popup().locator('[data-picture="harvest"]')).toHaveCount(2)
        await expect(table.popup().locator('[data-split="beads"]')).toHaveCount(1)
        await expect(table.primary()).toHaveCount(0)
        await expect(table.cardSend()).toHaveCount(0)
        await expectPressable(table, popupPresses(table))
        await expectFramed(table, [table.popup()])
        await shot(table, 'harvest-ways-popup')
        const before = await table.seatPanel('p1')
        await expect(before.locator('[data-supply-bead]')).toHaveCount(2)
        await table.closeSeatPanel()
        const flights = await table.flightsOf(() =>
            table.press(table.popupRow('Favours: 6 onto the farm, 3 to you, beads turn to seals'))
        )
        expect(flights.filter((flight) => /^goods: /.test(flight))).toHaveLength(9)
        expect(flights.filter((flight) => flight === 'token: good')).toHaveLength(0)
        expect(flights.filter((flight) => flight === 'seals: bead +2')).toHaveLength(2)
        await expect(table.popup()).toHaveCount(0)
        const left = await table.page
            .locator('[data-world^="good:space.desert.3:"]')
            .evaluateAll((pieces) =>
                pieces.map((piece) =>
                    Number(piece.querySelector('[data-good-count] text')?.textContent ?? 1)
                )
            )
        expect(left.reduce((sum, count) => sum + count, 0)).toBe(6)
        const panel = await table.seatPanel('p1')
        await expect(panel.locator('[data-supply-bead]')).toHaveCount(0)
        await expect(panel.locator('[data-seals]')).toHaveAttribute('data-seals', '2')
        await table.closeSeatPanel()
    },
    EveryWidth
)

scenario(
    'S20a R-3.11 Harvest without a Farmer: all onto the farm sends',
    'cards-harvest-beads',
    async (table) => {
        await table.playCard('Harvest')
        await table.pressPick(Desert3)
        const flights = await table.flightsOf(() =>
            table.press(table.popupRow('Harvest 9 onto the farm'))
        )
        expect(flights.filter((flight) => /^goods: /.test(flight))).toHaveLength(9)
        await expect(table.popup()).toHaveCount(0)
        await expect(table.undo()).toHaveCount(0)
    }
)

scenario(
    'S21 R-3.11.3 Inspect the Harvest: the Farmer glows; the farm press deals the goods face up',
    'cards-harvest-farmer',
    async (table) => {
        await table.playCard('Harvest')
        const farmer = table.page.locator(
            '[data-board-surface] [data-pick^="pawn:"][data-pick-role="picked"]'
        )
        await expect(farmer).toHaveCount(1)
        const pawn = await farmer.getAttribute('data-pick')
        assertExists(pawn, 'The Farmer is a pick')
        await expect(table.chip(pawn)).toHaveAccessibleName('Inspect the Harvest')
        await expect(table.chip(pawn).locator('svg')).toHaveCount(3)
        await expect(table.page.locator('[data-board-surface] [data-decline]')).toHaveCount(0)
        const chips = Object.values(await table.litChips())
        expect(chips).toHaveLength(3)
        for (const chip of chips) {
            expect(chip).toMatch(/^Harvest \d+$/)
        }
        await expectPressable(table, litButtons(table))
        await shot(table, 'harvest-farmer')
        await table.pressPick(Desert3)
        await expect(table.popup()).toHaveAttribute('data-board-popup', Desert3)
        // Seven goods, four across, fit over the farm on an upright phone too, so the frame is
        // asked for no room.
        await table.boardAtRest(table.popup())
        expect(await table.page.evaluate(() => window.feudumSession.popupRoom ?? 'none')).toBe(
            'none'
        )
        if ((table.page.viewportSize()?.width ?? 0) < 640) {
            await expectOverItsFarm(table)
        }
        await expect(goodPictures(table)).toHaveCount(7)
        await expect(pips(table, 'empty')).toHaveCount(2)
        await expect(popupCross(table)).toBeVisible()
        await expect(table.undo()).toHaveCount(0)
        await expect(goodPictures(table).and(table.page.locator(':disabled'))).toHaveCount(0)
        await expect(table.panel().locator('[data-rows="goods"]')).toHaveCount(0)
        await expectPressable(table, popupPresses(table))
        await expectFramed(table, [table.popup()])
        expect((await popupFit(table)).rows).toBe(2)
        await shot(table, 'harvest-inspect-popup')
        // A good press fills a pip, and the cross goes: favours are all or none.
        const free = table.popup().locator('[data-row]:not([data-row^="Sulfur"]) button:enabled')
        await table.press(free.first())
        await expect(pips(table, 'filled')).toHaveCount(1)
        await expect(popupCross(table)).toHaveCount(0)
        await expect(table.undo()).toBeVisible()
        await shot(table, 'harvest-inspect-picked')
        await table.press(
            table
                .popup()
                .locator(
                    '[data-row]:not([data-row^="Sulfur"]) button[aria-pressed="false"]:enabled'
                )
                .first()
        )
        await expect(table.popup()).toHaveCount(0)
    },
    EveryWidth
)

scenario(
    'S21 R-3.11.3 Inspect the Harvest: the red cross takes none',
    'cards-harvest-farmer',
    async (table) => {
        await table.playCard('Harvest')
        await table.pressPick(Desert3)
        const flights = await table.flightsOf(() => table.press(popupCross(table)))
        expect(flights.filter((flight) => /^goods: /.test(flight))).toHaveLength(7)
        await expect(table.page.locator('[data-plate-tag]')).toHaveCount(0)
        await expect(table.popup()).toHaveCount(0)
    }
)

scenario(
    'S21a R-3.11-H2 a short haversack: only its goods dealt, one pip for the favour left',
    'cards-harvest-short',
    async (table) => {
        await table.playCard('Harvest')
        await table.pressPick(Desert3)
        await expect(table.popup().locator('[data-cost-pip]')).toHaveCount(1)
        await expect(pips(table, 'empty')).toHaveCount(1)
        // R-3.11.3 However few ways there are, the seat picks.
        await expect(goodPictures(table)).not.toHaveCount(0)
        await expect(
            table.popup().locator('[data-picture="good"]:is([aria-pressed="true"], :disabled)')
        ).toHaveCount(0)
        await expect(table.popup().locator('[data-popup-send]')).toHaveCount(0)
        await expect(popupCross(table)).toBeVisible()
        await expectPressable(table, popupPresses(table))
        await shot(table, 'harvest-short')
        await table.press(
            table
                .popup()
                .locator('[data-row]:not([data-row^="Sulfur"]) [data-picture="good"]')
                .first()
        )
        await expect(table.popup()).toHaveCount(0)
    },
    EveryWidth
)

scenario(
    'S21a R-3.11-H2 a short haversack: the red cross takes no favour',
    'cards-harvest-short',
    async (table) => {
        await table.playCard('Harvest')
        await table.pressPick(Desert3)
        await table.press(popupCross(table))
        await expect(table.popup()).toHaveCount(0)
        await expect(table.page.locator('[data-plate-tag]')).toHaveCount(0)
    }
)

scenario(
    'S21b R-3.11-H2 none left for a favour: the farm press asks nothing',
    'cards-harvest-none-left',
    async (table) => {
        await table.playCard('Harvest')
        await table.pressPick(Desert3)
        await expect(table.popup()).toHaveCount(0)
        await expect(table.undo()).toHaveCount(0)
    }
)

const taxScroll = (table: ScenarioTable) => table.page.locator('[data-tax-scroll]')

/** R-3.12.1 */
async function markersInSupply(table: ScenarioTable): Promise<number> {
    const panel = await table.seatPanel('p1')
    const count = await panel.locator('[data-supply-markers]').getAttribute('data-supply-markers')
    await table.closeSeatPanel()
    return Number(count)
}

async function knightChip(table: ScenarioTable): Promise<string> {
    const lit = Object.keys(await table.litChips()).filter((target) => target.startsWith('pawn:'))
    expect(lit).toHaveLength(1)
    const [knight] = lit
    await expect(table.chip(knight)).toHaveAccessibleName('Reinforcements · +1 marker')
    await expect(table.page.locator('[data-board-surface] [data-decline]')).toHaveCount(1)
    return knight
}

scenario(
    'S22 R-3.12 Tax with nothing to answer: its press sends; the scroll shows it',
    'cards-sulfur-pouch',
    async (table) => {
        await table.startCard('Tax')
        await expect(taxScroll(table)).toBeVisible()
        await expect(taxScroll(table)).toHaveAttribute('data-tax-scroll', '2')
        await expect(taxScroll(table).locator('[data-tax-place]')).toHaveCount(1)
        await expect(table.primary()).toHaveCount(0)
        // It goes by itself as the card's rest ends.
        await table.settled()
        await expect(taxScroll(table)).toHaveCount(0)
        await expect(table.undo()).toBeVisible()
    }
)

scenario(
    'S22 R-3.12 a press anywhere closes the Tax scroll, which rolls up as it goes',
    'cards-sulfur-pouch',
    async (table) => {
        await table.startCard('Tax')
        await expect(taxScroll(table)).toBeVisible()
        await table.page.evaluate(() => {
            window.addEventListener(
                'pointerdown',
                () => {
                    requestAnimationFrame(() => {
                        const scroll = document.querySelector('[data-tax-scroll]')
                        document.body.dataset.rollingUp = String(
                            scroll?.getAnimations().length ?? 0
                        )
                    })
                },
                { once: true }
            )
        })
        await table.press(table.page.locator('[data-board-view]'))
        await expect(table.page.locator('body')).toHaveAttribute('data-rolling-up', '1')
        await expect(taxScroll(table)).toHaveCount(0)
    }
)

scenario(
    'S22 R-3.12.1, R-3.12-H1 Tax with Reinforcements: the chip on the Knight collects',
    'cards-tax-knight',
    async (table) => {
        const before = await markersInSupply(table)
        await table.playCard('Tax')
        await expect(table.primary()).toHaveCount(0)
        await expect(table.panel().locator('[data-rows]')).toHaveCount(0)
        await expect(taxScroll(table)).toHaveAttribute('data-tax-scroll', '4')
        const knight = await knightChip(table)
        const [chip, scroll, card] = await Promise.all([
            boxOf(table.chip(knight)),
            boxOf(taxScroll(table)),
            boxOf(table.playedSlot().locator('[data-played-card="tax"] > svg'))
        ])
        for (const [name, under] of [
            ['chip', chip],
            ['card', card]
        ] as const) {
            expect(
                under.x < scroll.x + scroll.width &&
                    scroll.x < under.x + under.width &&
                    under.y < scroll.y + scroll.height &&
                    scroll.y < under.y + under.height,
                name
            ).toBe(false)
        }
        await table.pressPick(knight)
        await expect(table.undo()).toBeVisible()
        await expect(table.hand()).toHaveCount(0)
        await expect(taxScroll(table)).toHaveCount(0)
        expect(await markersInSupply(table)).toBe(before + 1)
    }
)

scenario(
    'S22 R-3.12-H1 Tax with Reinforcements: the cross beside the chip declines',
    'cards-tax-knight',
    async (table) => {
        const before = await markersInSupply(table)
        await table.playCard('Tax')
        await knightChip(table)
        await table.press(table.page.locator('[data-board-surface] [data-decline] [role="button"]'))
        await expect(table.undo()).toBeVisible()
        expect(await markersInSupply(table)).toBe(before)
        await expect(table.page.locator('[data-board-surface] [data-decline]')).toHaveCount(0)
    }
)

async function userSentBy(
    table: ScenarioTable,
    press: () => Promise<void>
): Promise<{ readonly type: string; readonly [field: string]: unknown }[]> {
    const sent = () => table.page.evaluate(() => window.feudumFixture.host.actions)
    const before = (await sent()).length
    await press()
    await table.settled()
    return (await sent()).slice(before).filter(({ source }) => source === 'user')
}

scenario('S23 R-3.15 Repeat and Deja Vu', 'cards-repeat', async (table) => {
    await table.playCard('Repeat')
    // R-3.15
    await expect(table.panel().locator('[data-rows="replays"]')).toHaveCount(0)
    await expect(table.panel()).not.toContainText('Déjà Vu')
    await expect(table.replayCard('Move')).not.toHaveAttribute('aria-disabled', 'true')
    await expect(table.replayCard('Explore')).toHaveAttribute(
        'aria-label',
        'Explore · Déjà Vu · 1 saltpeter'
    )
    await expect(table.replayCard('Conquer')).toHaveAttribute('aria-disabled', 'true')
    await expect(table.replayCard('Defend')).toHaveAttribute('aria-disabled', 'true')
    const sent = await userSentBy(table, async () => {
        await table.replay('Move')
        await expect(table.playedSlot().locator('[data-played-card="move"]')).toBeVisible()
        await expect(table.playedSlot().locator('[data-played-card="repeat"]')).toBeVisible()
        await expect(table.flowLine()).toHaveCount(0)
        await expect(table.playedSlot().locator('[data-steps-left]')).toHaveAttribute(
            'data-steps-left',
            '1'
        )
        expect(await table.litChips()).toEqual({ [Forest3]: '', [Desert3]: '' })
        await table.pressPick(Desert3)
        await expect(table.popup()).toHaveCount(0)
        await expect(table.primary()).toHaveCount(0)
        // The last step opens Godspeed; its red cross turns it down and sends the Move.
        await table.press(
            table.page.locator('[data-board-surface] [data-decline] [role="button"]').first()
        )
    })
    expect(sent.map(({ type, asRepeat }) => [type, asRepeat])).toEqual([
        [ActionType.Move, 'repeat']
    ])
    const panel = await table.seatPanel('p1')
    await expect(playedMark(panel, 'repeat')).toHaveAttribute('data-card-mark', 'replayed Move')
    await table.closeSeatPanel()
})

scenario('S24 R-3.14.1 PlayDefend in turn', 'cards-defend', async (table) => {
    const before = await table.scoreShown('p1')
    // R-3.14.1 The +1 leaves from the played card.
    await table.page.evaluate(() => {
        const seen: { copy: DOMRect; card?: DOMRect }[] = []
        Object.assign(window, { defendFlight: seen })
        const sample = () => {
            const copy = document.querySelector('[data-flight-row="score"] [data-flight-side]')
            // A copy is drawn at the origin until its first frame places it.
            if (copy && copy.getBoundingClientRect().x > 0) {
                const card = document.querySelector('[data-played-of] [data-played-card="defend"]')
                seen.push({
                    copy: copy.getBoundingClientRect(),
                    ...(card ? { card: card.getBoundingClientRect() } : {})
                })
            }
            if (Reflect.get(window, 'defendFlight') === seen) {
                requestAnimationFrame(sample)
            }
        }
        requestAnimationFrame(sample)
    })
    const sent = await userSentBy(table, () => table.playCard('Defend'))
    expect(sent.map(({ type }) => type)).toEqual([ActionType.PlayDefend])
    const frames = await table.page.evaluate(() => {
        const seen = Reflect.get(window, 'defendFlight') as { copy: DOMRect; card?: DOMRect }[]
        Object.assign(window, { defendFlight: undefined })
        return seen.map(({ copy, card }) => ({
            x: copy.x + copy.width / 2,
            y: copy.y + copy.height / 2,
            card: card && { x: card.x, y: card.y, width: card.width, height: card.height }
        }))
    })
    const [start] = frames
    assertExists(start, 'The +1 flies')
    assertExists(start.card, 'The played card stands as the +1 leaves')
    expect(start.x).toBeGreaterThanOrEqual(start.card.x)
    expect(start.x).toBeLessThanOrEqual(start.card.x + start.card.width)
    expect(start.y).toBeGreaterThanOrEqual(start.card.y)
    expect(start.y).toBeLessThanOrEqual(start.card.y + start.card.height)
    await expect(table.panel()).not.toContainText('played Defend')
    await expect(table.panel()).not.toContainText('+1 vp')
    const panel = await table.seatPanel('p1')
    await expect(panel.locator('[data-seat-score]')).toHaveAttribute('data-seat-score', '1')
    await expect(panel.locator('[data-seat-card="defend"][data-card-played]')).toContainText(
        'Defend'
    )
    await table.closeSeatPanel()
    expect(await table.scoreShown('p1')).not.toBe(before)

    await table.showSeat('p2')
    const watched = await table.seatPanel('p1')
    const card = watched.locator('[data-seat-card="defend"][data-card-played]')
    await expect(card).toContainText('Defend')
    await expect(watched.locator('[data-glow]')).toHaveCount(0)
    await table.closeSeatPanel()
    await table.showSeat('p1')

    // Undo stands until the next seat acts.
    await table.press(table.undo())
    await table.settled()
    await expect(table.card('Defend')).toBeVisible()
    expect(await table.scoreShown('p1')).toBe(before)
})

scenario(
    'S64 R-3.9.3 Replay TendLandscape: the tile lands where its landscape is drawn',
    'cards-tend-landscape',
    async (table) => {
        await table.playCard('Improve')
        await table.pressPick(Forest2)
        await table.press(table.popupRowStarting('Orchard'))
        await table.pressPick(Forest2)
        expectReplayLands(await replayLast(table, '[data-world^="landscape:"]'))
    }
)

scenario(
    "S64 R-3.9 Replay Improve: the disc's new face is drawn where it turned",
    'cards-improve-town',
    async (table) => {
        await table.playCard('Improve')
        await table.pressPick(Forest3)
        await table.press(table.popupRow('Noble feudum'))
        expectReplayLands(await replayLast(table, '[data-world^="disc:"] [aria-label$=" feudum"]'))
    }
)

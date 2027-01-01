import { expect, type Locator } from '@playwright/test'
import type { BoundingBox } from '@tabletop/common'
import { boxOf, shot as shotOf } from './helpers.js'
import { enlarged } from './locators.js'
import {
    EveryWidth,
    expectFramed,
    expectFramedOrMarked,
    fitTheView,
    expectLitFramed,
    expectPressable,
    expectTargetSize,
    meets
} from './pressable.js'
import { repeatMove, voyageDisc } from './voyages.js'
import { scenario, type ScenarioTable } from './scenarioTable.js'
import { expectReplayLands, replayLast } from './replayWatch.js'

const Forest1 = 'space:space.forest.1'
const Forest2 = 'space:space.forest.2'
const Forest3 = 'space:space.forest.3'
const Desert1 = 'space:space.desert.1'
const Desert2 = 'space:space.desert.2'
const Desert4 = 'space:space.desert.4'
const Desert5 = 'space:space.desert.5'
const Badlands1 = 'space:space.badlands.1'
const Badlands3 = 'space:space.badlands.3'
const Mountain2 = 'space:space.mountain.2'

const trailOf = (table: ScenarioTable, step: number) =>
    table.page.locator(`[data-board-surface] [data-trail="${step}"]`)

/** R-3.7.1 */
const pips = (table: ScenarioTable) => table.page.locator('[data-played-slot] [data-steps-left]')
const done = (table: ScenarioTable) => table.page.locator('[data-played-done]')
const ghost = (table: ScenarioTable, piece: string) =>
    table.page.locator(`[data-board-surface] [data-staged-ghost="${piece}"]`)
const crossOf = (table: ScenarioTable, target: string) =>
    table.page.locator(
        `[data-board-surface] [data-pick="${target}"] [data-decline] [role="button"], [data-board-surface] [data-chip-of="${target}"] [data-decline] [role="button"]`
    )
const chipPressOf = (table: ScenarioTable, target: string) =>
    table.page.locator(
        `[data-board-surface] [data-pick="${target}"] [data-chip-press], [data-board-surface] [data-chip-of="${target}"] [data-chip-press]`
    )
const litButtons = (table: ScenarioTable) => table.lit().locator('[role="button"]')

const movesSent = (table: ScenarioTable) =>
    table.page.evaluate(
        () => window.feudumFixture.host.actions.filter(({ type }) => type === 'Move').length
    )

async function shot(table: ScenarioTable, name: string): Promise<void> {
    const size = table.page.viewportSize()
    await shotOf(table.page, `move-${name}-${size?.width ?? 0}x${size?.height ?? 0}`)
}

async function expectNoTray(table: ScenarioTable) {
    await expect(table.flowLine()).toHaveCount(0)
    await expect(table.primary()).toHaveCount(0)
    await expect(table.panel().locator('[data-rows="move"]')).toHaveCount(0)
}

async function pressAll(table: ScenarioTable, targets: Locator) {
    await expectLitFramed(table, [targets])
    await expectPressable(table, targets)
}

scenario(
    'S25 R-3.7.1 Reach: one step bright, two steps fainter with their count; pips and Forfeit on the card',
    'move-reach-two',
    async (table) => {
        await table.playCard('Move')
        await expectNoTray(table)
        // A lone movable piece is picked for the seat.
        await expect(table.pick('pawn:p1:1')).toHaveAttribute('data-pick-role', 'picked')
        for (const near of [Desert1, Desert4]) {
            await expect(table.pick(near)).toHaveAttribute('data-reach', '1')
            await expect(table.pick(near).locator('[data-reach-count]')).toHaveCount(0)
        }
        await expect(table.pick(Forest3)).toHaveAttribute('data-reach', '2')
        await expect(table.pick(Forest3).locator('[data-reach-count]')).toHaveText('2')
        const routes = table.page.locator('[data-board-surface] [data-reach-route]')
        await expect(routes.and(table.page.locator('[data-far]')).first()).toBeAttached()
        await expect(
            table.page.locator(
                '[data-board-surface] [data-reach-route="space.desert.3>space.desert.4"]'
            )
        ).not.toHaveAttribute('data-far')
        await expect(pips(table)).toHaveAttribute('data-steps-left', '2')
        await expect(pips(table).locator('[data-pip="left"]')).toHaveCount(2)
        await expect(table.forfeit()).toBeVisible()
        await expect(done(table)).toHaveCount(0)
        expect(await litKinds(table)).toEqual(['road'])
        await pressAll(table, litButtons(table))
        await expectPressable(table, table.forfeit())
        expect(await movesSent(table)).toBe(0)
        await shot(table, 'reach-two')
    },
    EveryWidth
)

const stagedWalk = (table: ScenarioTable) => [
    table.page.locator('[data-board-surface] [data-world="pawn:p1:1"]'),
    ghost(table, 'pawn:p1:1'),
    trailOf(table, 1).or(trailOf(table, 2))
]

/** Held sideways two steps' trail can be taller than the view, and the piece itself stays in it. */
async function expectStagedFramed(table: ScenarioTable): Promise<void> {
    const [piece, ...walked] = stagedWalk(table)
    await table.boardAtRest(piece, ...walked)
    const drawn = (await Promise.all([piece, ...walked].map((part) => part.all()))).flat()
    const hold = await table.page.locator('.feudum-table').getAttribute('data-phone')
    const fit =
        hold !== 'sideways' || (await fitTheView(table, await Promise.all(drawn.map(boxOf))))
    await expectFramedOrMarked(table, [table.lit(), piece, ...(fit ? walked : [])])
}

scenario(
    'S25 R-3.7.1 A far press stages each step: the piece stands there, a ghost where it stood; Undo brings it back',
    'move-reach-three',
    async (table) => {
        await table.playCard('Move')
        await expect(table.pick(Badlands1)).toHaveAttribute('data-reach', '3')
        await expect(table.pick(Forest2)).toHaveAttribute('data-reach', '3')
        await shot(table, 'reach-three')
        const before = await table.placeOf('pawn:p1:1')
        await table.pressPick(Forest3)
        await expect(trailOf(table, 1)).toHaveText('1')
        await expect(trailOf(table, 2)).toHaveText('2')
        expect(await movesSent(table)).toBe(0)
        await expect(ghost(table, 'pawn:p1:1')).toHaveCount(1)
        expect(await table.placeOf('pawn:p1:1')).not.toBe(before)
        await expect(pips(table)).toHaveAttribute('data-steps-left', '1')
        await expect(pips(table).locator('[data-pip="used"]')).toHaveCount(2)
        await expect(table.forfeit()).toHaveCount(0)
        await expect(done(table)).toBeVisible()
        await expectStagedFramed(table)
        await expectPressable(table, done(table))
        await expectTargetSize(table, done(table))
        await shot(table, 'staged')

        // The Undo spec times its run, frame by frame.
        const undo = table.undo()
        await (table.phone ? undo.tap() : undo.click())
        await table.settled()
        await expect(ghost(table, 'pawn:p1:1')).toHaveCount(0)
        expect(await table.placeOf('pawn:p1:1')).toBe(before)
        await expect(trailOf(table, 1)).toHaveCount(0)
        await expect(table.forfeit()).toBeVisible()
        await expect(done(table)).toHaveCount(0)

        await table.pressPick(Forest3)
        await table.press(done(table))
        expect(await movesSent(table)).toBe(1)
    },
    EveryWidth
)

scenario(
    'S25 R-3.7.1 The step press that spends the last step sends one Move',
    'move-reach-two',
    async (table) => {
        await table.playCard('Move')
        await table.pressPick(Forest3)
        await table.settled()
        expect(await movesSent(table)).toBe(1)
        await expect(table.lit()).toHaveCount(0)
    }
)

scenario(
    'S25 R-3.7.1 Steps and trail',
    'move-trail',
    async (table) => {
        await table.playCard('Move')
        await table.pressPick('pawn:p1:1')
        await expect(table.pick('pawn:p1:1')).toHaveAttribute('data-pick-role', 'picked')
        await expect(table.pick(Desert1)).toHaveAttribute('data-reach', '1')
        expect((await table.litChips())[Desert1]).toBe('')
        await table.pressPick(Desert1)
        await expect(trailOf(table, 1)).toHaveText('1')
        await expect(pips(table)).toHaveAttribute('data-steps-left', '2')
        await expect(table.pick('pawn:p1:1')).toHaveAttribute('data-pick-role', 'picked')
        await expectFramed(table, stagedWalk(table))
        expect((await table.litChips())[Badlands3]).toBe('')
        await expect(picturePress(table, 'space.badlands.3')).toHaveAttribute(
            'aria-label',
            'Place your ship'
        )
        await table.pressPick(Badlands3)
        await expect(trailOf(table, 2)).toHaveText('2')
        await expect(pips(table)).toHaveAttribute('data-steps-left', '1')
        await table.press(table.undo())
        await expect(trailOf(table, 2)).toHaveCount(0)
        await expect(trailOf(table, 1)).toHaveText('1')
        await expect(pips(table)).toHaveAttribute('data-steps-left', '2')
        await table.press(table.undo())
        await expect(trailOf(table, 1)).toHaveCount(0)
        await expect(pips(table)).toHaveAttribute('data-steps-left', '3')
        expect(await movesSent(table)).toBe(0)
    },
    ['desktop', 'phone', 'sideways']
)

scenario(
    'S25 R-4.2.4 A monster moves as a piece: its reach lights, a step stages, Done sends',
    'move-trail',
    async (table) => {
        await table.playCard('Move')
        await table.pressPick('monster:behemoth')
        await expect(table.pick('monster:behemoth')).toHaveAttribute('data-pick-role', 'picked')
        // A space one step off, so the step leaves steps to take.
        const near = await table
            .lit()
            .and(table.page.locator('[data-reach="1"]'))
            .first()
            .getAttribute('data-pick')
        expect(near).toMatch(/^space:/)
        await table.pressPick(near ?? '')
        await expect(trailOf(table, 1)).toHaveText('1')
        await expect(ghost(table, 'monster:behemoth')).toHaveCount(1)
        await table.press(done(table))
        expect(await movesSent(table)).toBe(1)
        await expect(ghost(table, 'monster:behemoth')).toHaveCount(0)
    },
    EveryWidth
)

const shipsHeld = async (table: ScenarioTable) => {
    const panel = await table.seatPanel('p1')
    const ship = panel.locator('[data-supply-vessel="ship"]')
    const ships = (await ship.count()) === 0 ? '0' : (await ship.innerText()).trim()
    await table.closeSeatPanel()
    return ships
}

const riding = (table: ScenarioTable) => table.page.locator('[data-world="pawn:p1:1"] [data-rides]')

const pictureTo = (table: ScenarioTable, spaceId: string) =>
    table.page.locator(`[data-board-surface] [data-way-picture][data-way-to="${spaceId}"]`)
const picturePress = (table: ScenarioTable, spaceId: string) =>
    pictureTo(table, spaceId).locator('[role="button"]')
const litRoute = (table: ScenarioTable, medium: string) =>
    table.page.locator(`[data-board-surface] [data-reach-route][data-route-medium="${medium}"]`)
async function litKinds(table: ScenarioTable): Promise<string[]> {
    await expect(table.page.locator('[data-route-key], [aria-label^="Route key"]')).toHaveCount(0)
    const kinds = await table.page
        .locator('[data-board-surface] [data-reach-route]:not([data-far])')
        .evaluateAll((routes) => routes.map((route) => route.getAttribute('data-route-medium')))
    return [...new Set(kinds.filter((kind) => kind !== null))].toSorted()
}

const vesselGroups = (table: ScenarioTable) =>
    (
        [
            ['picture', '[data-board-surface] [data-way-picture] [data-way-art]'],
            ['abandoned', '[data-board-surface] [data-world^="vessel:"] svg'],
            ['rider', '[data-board-surface] [data-rides]']
        ] as const
    ).map(([kind, selector]) => ({ kind, all: table.page.locator(selector) }))

async function vesselPictures(table: ScenarioTable): Promise<{ name: string; box: BoundingBox }[]> {
    const named: { name: string; box: BoundingBox }[] = []
    for (const { kind, all } of vesselGroups(table)) {
        for (const [index, each] of (await all.all()).entries()) {
            const box = await each.boundingBox()
            if (box) {
                named.push({ name: `${kind} ${index}`, box })
            }
        }
    }
    return named
}

async function expectNoVesselCovered(table: ScenarioTable) {
    await table.boardAtRest(...vesselGroups(table).map(({ all }) => all))
    const pictures = await vesselPictures(table)
    expect(pictures.filter(({ name }) => name.startsWith('picture')).length).toBeGreaterThan(0)
    const covered = pictures.flatMap((a, index) =>
        pictures
            .slice(index + 1)
            .filter((b) => meets(a.box, b.box))
            .map((b) => `${a.name} / ${b.name}`)
    )
    expect(covered).toEqual([])
}

scenario(
    'S27 R-4.2.2 A ship in supply at a port: its route lit blue with the ship on it; the picture sends the step',
    'move-port',
    async (table) => {
        await table.playCard('Move')
        await expect(litRoute(table, 'ship')).not.toHaveCount(0)
        await expect(pictureTo(table, 'space.badlands.3')).toHaveAttribute(
            'data-way-picture',
            'ship'
        )
        await expect(picturePress(table, 'space.badlands.3')).toHaveAttribute(
            'aria-label',
            'Place your ship'
        )
        await expect(pictureTo(table, 'space.badlands.3').locator('text')).toHaveCount(0)
        expect(Object.values(await table.litChips()).filter((label) => label !== '')).toEqual([])
        expect(await litKinds(table)).toEqual(['road', 'ship'])
        await expectNoVesselCovered(table)
        await pressAll(table, picturePress(table, 'space.badlands.3').or(table.lit()))
        await shot(table, 'ways-ship')
        await expect(riding(table)).toHaveCount(0)
        await table.press(picturePress(table, 'space.badlands.3'))
        await table.settled()
        expect(await movesSent(table)).toBe(1)
        await expect(riding(table)).toHaveCount(1)
        expect(await litKinds(table)).toEqual([])
        expect(await shipsHeld(table)).toBe('0')
    },
    EveryWidth
)

scenario(
    'S27 R-4.2.2 Two ways to one space: both routes lit in their kinds, both pictures ringed still, the space ringed twice',
    'move-port-abandoned',
    async (table) => {
        const abandoned = table.page.locator('[data-world="vessel:space.desert.1:submersible"]')
        await expect(abandoned).toHaveCount(1)
        await table.playCard('Move')
        await expect(pictureTo(table, 'space.sea.3')).toHaveAttribute(
            'data-way-picture',
            'submersible'
        )
        await expect(picturePress(table, 'space.sea.3')).toHaveAttribute(
            'aria-label',
            'Board the submersible'
        )
        await expect(pictureTo(table, 'space.desert.2')).toHaveCount(2)
        await expect(pictureTo(table, 'space.desert.2').locator('[data-way-ring]')).toHaveCount(2)
        await expect(table.pick(Desert2).locator('[data-second-ring]')).toHaveCount(1)
        await expect(table.pick(Badlands3).locator('[data-second-ring]')).toHaveCount(0)
        await expect(
            pictureTo(table, 'space.desert.2').locator('animate, [data-pulse]')
        ).toHaveCount(0)
        expect(await litKinds(table)).toEqual(['road', 'ship', 'submersible'])
        await expectNoVesselCovered(table)
        await pressAll(
            table,
            table.page
                .locator('[data-board-surface] [data-way-picture] [role="button"]')
                .or(table.lit())
        )
        await shot(table, 'ways-two')
        await table.press(picturePress(table, 'space.sea.3'))
        await table.settled()
        expect(await movesSent(table)).toBe(1)
        await expect(abandoned).toHaveCount(0)
        await expect(riding(table)).toHaveCount(1)
        expect(await shipsHeld(table)).toBe('1')
    },
    EveryWidth
)

scenario(
    'S27 R-4.2.2 Two ways to one space: its press opens the two vessels in pictures, the supply’s with its cost; a pick is the step',
    'move-port-abandoned',
    async (table) => {
        await table.playCard('Move')
        await table.pressPick(Desert2)
        await expect(table.popup()).toHaveAttribute('data-popup-pictures', '')
        await expect(table.popup().locator('[data-picture="vessel"]')).toHaveCount(2)
        await expect(table.popupRow('Place your ship').locator('[data-cost-tab]')).toHaveCount(1)
        await expect(table.popupRow('Place your ship').locator('[data-cost-tab]')).toHaveAttribute(
            'aria-label',
            '1 ship from your supply'
        )
        await expect(
            table.popupRow('Board the submersible').locator('[data-cost-tab]')
        ).toHaveCount(0)
        await expectTargetSize(table, table.popup().locator('[data-picture]'))
        await expectPressable(table, table.popup().locator('[data-picture]'))
        await shot(table, 'ways-two-popup')
        expect(await movesSent(table)).toBe(0)
        await table.press(table.popupRow('Board the submersible'))
        await table.settled()
        expect(await movesSent(table)).toBe(1)
    },
    EveryWidth
)

scenario(
    'S27 R-4.2.2 Board or place the same kind: one ship on the route, ringed; its press asks, the board’s ship bare and the supply’s with its cost',
    'move-board-or-place',
    async (table) => {
        await table.playCard('Move')
        await expect(pictureTo(table, 'space.badlands.3')).toHaveCount(1)
        await expect(pictureTo(table, 'space.badlands.3').locator('[data-way-ring]')).toHaveCount(1)
        await expect(table.pick(Badlands3).locator('[data-second-ring]')).toHaveCount(1)
        await table.press(picturePress(table, 'space.badlands.3'))
        await expect(table.popup().locator('[data-picture="vessel"]')).toHaveCount(2)
        await expect(table.popupRow('Board the ship').locator('[data-cost-tab]')).toHaveCount(0)
        await expect(table.popupRow('Place your ship').locator('[data-cost-tab]')).toHaveCount(1)
        // The popup's anchor may bring the view to it.
        await table.boardAtRest(table.popup())
        await expectTargetSize(table, table.popup().locator('[data-picture]'))
        await shot(table, 'ways-board-or-place')
        expect(await movesSent(table)).toBe(0)
        await table.press(table.popupRow('Place your ship'))
        await table.settled()
        expect(await movesSent(table)).toBe(1)
        expect(await shipsHeld(table)).toBe('0')
        await expect(table.page.locator('[data-world="vessel:space.desert.1:ship"]')).toHaveCount(1)
    },
    EveryWidth
)

scenario(
    'S27 R-4.2.2 Contract, Move: on a crowded port no vessel picture covers another, measured',
    'move-ways-crowded',
    async (table) => {
        await table.playCard('Move')
        await table.pressPick('pawn:p1:1')
        await expect(litRoute(table, 'flying-machine')).not.toHaveCount(0)
        await expect(riding(table)).toHaveCount(0)
        await expect(table.page.locator('[data-board-surface] [data-rides]')).toHaveCount(1)
        await expectNoVesselCovered(table)
        await pressAll(
            table,
            table.page.locator('[data-board-surface] [data-way-picture] [role="button"]')
        )
        await shot(table, 'ways-crowded')
    },
    EveryWidth
)

scenario(
    'S26 R-4.2 Way popup: a road and a flying machine; the machine’s route lit in dots, its picture ringed',
    'move-way-popup',
    async (table) => {
        await table.playCard('Move')
        await table.pressPick('pawn:p1:2')
        await expect(litRoute(table, 'flying-machine')).not.toHaveCount(0)
        await expect(pictureTo(table, Mountain2.replace('space:', ''))).toHaveAttribute(
            'data-way-picture',
            'flying-machine'
        )
        await expect(
            pictureTo(table, Mountain2.replace('space:', '')).locator('[data-way-ring]')
        ).toHaveCount(1)
        await table.pressPick(Mountain2)
        await expect(table.popup()).toHaveAttribute('data-popup-pictures', '')
        await expect(table.popupRow('Road')).toBeVisible()
        await expect(table.popup().locator('[data-picture="road"]')).toHaveCount(1)
        await expect(table.popupRow('Place your flying machine')).toBeVisible()
        await expect(table.popup().locator('[data-picture="vessel"]')).toHaveCount(1)
        await shot(table, 'way-popup')
        await table.press(table.popupRow('Road'))
        await expect(table.popup()).toHaveCount(0)
        await expect(trailOf(table, 1)).toHaveText('1')
    },
    EveryWidth
)

scenario(
    'S26 R-4.2.3 A ferry: its route lit in dashes with the shilling and its fare; the picture sends the last step',
    'move-ferry',
    async (table) => {
        await table.playCard('Move')
        await expect(table.pick(Desert5)).toHaveAttribute('data-pick-role', 'lit')
        await expect(litRoute(table, 'ferry')).toHaveCount(1)
        await expect(pictureTo(table, 'space.desert.5')).toHaveAttribute(
            'data-way-picture',
            'ferry'
        )
        await expect(pictureTo(table, 'space.desert.5').locator('[data-fare]')).toHaveText('2')
        await expect(picturePress(table, 'space.desert.5')).toHaveAttribute(
            'aria-label',
            'Ferry · 2s'
        )
        expect(Object.values(await table.litChips()).filter((label) => label !== '')).toEqual([])
        await pressAll(table, picturePress(table, 'space.desert.5'))
        await shot(table, 'ways-ferry')
        await table.press(picturePress(table, 'space.desert.5'))
        await table.settled()
        expect(await movesSent(table)).toBe(1)
    },
    EveryWidth
)

scenario(
    'S26 R-4.2.3 With a vessel for sale, the ferry is absent',
    'move-vessel-for-sale',
    async (table) => {
        await table.playCard('Move')
        await expect(table.pick(Forest3)).toHaveAttribute('data-pick-role', 'lit')
        await expect(table.pick(Desert5)).not.toHaveAttribute('data-pick-role', 'lit')
        await expect(litRoute(table, 'ferry')).toHaveCount(0)
        await expect(pictureTo(table, 'space.desert.5')).toHaveCount(0)
    }
)

scenario(
    'S25 R-4.2.4 A monster’s routes light in their kinds, with no vessel picture',
    'move-monster-route',
    async (table) => {
        await table.playCard('Move')
        await table.pressPick('monster:sea-serpent')
        await expect(litRoute(table, 'ship').or(litRoute(table, 'submersible'))).not.toHaveCount(0)
        await expect(table.page.locator('[data-board-surface] [data-way-picture]')).toHaveCount(0)
        expect(await litKinds(table)).not.toEqual([])
        await shot(table, 'ways-monster')
    },
    EveryWidth
)

scenario('S28 R-4.2.4 Pinned', 'move-pinned', async (table) => {
    await table.playCard('Move')
    const pinned = table.pick('pawn:p1:1')
    await expect(pinned).not.toHaveAttribute('data-pick-role', 'lit')
    await expect(table.chip('pawn:p1:1')).toHaveAttribute('aria-label', 'Held by the Behemoth')
    await expect(table.pick('pawn:p1:2')).toHaveAttribute('data-pick-role', 'lit')
    await expect(table.pick('pawn:p1:3')).toHaveAttribute('data-pick-role', 'lit')

    await table.press(pinned.locator('[data-refuse-press]'))
    await expect(pinned.locator('[data-pick-refused]')).toHaveCount(1)
    await expect(pinned).toHaveAttribute('data-pick-role', 'dimmed')
    await expect(table.pick('pawn:p1:2')).toHaveAttribute('data-pick-role', 'lit')
    await expect(pinned.locator('[data-pick-refused]')).toHaveCount(0)

    if (table.phone) {
        const enter = table.page.getByRole('button', { name: 'Enter full screen' })
        await expect(enter).toHaveCount(1)
        const press = pinned.locator('[data-refuse-press]')
        await press.tap()
        await press.tap()
        await expect(pinned.locator('[data-pick-refused]')).toHaveCount(1)
        await expect(table.page.locator('[data-world="pawn:p1:1"] [data-pick-shake]')).toHaveCount(
            1
        )
        await expect(table.page.getByRole('button', { name: 'Exit full screen' })).toHaveCount(0)
        await expect(enter).toHaveCount(1)
    }
})

scenario(
    'S29 R-3.7.3 Two monks: each its Godspeed chip and cross; a monk lights its spaces; the pilfer after sends',
    'move-two-monks',
    async (table) => {
        await table.playCard('Move')
        await table.pressPick('pawn:p1:1')
        await table.pressPick(Desert1)
        await table.press(done(table))
        expect(await movesSent(table)).toBe(0)
        for (const monk of ['pawn:p1:2', 'pawn:p1:3']) {
            await expect(table.pick(monk)).toHaveAttribute('data-pick-role', 'lit')
            await expect(table.chip(monk)).toHaveAttribute('aria-label', 'Godspeed')
            await expect(table.chip(monk).locator('[data-chip-word]')).toHaveText('Godspeed')
            await expect(crossOf(table, monk)).toHaveCount(1)
        }
        await expect(table.pick(Forest3)).not.toHaveAttribute('data-pick-role', 'lit')
        await pressAll(table, chipPressOf(table, 'pawn:p1:2'))
        await pressAll(table, crossOf(table, 'pawn:p1:2'))
        await pressAll(table, crossOf(table, 'pawn:p1:3'))
        await shot(table, 'godspeed-two-monks')

        await table.press(chipPressOf(table, 'pawn:p1:2'))
        await expect(table.pick('pawn:p1:2')).toHaveAttribute('data-pick-role', 'picked')
        await expect(table.pick(Forest3)).toHaveAttribute('data-reach', '1')
        await shot(table, 'godspeed-reach')
        await table.pressPick(Forest3)
        expect(await movesSent(table)).toBe(0)
        const wood = 'pilfer:space.forest.3:space:wood'
        await expect(table.chip(wood)).toHaveAttribute('aria-label', 'Pilfer wood')
        await expect(table.chip(wood).locator('[data-chip-word]')).toHaveText('Pilfer')
        await table.pressPick(wood)
        await table.settled()
        expect(await movesSent(table)).toBe(1)
    },
    EveryWidth
)

scenario(
    "S29 R-3.7.3 Godspeed's cross turns it down and, with no pilfer, sends one Move",
    'move-two-monks',
    async (table) => {
        await table.playCard('Move')
        await table.pressPick('pawn:p1:1')
        await table.pressPick(Desert1)
        await table.press(done(table))
        await table.press(crossOf(table, 'pawn:p1:3'))
        expect(await movesSent(table)).toBe(1)
    }
)

scenario(
    'S29 R-3.7.3 Godspeed: the monk space press sends, with no pilfer after it',
    'move-two-monks',
    async (table) => {
        await table.playCard('Move')
        await table.pressPick('pawn:p1:1')
        await table.pressPick(Desert1)
        await table.press(done(table))
        await table.pressPick('pawn:p1:3')
        await table.pressPick(Forest1)
        expect(await movesSent(table)).toBe(1)
    }
)

scenario(
    'S30 R-3.7.4 Several pilfers: each a chip and cross; a cross closes its own; taking one sends',
    'move-pilfers',
    async (table) => {
        await table.playCard('Move')
        await table.pressPick(Desert1)
        // The pointer is left on the space it stepped to.
        await expect(enlarged(table.page)).toHaveCount(0)
        const pilfers = ['iron', 'wood', 'food'].map(
            (good) => `pilfer:space.desert.1:space:${good}`
        )
        expect(await table.litChips()).toEqual({
            [pilfers[0]]: 'Pilfer iron',
            [pilfers[1]]: 'Pilfer wood',
            [pilfers[2]]: 'Pilfer food'
        })
        for (const target of pilfers) {
            await expect(table.chip(target).locator('[data-chip-word]')).toHaveText('Pilfer')
            await expect(crossOf(table, target)).toHaveCount(1)
        }
        await expectFramed(
            table,
            pilfers.flatMap((target) => [
                table.pick(target).locator('[role="button"]').first(),
                table.chip(target),
                crossOf(table, target)
            ])
        )
        if (table.phone) {
            await shot(table, 'pilfers-framed')
        }
        await pressAll(table, litButtons(table))
        for (const target of pilfers) {
            await pressAll(table, chipPressOf(table, target))
            await pressAll(table, crossOf(table, target))
        }
        await shot(table, 'pilfers')
        await table.press(crossOf(table, pilfers[0]))
        expect(await movesSent(table)).toBe(0)
        expect(Object.keys(await table.litChips())).toEqual([pilfers[1], pilfers[2]])
        const wood = await table.goodsHeld('p1', 'wood')
        await table.pressPick(pilfers[1])
        await table.settled()
        expect(await movesSent(table)).toBe(1)
        expect(await table.goodsHeld('p1', 'wood')).toBe(wood + 1)
    },
    EveryWidth
)

scenario('S30 R-3.7.4 The last pilfer cross sends one Move', 'move-pilfers', async (table) => {
    await table.playCard('Move')
    await table.pressPick(Desert1)
    for (const good of ['iron', 'wood']) {
        await table.press(crossOf(table, `pilfer:space.desert.1:space:${good}`))
    }
    expect(await movesSent(table)).toBe(0)
    await table.press(crossOf(table, 'pilfer:space.desert.1:space:food'))
    expect(await movesSent(table)).toBe(1)
})

scenario(
    'S30 R-4.10.2 A lone sulfur that could go in the barrel asks first, in two pictures; the answer sends',
    'move-sulfur-pilfer',
    async (table) => {
        await table.playCard('Move')
        await table.pressPick(Desert1)
        const sulfur = 'pilfer:space.desert.1:space:sulfur'
        await table.pressPick(sulfur)
        await expect(table.popupRow('Into the barrel')).toBeVisible()
        await expect(table.popupRow('Keep it')).toBeVisible()
        await expect(table.popup()).toHaveText('', { useInnerText: true })
        await expect(table.popupRow('Keep it').locator('[data-cream-plate]')).toHaveCount(1)
        await expect(table.popupRow('Into the barrel').locator('[data-feast-barrel]')).toHaveCount(
            1
        )
        await expectTargetSize(table, table.popup().locator('[data-picture]'))
        await expectPressable(table, table.popup().locator('[data-picture]'))
        expect(await movesSent(table)).toBe(0)
        await shot(table, 'sulfur-barrel')
        await table.press(table.popupRow('Into the barrel'))
        expect(await movesSent(table)).toBe(1)
    },
    EveryWidth
)

scenario('S29 R-3.7.3 R-3.7.4 Godspeed and pilfer', 'move-godspeed', async (table) => {
    const before = await Promise.all(
        ['pawn:p1:1', 'pawn:p1:2', 'pawn:p1:3'].map((piece) => table.placeOf(piece))
    )
    const ironOnTown = table.page.locator('[data-world^="good:space.desert.1:iron"]')
    await expect(ironOnTown).toHaveCount(1)
    await table.playCard('Move')
    // R-3.7.3 While steps remain, a monk's next space is a plain step.
    await table.pressPick('pawn:p1:1')
    await expect(table.pick(Forest3)).toHaveAttribute('data-reach', '1')
    expect(Object.values(await table.litChips())).not.toContain('Godspeed')
    await table.pressPick('pawn:p1:2')
    await table.pressPick(Desert1)
    await table.pressPick('pawn:p1:3')
    await table.pressPick(Forest1)
    await table.press(done(table))
    for (const pawn of ['pawn:p1:2', 'pawn:p1:3']) {
        await expect(table.pick(pawn)).not.toHaveAttribute('data-pick-role', 'lit')
    }
    await expect(table.chip('pawn:p1:1')).toHaveAttribute('aria-label', 'Godspeed')
    await table.pressPick('pawn:p1:1')
    await table.pressPick(Forest3)
    await expect(trailOf(table, 3)).toHaveText('3')
    await expect(trailOf(table, 3).locator('circle')).toHaveAttribute(
        'fill',
        'var(--feudum-accent-light)'
    )
    await expect(trailOf(table, 2).locator('circle')).toHaveAttribute(
        'fill',
        'var(--feudum-accent)'
    )

    await expect(table.pick('pilfer:space.desert.1:space:iron')).toHaveCount(1)
    expect(await table.litChips()).toEqual({
        'pilfer:space.forest.3:landscape:targets': 'Pilfer target',
        'pilfer:space.desert.1:space:iron': 'Pilfer iron'
    })
    await expect(
        table.page.locator('[data-board-surface] [data-pick^="pilfer:space.forest.1:"]')
    ).toHaveCount(0)

    const cross = crossOf(table, 'pilfer:space.forest.3:landscape:targets')
    await expect(cross).toHaveCount(1)
    if (table.phone) {
        await table.settled()
        await expect.poll(() => table.declinesInView()).toEqual([true, true])
    }
    await table.press(cross)
    expect(await table.litChips()).toEqual({ 'pilfer:space.desert.1:space:iron': 'Pilfer iron' })
    expect(await movesSent(table)).toBe(0)

    await table.pressPick('pilfer:space.desert.1:space:iron')
    await table.settled()
    expect(await movesSent(table)).toBe(1)
    await expect(ironOnTown).toHaveCount(0)
    expect(await table.goodsHeld('p1', 'iron')).toBe(2)
    await expect(table.placeOf('pawn:p1:2')).resolves.not.toBe(before[1])

    await table.press(table.undo())
    await table.settled()
    await expect(ironOnTown).toHaveCount(1)
    expect(await table.goodsHeld('p1', 'iron')).toBe(1)
    expect(
        await Promise.all(
            ['pawn:p1:1', 'pawn:p1:2', 'pawn:p1:3'].map((piece) => table.placeOf(piece))
        )
    ).toEqual(before)
    await expect(table.undo()).toHaveCount(0)
    await expect(table.card('Move')).toBeVisible()
})

scenario(
    'S30 R-3.7.3 Allowance spent: the monk carries Godspeed, and its spaces wait for its press',
    'move-last-step-monk',
    async (table) => {
        await table.playCard('Move')
        await table.pressPick(Forest3)
        await expect(table.popup()).toHaveCount(0)
        await expect(done(table)).toHaveCount(0)
        await expect(table.chip('pawn:p1:1')).toHaveAttribute('aria-label', 'Godspeed')
        await expect(table.pick(Badlands1)).not.toHaveAttribute('data-pick-role', 'lit')
        await table.pressPick('pawn:p1:1')
        await expect(table.pick(Badlands1)).toHaveAttribute('data-pick-role', 'lit')
        expect(await movesSent(table)).toBe(0)
    }
)

scenario(
    'S30 R-3.7.4 Allowance spent: the pilfer opens by itself; its red cross sends',
    'move-last-step-farmer',
    async (table) => {
        await table.playCard('Move')
        await table.pressPick(Badlands1)
        await expect(done(table)).toHaveCount(0)
        expect(await table.litChips()).toEqual({
            'pilfer:space.badlands.1:space:food': 'Pilfer food'
        })
        expect(await movesSent(table)).toBe(0)
        await table.press(crossOf(table, 'pilfer:space.badlands.1:space:food'))
        expect(await movesSent(table)).toBe(1)
        await table.press(table.undo())
        await table.settled()
        await expect(table.card('Move')).toBeVisible()
    }
)

/** As [source, place]. */
const discsSent = (table: ScenarioTable) =>
    table.page.evaluate(() =>
        window.feudumFixture.host.actions
            .filter(({ type }) => type === 'PlaceDisc')
            .map((action) => [action.source, 'place' in action ? action.place : undefined])
    )

scenario(
    'S31 R-3.7.5 Second successful move: the seat’s disc chip and a red cross by voyage space 1, and nothing in the panel',
    'voyage-repeat',
    async (table) => {
        await expect(voyageDisc(table)).toHaveCount(0)
        await repeatMove(table)
        await expect(table.pick('voyage:1')).toHaveAttribute('data-pick-role', 'lit')
        await expect(table.chip('voyage:1')).toHaveAttribute('aria-label', 'Voyage space 1')
        await expect(table.chip('voyage:1').locator('[data-chip-word]')).toHaveText('Voyage')
        await expect(crossOf(table, 'voyage:1')).toHaveCount(1)
        await expect(table.panel()).not.toContainText('Voyage')
        await expect(table.panel()).not.toContainText('discs free')
        await expect(table.panel().locator('[data-rows="disc"]')).toHaveCount(0)
        await expect(table.primary()).toHaveCount(0)
        const presses = chipPressOf(table, 'voyage:1').or(crossOf(table, 'voyage:1'))
        await pressAll(table, presses)
        await shot(table, 'voyage-first')
        expect(await discsSent(table)).toEqual([])
        await table.press(chipPressOf(table, 'voyage:1'))
        await table.settled()
        expect(await discsSent(table)).toEqual([['user', true]])
        await expect(voyageDisc(table)).toHaveCount(1)
        await expect(table.lit()).toHaveCount(0)
    },
    EveryWidth
)

scenario(
    'S31 R-3.7.5 The red cross keeps the disc: one PlaceDisc, nothing on the track',
    'voyage-repeat',
    async (table) => {
        await repeatMove(table)
        await table.press(crossOf(table, 'voyage:1'))
        await table.settled()
        expect(await discsSent(table)).toEqual([['user', false]])
        await expect(voyageDisc(table)).toHaveCount(0)
        await expect(table.lit()).toHaveCount(0)
    }
)

scenario(
    'S31 R-3.7-H1 With a disc on 1, the second move steps it to 2 unasked: the writs rise to the fan, and other seats see none',
    'voyage-advance',
    async (table) => {
        await expect(voyageDisc(table)).toHaveCount(1)
        await repeatMove(table)
        expect(await discsSent(table)).toEqual([
            ['user', true],
            ['system', true]
        ])
        await expect(table.page.locator('[data-writ-fan] [data-writ-offer]')).toHaveCount(2)
        await expect(table.chip('voyage:2')).toHaveCount(0)
        await expect(table.panel()).not.toContainText('Voyage')
        // R-3.10.2 Shovels & Swords is an Explore's alone.
        await expect(table.page.locator('[data-played-shovels]')).toHaveCount(0)
        await shot(table, 'voyage-step-draw')
        await table.showSeat('p2')
        await expect(table.page.locator('[data-writ-fan]')).toHaveCount(0)
    },
    EveryWidth
)

scenario(
    'S64 R-4.2.2 Replay a ship placed: its token rides where the pawn draws its vessel',
    'move-port',
    async (table) => {
        await table.playCard('Move')
        await table.pressPick(Badlands3)
        expectReplayLands(await replayLast(table, '[data-world^="pawn:"] [data-rides]'))
    }
)

scenario(
    'S64 R-4.2.2 Replay a ship left behind: it rests where the space draws its vessel',
    'move-trail',
    async (table) => {
        const left = table.page.locator('[data-world="vessel:space.desert.2:ship"]')
        await table.playCard('Move')
        await table.pressPick('pawn:p1:1')
        await table.pressPick(Desert1)
        await table.pressPick(Desert2)
        await table.pressPick(Desert5)
        await table.settled()
        expect(await movesSent(table)).toBe(1)
        await expect(left).toHaveCount(1)
        expectReplayLands(await replayLast(table, '[data-world^="vessel:"]'))
    }
)

scenario(
    'S64 R-3.7.5 Replay a voyage disc placed: it comes from the seat to where the track draws it',
    'voyage-repeat',
    async (table) => {
        await repeatMove(table)
        await table.press(chipPressOf(table, 'voyage:1'))
        expectReplayLands(await replayLast(table, '[data-world^="voyage:"]'))
    },
    // On a phone at rest the track stands outside the board's view, so a copy lands at the view's
    // edge.
    ['desktop']
)

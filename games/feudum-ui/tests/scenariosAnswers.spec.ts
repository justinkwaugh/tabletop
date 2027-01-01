import { expect, type Locator } from '@playwright/test'
import type { BoundingBox, GameAction } from '@tabletop/common'
import { ActionType } from '@tabletop/feudum'
import { boxOf, shot as shotOf } from './helpers.js'
import { ZoomRow } from './locators.js'
import { cornerControls, EveryWidth, expectFramed, expectPressable, meets } from './pressable.js'
import { openFixture, scenario, type ScenarioTable, type Width } from './scenarioTable.js'

/** In the Conquer fixtures Ana (p1) is attacked, Bram (p2) attacks and Cleo (p3) watches. */
const AnaKnight = 'pawn:p1:1'

const onBoard = (table: ScenarioTable, selector: string) =>
    table.page.locator(`[data-board-surface] ${selector}`)

/** R-3.14.1, R-3.14.2 */
const answerOf = (table: ScenarioTable) => onBoard(table, '[data-answer]')
const answerChip = (table: ScenarioTable) =>
    onBoard(table, '[data-answer] [data-answer-chip] [role="button"]')
const answerChipDrawn = (table: ScenarioTable) => onBoard(table, '[data-answer] [data-answer-chip]')
const answerCross = (table: ScenarioTable) =>
    onBoard(table, '[data-answer] [data-decline] [role="button"]')
const tally = (table: ScenarioTable) => onBoard(table, '[data-fight-tally]')
/** R-3.14.1 */
const litCard = (table: ScenarioTable) =>
    table.page.locator('[data-hand-mode="answering"] [data-hand-card][data-picked] button.face')
const answeringHand = (table: ScenarioTable) => table.page.locator('[data-hand-mode="answering"]')

const sentActions = (table: ScenarioTable): Promise<GameAction[]> =>
    table.page.evaluate(() => window.feudumFixture.host.actions)

async function sentBy(table: ScenarioTable, press: () => Promise<void>): Promise<GameAction[]> {
    const before = (await sentActions(table)).length
    await press()
    await table.settled()
    // The system's own steps (the turn passing on) follow an answer.
    return (await sentActions(table)).slice(before).filter(({ source }) => source === 'user')
}

async function shot(table: ScenarioTable, name: string): Promise<void> {
    const size = table.page.viewportSize()
    await shotOf(table.page, `answer-${name}-${size?.width ?? 0}x${size?.height ?? 0}`)
}

async function pressOnBoard(table: ScenarioTable, target: Locator): Promise<void> {
    await table.boardAtRest()
    await table.panTo(target)
    await expect(target).toBeInViewport()
    await table.press(target)
}

/** A carousel holds it in focus, so a finger presses it there. */
async function pressLitCard(table: ScenarioTable): Promise<void> {
    await table.handAtRest()
    await expect(litCard(table)).toBeInViewport()
    await table.press(litCard(table))
}

async function boxIn(part: Locator): Promise<BoundingBox> {
    return boxOf(part)
}

/** At 375 x 812, an attack's and a starve's, their widths rounded down. */
const UprightAnswer = {
    attack: { chip: { width: 35, height: 44 }, cross: { width: 62, height: 44 } },
    starve: { chip: { width: 72, height: 44 }, cross: { width: 62, height: 44 } }
} as const

/** The error of a size read in floating point, in px: 43.8 is no 44. */
const Hair = 0.1

function unionOf(boxes: readonly BoundingBox[]): BoundingBox {
    const left = Math.min(...boxes.map(({ x }) => x))
    const top = Math.min(...boxes.map(({ y }) => y))
    const right = Math.max(...boxes.map(({ x, width }) => x + width))
    const bottom = Math.max(...boxes.map(({ y, height }) => y + height))
    return { x: left, y: top, width: right - left, height: bottom - top }
}

/**
 * On a phone held sideways the hand gives the board its room, so the chip and the cross draw no
 * smaller than on an upright phone.
 */
async function expectAnswerFramed(table: ScenarioTable, piece: string): Promise<void> {
    const parts = [
        onBoard(table, `[data-pick="${piece}"]`),
        answerCross(table),
        ...((await answerChipDrawn(table).count()) > 0 ? [answerChipDrawn(table)] : []),
        ...((await tally(table).count()) > 0 ? [tally(table)] : [])
    ]
    await expectFramed(table, parts)
    const size = table.page.viewportSize()
    if (size?.width !== 812 || size.height !== 375) {
        return
    }
    const upright = piece === AnaKnight ? UprightAnswer.attack : UprightAnswer.starve
    const small: string[] = []
    const drawn = [
        ['the cross', answerCross(table), upright.cross],
        ['the chip', answerChip(table), upright.chip]
    ] as const
    for (const [name, part, least] of drawn) {
        for (const one of await part.all()) {
            const box = await boxOf(one)
            if (box.width < least.width - Hair || box.height < least.height - Hair) {
                small.push(`${name} ${box.width.toFixed(2)} x ${box.height.toFixed(2)}`)
            }
        }
    }
    const frame = unionOf(await Promise.all(parts.map((part) => boxOf(part.first()))))
    for (const { name, box } of await cornerControls(table)) {
        if (meets(frame, box)) {
            small.push(`${name} over the frame`)
        }
    }
    expect(small).toEqual([])
}

scenario(
    'S33 R-3.14.1 Defender with Defend: the piece raised, the tally, the Defend chip and cross by it, the card lit; the chip flips',
    'conquer-asked-defend',
    async (table) => {
        await expect(table.pick(AnaKnight)).toHaveAttribute('data-pick-role', 'picked')
        await expect(table.pick(AnaKnight).locator('[role="button"]')).toHaveCount(0)
        await expect(tally(table)).toHaveCount(1)
        await expect(answerChip(table)).toHaveAccessibleName('Flip Defend')
        await expect(answerCross(table)).toHaveAccessibleName('Let it stand')
        await expect(litCard(table)).toHaveCount(1)
        await expect(litCard(table)).toHaveAccessibleName('Defend')
        await expect(table.panel()).not.toContainText('conquers your')
        await expect(table.panel().locator('[data-primary]')).toHaveCount(0)
        await expect(table.panel().locator('[data-combat-tally]')).toHaveCount(0)
        expect(await table.mapDims()).toBe(true)
        await expectAnswerFramed(table, AnaKnight)
        await expectPressable(table, answerChip(table).or(answerCross(table)))
        await expectPressable(table, litCard(table))
        await shot(table, 'defend')

        const flights = await table.flightsOf(async () => {
            const sent = await sentBy(table, () => pressOnBoard(table, answerChip(table)))
            expect(sent).toHaveLength(1)
            expect(sent[0]).toMatchObject({ type: ActionType.AnswerAttack, flipDefend: true })
        })
        expect(flights.filter((flight) => flight.startsWith('cards: '))).toEqual([
            "cards: Ana's Defend card"
        ])
        expect(flights.some((flight) => flight.startsWith('score: '))).toBe(true)
        await table.settled()
        await expect(tally(table).locator('[data-tally-entry="defend"]')).toHaveCount(1)
        await expect(answerOf(table)).toHaveCount(0)
        await expect(answeringHand(table)).toHaveCount(0)
        await expect(table.headerWaiting()).toHaveText('Waiting on Bram')
        await shot(table, 'defend-flipped')
    },
    EveryWidth
)

scenario(
    'S33 R-3.14.1 The lit Defend card in the hand answers with Defend: one Action',
    'conquer-asked-defend',
    async (table) => {
        const sent = await sentBy(table, () => pressLitCard(table))
        expect(sent).toHaveLength(1)
        expect(sent[0]).toMatchObject({ type: ActionType.AnswerAttack, flipDefend: true })
    },
    EveryWidth
)

scenario(
    'S33 R-3.14.1 The red cross lets it stand: one Action',
    'conquer-asked-defend',
    async (table) => {
        const sent = await sentBy(table, () => pressOnBoard(table, answerCross(table)))
        expect(sent).toHaveLength(1)
        expect(sent[0]).toMatchObject({ type: ActionType.AnswerAttack, flipDefend: false })
        await expect(answerOf(table)).toHaveCount(0)
    },
    EveryWidth
)

const HiddenWidths: readonly Width[] = [...EveryWidth, 'upright', 'narrow']

const mapPlace = async (table: ScenarioTable) => ({
    view: await boxIn(table.page.locator('[data-board-view]')),
    board: await boxIn(table.page.locator('[data-board-content]'))
})

async function answerPlace(table: ScenarioTable) {
    await table.boardAtRest(answerCross(table), table.pick(AnaKnight))
    return {
        cross: await boxIn(answerCross(table)),
        piece: await boxIn(table.pick(AnaKnight)),
        tally: await boxIn(tally(table)),
        map: await mapPlace(table)
    }
}

scenario(
    'S34 R-3.14-H1 Defender without Defend: the same raised piece, tally and cross in the same place, no chip, no lit card',
    'conquer-asked-no-defend',
    async (table) => {
        await expect(table.pick(AnaKnight)).toHaveAttribute('data-pick-role', 'picked')
        await expect(answerChipDrawn(table)).toHaveCount(0)
        await expect(answerCross(table)).toHaveAccessibleName('Let it stand')
        const sideways = table.page.viewportSize()?.height === 375
        await expect(answeringHand(table)).toHaveCount(sideways ? 0 : 1)
        await expect(litCard(table)).toHaveCount(0)
        await expectAnswerFramed(table, AnaKnight)
        await expectPressable(table, answerCross(table))
        await shot(table, 'no-defend')
        const without = await answerPlace(table)

        await openFixture(table.page, 'conquer-asked-defend')
        expect(await answerPlace(table)).toEqual(without)

        await openFixture(table.page, 'conquer-asked-no-defend')
        const sent = await sentBy(table, () => pressOnBoard(table, answerCross(table)))
        expect(sent).toHaveLength(1)
        expect(sent[0]).toMatchObject({ type: ActionType.AnswerAttack, flipDefend: false })
    },
    HiddenWidths
)

/** docs/hidden-information.md: as markup and pixels. */
async function unaskedSeatView(table: ScenarioTable, playerId: string) {
    await table.showSeat(playerId)
    await table.boardAtRest()
    await table.page.evaluate(() => document.fonts.ready)
    return {
        // Generated ids count the components mounted so far, which the asked seat's own view
        // varies.
        markup: (await table.page.locator('div[data-game-ui]').innerHTML()).replace(
            /\bc\d+(?=[-"')])/g,
            'c#'
        ),
        panel: await table.panel().screenshot({ animations: 'disabled' }),
        map: await mapPlace(table)
    }
}

async function seatsNotAsked(table: ScenarioTable) {
    return {
        attacker: await unaskedSeatView(table, 'p2'),
        third: await unaskedSeatView(table, 'p3')
    }
}

async function letItStand(table: ScenarioTable): Promise<void> {
    await table.showSeat('p1')
    await pressOnBoard(table, answerCross(table))
}

function expectSame(
    one: Awaited<ReturnType<typeof seatsNotAsked>>,
    other: Awaited<ReturnType<typeof seatsNotAsked>>
) {
    expect(one.attacker.markup).toBe(other.attacker.markup)
    expect(one.third.markup).toBe(other.third.markup)
    expect(one.attacker.map).toEqual(other.attacker.map)
    expect(one.third.map).toEqual(other.third.map)
    expect(one.attacker.panel.equals(other.attacker.panel)).toBe(true)
    expect(one.third.panel.equals(other.third.panel)).toBe(true)
}

scenario(
    'S34 R-3.14-H1 The attacker and the third seat see the same whether Ana holds Defend, asked and once let stand',
    'conquer-asked-no-defend',
    async (table) => {
        const askedWithout = await seatsNotAsked(table)
        await letItStand(table)
        const answeredWithout = await seatsNotAsked(table)

        await openFixture(table.page, 'conquer-asked-defend')
        expectSame(await seatsNotAsked(table), askedWithout)
        await letItStand(table)
        expectSame(await seatsNotAsked(table), answeredWithout)
    },
    HiddenWidths
)

/** In the Starve fixtures Ana (p1) starves Bram's (p2) serf; Cleo (p3) watches. */
const BramSerf = 'marker:space.forest.2:p2:serf'
const SerfWorld = '[data-world="marker:space.forest.2:serf"]'

async function starveAnswerPlace(table: ScenarioTable) {
    await table.boardAtRest(answerCross(table), table.pick(BramSerf))
    return {
        cross: await boxIn(answerCross(table)),
        marker: await boxIn(table.pick(BramSerf)),
        map: await mapPlace(table)
    }
}

scenario(
    'S38 R-3.14.2 Starve with Defend: the marker raised, the Royal Immunity chip and cross by it, the card lit; the chip plays it',
    'starve-asked-defend',
    async (table) => {
        await expect(table.pick(BramSerf)).toHaveAttribute('data-pick-role', 'picked')
        await expect(table.pick(BramSerf).locator('[role="button"]')).toHaveCount(0)
        await expect(answerChip(table)).toHaveAccessibleName('Royal Immunity')
        await expect(answerCross(table)).toHaveAccessibleName('Let it go')
        await expect(litCard(table)).toHaveAccessibleName('Defend')
        await expect(table.panel()).not.toContainText('starves your')
        await expect(table.panel().locator('[data-primary]')).toHaveCount(0)
        expect(await table.mapDims()).toBe(true)
        await expectAnswerFramed(table, BramSerf)
        await expectPressable(table, answerChip(table).or(answerCross(table)))
        await expectPressable(table, litCard(table))
        await shot(table, 'starve')

        const food = await table.goodsHeld('p2', 'food')
        const flights = await table.flightsOf(async () => {
            const sent = await sentBy(table, () => pressOnBoard(table, answerChip(table)))
            expect(sent).toHaveLength(1)
            expect(sent[0]).toMatchObject({ type: ActionType.AnswerStarve, royalImmunity: true })
        })
        expect(flights.filter((flight) => !flight.startsWith('board: '))).toEqual([
            "cards: Bram's Defend card",
            'goods: food',
            'token: seal'
        ])
        await table.settled()
        await expect(table.page.locator(SerfWorld).locator('[data-immune]')).toHaveCount(1)
        await expect(answerOf(table)).toHaveCount(0)
        expect(await table.goodsHeld('p2', 'food')).toBe(food - 1)
        // It is Bram's own turn, and his window: the new seal stands lit, with no Immunity chip.
        await expect(onBoard(table, '[data-pick="seal:space.forest.2:serf"]')).toHaveAttribute(
            'data-pick-role',
            'lit'
        )
        await expect(table.row('Immunity 1')).toHaveCount(0)
        await shot(table, 'starve-immune')
    },
    EveryWidth
)

scenario(
    'S38 R-3.14.2 The lit Defend card plays Royal Immunity: one Action',
    'starve-asked-defend',
    async (table) => {
        const sent = await sentBy(table, () => pressLitCard(table))
        expect(sent).toHaveLength(1)
        expect(sent[0]).toMatchObject({ type: ActionType.AnswerStarve, royalImmunity: true })
    },
    EveryWidth
)

/** R-3.14.2 */
const immunitySeal = (table: ScenarioTable) =>
    table.page.locator('[data-board-surface] [data-immune]')

for (const room of ['the page', 'full screen']) {
    scenario(
        `S38 R-3.14.2 In ${room}, asked, the chip and the cross stand whole; the seal it lays, clear of the zoom row as the hand comes back`,
        'starve-asked-defend',
        async (table) => {
            if (room === 'full screen') {
                await table.press(table.page.getByRole('button', { name: 'Enter full screen' }))
                await expect(table.page.locator('dialog:modal')).toHaveCount(1)
            }
            await table.settled()
            await table.boardAtRest()
            const zoomRow = table.page.locator(ZoomRow)
            // In full screen the view stands in its dialog.
            const drawnView = table.page.locator('[data-board-view] .scaling-surface > *').first()
            for (const answer of [answerChip(table), answerCross(table)]) {
                const drawn = await boxOf(answer)
                const view = await boxOf(drawnView)
                expect(drawn.x).toBeGreaterThanOrEqual(view.x)
                expect(drawn.y).toBeGreaterThanOrEqual(view.y)
                expect(drawn.x + drawn.width).toBeLessThanOrEqual(view.x + view.width)
                expect(drawn.y + drawn.height).toBeLessThanOrEqual(view.y + view.height)
                expect(meets(drawn, await boxOf(zoomRow))).toBe(false)
                await expectPressable(table, answer)
            }
            await pressOnBoard(table, answerChip(table))
            await table.settled()
            await table.boardAtRest()
            const seal = await boxOf(immunitySeal(table).first())
            const view = await boxOf(drawnView)
            expect(seal.y + seal.height).toBeLessThanOrEqual(view.y + view.height)
            expect(meets(seal, await boxOf(zoomRow))).toBe(false)
            for (const strip of await table.page.locator('.expanded-hand').all()) {
                expect(meets(seal, await boxOf(strip))).toBe(false)
            }
        },
        ['sideways', 'narrow']
    )
}

scenario(
    'S38 R-3.14.2 The red cross lets it go: one Action, and the serf goes home',
    'starve-asked-defend',
    async (table) => {
        const flights = await table.flightsOf(async () => {
            const sent = await sentBy(table, () => pressOnBoard(table, answerCross(table)))
            expect(sent).toHaveLength(1)
            expect(sent[0]).toMatchObject({ type: ActionType.AnswerStarve, royalImmunity: false })
        })
        expect(flights.some((flight) => flight.startsWith('markers: '))).toBe(true)
        await table.settled()
        await expect(table.page.locator(SerfWorld)).toHaveCount(0)
    },
    EveryWidth
)

scenario(
    'S38 R-3.14-H1 Starve without Defend: the same raised marker and cross in the same place, no chip, no lit card',
    'starve-asked-no-defend',
    async (table) => {
        await expect(table.pick(BramSerf)).toHaveAttribute('data-pick-role', 'picked')
        await expect(answerChipDrawn(table)).toHaveCount(0)
        await expect(answerCross(table)).toHaveAccessibleName('Let it go')
        await expect(litCard(table)).toHaveCount(0)
        await expectAnswerFramed(table, BramSerf)
        await expectPressable(table, answerCross(table))
        await shot(table, 'starve-no-defend')
        const without = await starveAnswerPlace(table)
        await openFixture(table.page, 'starve-asked-defend')
        expect(await starveAnswerPlace(table)).toEqual(without)
        await openFixture(table.page, 'starve-asked-no-defend')
        const sent = await sentBy(table, () => pressOnBoard(table, answerCross(table)))
        expect(sent).toHaveLength(1)
        expect(sent[0]).toMatchObject({ type: ActionType.AnswerStarve, royalImmunity: false })
    },
    HiddenWidths
)

scenario(
    'S38 R-3.14-H3 Short of food: the chip rings it red and asks, the tiles glow with no popup; the tile press sends',
    'starve-asked-short',
    async (table) => {
        const tiles = table.page.locator('button[data-tile-pays]')
        await expect(answerChipDrawn(table).locator('[data-chip-short="food"]')).toHaveCount(1)
        await expect(tiles).toHaveCount(0)
        expect(await sentBy(table, () => pressOnBoard(table, answerChip(table)))).toEqual([])
        await expect(table.popup()).toHaveCount(0)
        await expect(tiles).toHaveCount(2)
        await expectPressable(table, tiles)
        await shot(table, 'starve-short')
        const sent = await sentBy(table, () => table.press(tiles.first()))
        expect(sent).toHaveLength(1)
        expect(sent[0]).toMatchObject({ type: ActionType.AnswerStarve, royalImmunity: true })
        expect(sent[0]).toHaveProperty('wildTiles')
    },
    EveryWidth
)

async function letItGo(table: ScenarioTable): Promise<void> {
    await table.showSeat('p2')
    await pressOnBoard(table, answerCross(table))
}

async function starveWatchers(table: ScenarioTable) {
    return {
        attacker: await unaskedSeatView(table, 'p1'),
        third: await unaskedSeatView(table, 'p3')
    }
}

scenario(
    'S38 R-3.14-H1 Ana and Cleo see the same whether Bram holds Defend, asked and once let go',
    'starve-asked-no-defend',
    async (table) => {
        const askedWithout = await starveWatchers(table)
        await letItGo(table)
        const goneWithout = await starveWatchers(table)

        await openFixture(table.page, 'starve-asked-defend')
        expectSame(await starveWatchers(table), askedWithout)
        await letItGo(table)
        expectSame(await starveWatchers(table), goneWithout)
    },
    HiddenWidths
)

async function starvedAsSeen(table: ScenarioTable, playerId: string) {
    await table.showSeat(playerId)
    await table.boardAtRest()
    return {
        marker: await table.pick(BramSerf).evaluate((pick) => pick.outerHTML),
        answers: await answerOf(table).count(),
        map: await mapPlace(table)
    }
}

scenario(
    'S38 R-3.14-H3 Ana and Cleo see the same marker and map whether Bram could pay with a food, with tiles, or holds no Defend',
    'starve-asked-short',
    async (table) => {
        const short = [await starvedAsSeen(table, 'p1'), await starvedAsSeen(table, 'p3')]
        for (const other of ['starve-asked-defend', 'starve-asked-no-defend'] as const) {
            await openFixture(table.page, other)
            const seen = [await starvedAsSeen(table, 'p1'), await starvedAsSeen(table, 'p3')]
            expect(seen).toEqual(short)
        }
    },
    HiddenWidths
)

/** R-4.9-H1 After the won Conquer, Bram (p2) is asked for a service disc on space 1. */
const Service1 = 'military:1'
const serviceChip = (table: ScenarioTable) =>
    onBoard(table, `[data-pick="${Service1}"] [data-chip-press]`)
const serviceChipDrawn = (table: ScenarioTable) => table.chip(Service1)
/** R-4.9-H1 */
const serviceRing = (table: ScenarioTable) =>
    table
        .pick(Service1)
        .locator('rect[stroke]:not([stroke="none"]):not(:is([data-chip], [data-decline]) *)')
const serviceCross = (table: ScenarioTable) =>
    onBoard(table, `[data-pick="${Service1}"] [data-decline] [role="button"]`)
const BramService1 = '[data-world="service:p2:1"]'

scenario(
    'S36 R-4.9-H1 The service ask after a win: the seat’s disc chip and a red cross by space 1, nothing in the tray; the chip places the disc',
    'conquer-service-ask',
    async (table) => {
        await expect(serviceChipDrawn(table)).toHaveAttribute('aria-label', 'Service space 1')
        await expect(serviceCross(table)).toHaveCount(1)
        await expect(table.panel()).not.toContainText('Service disc?')
        await expect(table.panel().locator('[data-rows="disc"]')).toHaveCount(0)
        await expectFramed(table, [
            serviceRing(table),
            serviceChipDrawn(table),
            serviceCross(table)
        ])
        await expectPressable(table, serviceChip(table).or(serviceCross(table)))
        await shot(table, 'service')

        const flights = await table.flightsOf(async () => {
            const sent = await sentBy(table, () => pressOnBoard(table, serviceChip(table)))
            expect(sent).toHaveLength(1)
            expect(sent[0]).toMatchObject({
                type: ActionType.PlaceDisc,
                place: true,
                metadata: { disc: 'military', space: 'track.military.1' }
            })
        })
        expect(flights.filter((flight) => flight.startsWith('markers: '))).toHaveLength(1)
        await table.settled()
        await expect(table.page.locator(BramService1)).toHaveCount(1)
        await expect(serviceChipDrawn(table)).toHaveCount(0)
        await shot(table, 'service-placed')
    },
    EveryWidth
)

scenario(
    'S36 R-4.9-H1 The red cross keeps the disc: one Action, and space 1 stays open',
    'conquer-service-ask',
    async (table) => {
        const sent = await sentBy(table, () => pressOnBoard(table, serviceCross(table)))
        expect(sent).toHaveLength(1)
        expect(sent[0]).toMatchObject({ type: ActionType.PlaceDisc, place: false })
        await table.settled()
        await expect(table.page.locator(BramService1)).toHaveCount(0)
    },
    EveryWidth
)

scenario(
    'S36 R-X.1 Cleo watching the service ask sees no chip and no cross',
    'conquer-service-ask',
    async (table) => {
        await table.showSeat('p3')
        await expect(table.pick(Service1)).toHaveCount(1)
        await expect(serviceChipDrawn(table)).toHaveCount(0)
        await expect(serviceCross(table)).toHaveCount(0)
    }
)

/** R-3.14.2 Bram's seal under his serf at Forest 2, his to take back. */
const BramSeal = 'seal:space.forest.2:serf'
const sealPick = (table: ScenarioTable) => onBoard(table, `[data-pick="${BramSeal}"]`)
const sealPress = (table: ScenarioTable) => sealPick(table).locator('[role="button"]')

scenario(
    'S39 R-3.14.2 The seal lit in its own turn: one press takes it back and it flies home; Undo puts it back',
    'starve-reclaim',
    async (table) => {
        await expect(sealPick(table)).toHaveAttribute('data-pick-role', 'lit')
        await expect(table.row('Immunity 1')).toHaveCount(0)
        expect(await table.mapDims()).toBe(false)
        await expectPressable(table, sealPress(table))
        await shot(table, 'reclaim')

        const flights = await table.flightsOf(async () => {
            const sent = await sentBy(table, () => pressOnBoard(table, sealPress(table)))
            expect(sent).toHaveLength(1)
            expect(sent[0]).toMatchObject({
                type: ActionType.ReclaimImmunitySeal,
                spaceId: 'space.forest.2',
                role: 'serf'
            })
        })
        expect(flights).toContain("seals: king's seal")
        await table.settled()
        await expect(table.page.locator(SerfWorld).locator('[data-immune]')).toHaveCount(0)
        await expect(sealPick(table)).toHaveCount(0)
        await shot(table, 'reclaimed')

        await table.press(table.undo())
        await table.settled()
        await expect(table.page.locator(SerfWorld).locator('[data-immune]')).toHaveCount(1)
        await expect(sealPick(table)).toHaveAttribute('data-pick-role', 'lit')
    },
    EveryWidth
)

scenario(
    'S39 R-3.14.2 During a card pick the seal stays lit and bright under the dim, and one press still takes it back',
    'starve-reclaim',
    async (table) => {
        await table.playCard('Migrate')
        expect(await table.mapDims()).toBe(true)
        await expect(sealPick(table)).toHaveAttribute('data-pick-role', 'lit')
        await expectPressable(table, sealPress(table))
        await shot(table, 'reclaim-under-dim')
        const sent = await sentBy(table, () => pressOnBoard(table, sealPress(table)))
        expect(sent).toHaveLength(1)
        expect(sent[0]).toMatchObject({ type: ActionType.ReclaimImmunitySeal })
    },
    EveryWidth
)

scenario(
    'S39 R-X.1 Ana and Cleo see the seal unlit, with nothing to press',
    'starve-reclaim',
    async (table) => {
        for (const seat of ['p1', 'p3']) {
            await table.showSeat(seat)
            await expect(table.page.locator(SerfWorld).locator('[data-immune]')).toHaveCount(1)
            await expect(sealPick(table)).toHaveCount(0)
        }
    }
)

const fillOf = (table: ScenarioTable, playerId: string): Promise<string> =>
    table.page.evaluate((id) => window.feudumSession.paintOf(id).fill, playerId)

const ringStrokes = (pick: Locator): Promise<string[]> =>
    pick.evaluate((element) =>
        [...element.querySelectorAll('rect[stroke]')]
            .map((ring) => ring.getAttribute('stroke') ?? '')
            .filter((stroke) => stroke !== 'none' && !stroke.includes('halo'))
    )

scenario(
    "S33 R-X.1 Cleo watching Ana asked: Ana's knight ringed in Ana's colour, Bram's tally in Bram's, no gold, no dim, no chips",
    'conquer-asked-defend',
    async (table) => {
        await table.showSeat('p3')
        await table.boardAtRest()
        const ana = await fillOf(table, 'p1')
        const bram = await fillOf(table, 'p2')
        await expect(table.pick(AnaKnight)).toHaveAttribute('data-pick-role', 'being-decided')
        expect(await ringStrokes(table.pick(AnaKnight))).toEqual([ana])
        const wins = tally(table).locator('[data-wins] [data-tally-ring]')
        await expect(wins).toHaveAttribute('stroke', bram)
        expect(await table.mapDims()).toBe(false)
        await expect(answerOf(table)).toHaveCount(0)
        await expect(onBoard(table, '[data-chip]')).toHaveCount(0)
        await expect(onBoard(table, '[data-pick-role="lit"]')).toHaveCount(0)
        await expect(
            table.page.locator('[data-board-surface] [stroke="var(--feudum-accent)"]')
        ).toHaveCount(0)
        await shot(table, 'watching')
    },
    EveryWidth
)

scenario(
    "S36 R-X.1 Cleo watching the service ask: space 1 ringed in Bram's colour, no gold",
    'conquer-service-ask',
    async (table) => {
        await table.showSeat('p3')
        await table.boardAtRest()
        const bram = await fillOf(table, 'p2')
        await expect(table.pick(Service1)).toHaveAttribute('data-pick-role', 'being-decided')
        expect(await ringStrokes(table.pick(Service1))).toEqual([bram])
        expect(await table.mapDims()).toBe(false)
    }
)

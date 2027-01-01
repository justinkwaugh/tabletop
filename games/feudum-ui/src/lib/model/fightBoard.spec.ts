import { addPawn, buildFeudum, holdWrit } from '@tabletop/feudum/testing'
import { flushSync } from 'svelte'
import { assertExists, type BoundingBox } from '@tabletop/common'
import {
    MachineState,
    Spaces,
    type ActionCardKind,
    type HydratedFeudumGameState,
    type SpaceId
} from '@tabletop/feudum'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { MapArea, SpaceRingFrame, spaceGeometry } from '$lib/utils/boardGeometry.js'
import { fixtureNamed } from '$lib/testing/fixtures.js'
import { FeudumHost, settled } from '$lib/testing/sessionHarness.js'
import {
    atPlayingCards,
    emptySpace,
    emptySpaces,
    giveGood,
    type TurnTable
} from '$lib/testing/turnTable.js'
import { sizedOffer } from './boardChrome.js'
import {
    pawnTarget,
    roleOf,
    type BoardOffer,
    type BoardTarget,
    type BoardTargetOffer
} from './boardOffer.js'
import { middleOf, squareAround } from './boxes.js'
import { chipSizesAt } from './chipSize.js'
import {
    answerBoxes,
    drawnPick,
    fightBoxes,
    litBoxes,
    placeFight,
    rowBoxes,
    sizedAsk,
    TallyWidth,
    targetBox,
    type DrawnPick,
    type FightPlace
} from './fightBoard.js'
import { spaceChipBoxes } from './ownChips.js'
import type { ViewRoom } from './packedChips.js'
import { ChipRise, packedOffer, PieceFrame, shownOn, standingRings } from './spaceChips.js'
import type { FeudumGameSession } from './session.svelte.js'

let host: FeudumHost | undefined

beforeEach(() => {
    vi.spyOn(console, 'log').mockImplementation(() => undefined)
})

afterEach(() => {
    host?.close()
    host = undefined
    vi.restoreAllMocks()
})

async function atCards(
    cards: readonly ActionCardKind[],
    arrange: (state: HydratedFeudumGameState, turn: TurnTable) => void
): Promise<TurnTable & { session: FeudumGameSession }> {
    const turn = await atPlayingCards(cards, {})
    host = turn.host
    turn.host.edit((state) => {
        arrange(state, turn)
        state.recomputeRanks()
    })
    return { ...turn, session: await turn.host.openSeat(turn.seat) }
}

function overlaps(a: BoundingBox, b: BoundingBox): boolean {
    return (
        a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height
    )
}

function inMap(box: BoundingBox): boolean {
    return (
        box.x >= MapArea.x &&
        box.y >= MapArea.y &&
        box.x + box.width <= MapArea.x + MapArea.width &&
        box.y + box.height <= MapArea.y + MapArea.height
    )
}

function middleSpaces(state: HydratedFeudumGameState, kind: 'outpost' | 'farm'): SpaceId[] {
    const middle = { x: MapArea.x + MapArea.width / 2, y: MapArea.y + MapArea.height / 2 }
    const off = (spaceId: SpaceId) => {
        const { centre } = spaceGeometry(spaceId)
        return Math.hypot(centre.x - middle.x, centre.y - middle.y)
    }
    return emptySpaces(state, kind).toSorted((a, b) => off(a) - off(b))
}

async function fights(count: number) {
    let spaces: SpaceId[] = []
    const table = await atCards(['conquer', 'tax', 'move'], (state, { seat, other }) => {
        spaces = middleSpaces(state, 'outpost').slice(0, count)
        for (const spaceId of spaces) {
            addPawn(state, seat, 'knight', spaceId)
            addPawn(state, other, 'knight', spaceId)
        }
    })
    const { session, other } = table
    session.pressTurnCard('conquer')
    flushSync()
    const [first] = spaces
    assertExists(first, 'Two outposts')
    const pawn = session.gameState.getPlayerState(other).pawns.find((one) => one.spaceId === first)
    assertExists(pawn, 'The defender stands there')
    await session.pressTurnTarget(pawnTarget(other, pawn.n))
    flushSync()
    return { ...table, spaceId: first }
}

function placed(session: FeudumGameSession, phone: boolean): FightPlace {
    const fight = session.boardFight
    assertExists(fight, 'R-4.8.2 The staged Conquer has its fight')
    return placeFight(session.gameState, session.boardOffer, fight, phone)
}

describe('R-4.8.2 Contract, Pick conventions: the tally beside the fight', () => {
    it.each([
        ['a desk', false],
        ['a phone', true]
    ])('on %s it stands on the map, clear of every lit target and tab', async (_name, phone) => {
        const { session } = await fights(2)
        const place = placed(session, phone)
        const lit = litBoxes(session.gameState, session.boardOffer)
        expect(lit.length).toBeGreaterThan(1)
        for (const box of fightBoxes(place)) {
            expect(inMap(box)).toBe(true)
            for (const other of lit) {
                expect(overlaps(box, other)).toBe(false)
            }
        }
    })

    it('a desk puts it beside the space; a phone above it', async () => {
        const { session, spaceId } = await fights(1)
        const { centre } = spaceGeometry(spaceId)
        const desk = placed(session, false).card
        expect(desk.x > centre.x || desk.x + desk.width < centre.x).toBe(true)
        const phone = placed(session, true).card
        expect(phone.y + phone.height).toBeLessThan(centre.y)
    })

    it('held sideways it stands past its picked target’s own chip', async () => {
        const { session, spaceId, other } = await fights(2)
        const { boardFight: fight, gameState, boardOffer } = session
        assertExists(fight, 'R-4.8.2 The staged Conquer has its fight')
        const targets = [...boardOffer.targets]
        const [, lit] = targets.find(([, { chip }]) => chip !== undefined) ?? []
        assertExists(lit?.chip, 'The target still lit has its chip')
        const defender = gameState
            .getPlayerState(other)
            .pawns.find((one) => one.spaceId === spaceId)
        assertExists(defender, 'The defender stands there')
        const picked = {
            ...boardOffer,
            targets: new Map([
                ...targets,
                [pawnTarget(other, defender.n), { role: 'picked' as const, chip: lit.chip }]
            ])
        }
        for (const scale of [0.35, 0.5, 0.7]) {
            const offer = sizedOffer(picked, chipSizesAt(scale, true, true))
            const chips = spaceChipBoxes(gameState, offer, spaceId)
            expect(chips.length).toBeGreaterThan(0)
            for (const box of fightBoxes(placeFight(gameState, offer, fight, false))) {
                expect(inMap(box)).toBe(true)
                expect(chips.filter((chip) => overlaps(box, chip))).toEqual([])
            }
        }
    })

    it("a feudum's tally on a phone stands below it", async () => {
        let spaceId: SpaceId = 'space.desert.1'
        const { session, other } = await atCards(['conquer', 'tax'], (state, { seat, other }) => {
            spaceId = emptySpace(state, 'farm')
            buildFeudum(state, other, spaceId)
            addPawn(state, seat, 'knight', spaceId)
        })
        session.pressTurnCard('conquer')
        flushSync()
        await session.pressTurnTarget(`feudum:${spaceId}`)
        flushSync()
        expect(session.boardFight?.tally.defenderId).toBe(other)
        const { centre } = spaceGeometry(spaceId)
        expect(placed(session, true).card.y).toBeGreaterThan(centre.y)
    })
})

const Views = [
    { view: 'a desk', scale: 0.775, phone: false, sideways: false, drawnAt: 1 },
    { view: 'an upright phone at rest', scale: 0.5036, phone: true, sideways: false, drawnAt: 1.3 },
    { view: 'an upright phone closer', scale: 1.0072, phone: true, sideways: false, drawnAt: 0.65 },
    { view: 'a phone held sideways', scale: 0.5036, phone: true, sideways: true, drawnAt: 1.3 }
] as const

interface View {
    readonly scale: number
    readonly phone: boolean
    readonly sideways: boolean
    readonly narrow?: boolean
}

function drawnIn(
    { gameState, boardOffer, boardFight, boardAnswer }: FeudumGameSession,
    { scale, phone, sideways, narrow = false }: View,
    room?: ViewRoom
): DrawnPick {
    const sizes = chipSizesAt(scale, phone, sideways, room)
    return drawnPick(
        gameState,
        packedOffer(gameState, sizedOffer(boardOffer, sizes), true),
        sizedAsk(
            {
                ...(boardFight ? { fight: boardFight } : {}),
                ...(boardAnswer ? { answer: boardAnswer } : {})
            },
            sizes.pressed
        ),
        phone && !sideways,
        narrow
    )
}

function drawnFight(session: FeudumGameSession, view: View): FightPlace {
    const { fightPlace } = drawnIn(session, view)
    assertExists(fightPlace, 'R-4.8.2 The fight has its place')
    return fightPlace
}

describe('R-4.8.2 Contract, Pick conventions: the panel and its send', () => {
    it.each(Views)(
        '$view draws the panel $drawnAt of its own units to the board’s',
        async (view) => {
            const { session } = await fights(1)
            const { card, scale } = drawnFight(session, view)
            expect(scale).toBeCloseTo(view.drawnAt)
            expect(TallyWidth).toBe(204)
            expect(card.width).toBeCloseTo(204 * view.drawnAt)
            // One row of 34 and the totals' 46, 6 under them, 8 of room over and under.
            expect(card.height).toBeCloseTo(102 * view.drawnAt)
        }
    )

    it.each(Views)('$view keeps the panel where the pick put it once it is sent', async (view) => {
        const { session } = await fights(2)
        const before = drawnFight(session, view)
        expect(before.send).toBeDefined()
        await session.sendFight()
        await settled(session)
        expect(session.gameState.flow.combat).toBeDefined()
        expect(session.boardFight).toBeDefined()
        expect(drawnFight(session, view).card).toEqual(before.card)
    })

    /** A 375 wide phone's view, in px, over its zoom row. */
    const UprightView = { width: 329, height: 344 }
    const Closer = [1.0072, 0.8, 0.65, 0.5036]

    it('R-4.8.2 near the map’s top it stands beside a lone target, and the extras’ rows on the map under them, at any zoom an upright phone has', async () => {
        const table = await fixtureNamed('conquer-commit-writs').build()
        host = table.host
        const session = await table.host.openSeat(table.seat)
        flushSync()
        for (const scale of Closer) {
            const place = drawnFight(session, { scale, phone: true, sideways: false })
            const { spaceId } = session.boardFight?.tally ?? {}
            assertExists(spaceId, 'R-4.8.2 The attacker is adding to its fight')
            expect(place.card.x, `at ${scale}`).toBeGreaterThan(spaceGeometry(spaceId).centre.x)
            expect(place.rows.length).toBe(3)
            const boxes = rowBoxes(place.rows)
            for (const box of boxes) {
                expect(inMap(box), `at ${scale}`).toBe(true)
                expect(overlaps(box, place.card), `at ${scale}`).toBe(false)
            }
            if (scale < 0.9) {
                const all = [...boxes, place.card]
                const right = Math.max(...all.map(({ x, width }) => x + width))
                const foot = Math.max(...all.map(({ y, height }) => y + height))
                const across = right - Math.min(...all.map(({ x }) => x))
                const down = foot - Math.min(...all.map(({ y }) => y))
                expect(across * scale, `at ${scale}`).toBeLessThan(UprightView.width)
                expect(down * scale, `at ${scale}`).toBeLessThan(UprightView.height)
            }
        }
    })

    /** A phone held sideways: its view is 468 px across at 812 wide, 210 px down. */
    const Low = { scale: 0.5036, phone: true, sideways: true }

    function standing(state: HydratedFeudumGameState, offer: BoardOffer, spaceId: SpaceId) {
        const { x, y } = spaceGeometry(spaceId).countChip
        const { more } = shownOn(state, offer, spaceId)
        const rings = [...standingRings(state, offer, spaceId)].filter(([target]) =>
            ['lit', 'picked'].includes(roleOf(offer, target))
        )
        return [
            ...rings.map(([, ring]) => ring),
            ...(more > 0 ? [{ x: x - 14, y: y - 10, width: 28, height: 20 }] : [])
        ]
    }

    const Fight = 'space.forest.2'

    async function eachStage(
        fixture: string,
        target: BoardTarget,
        check: (session: FeudumGameSession, stage: string) => void
    ) {
        const table = await fixtureNamed(fixture).build()
        host = table.host
        const session = await table.host.openSeat(table.seat)
        session.pressTurnCard('conquer')
        flushSync()
        check(session, 'lit')
        await session.pressTurnTarget(target)
        flushSync()
        check(session, 'picked')
    }

    const UprightViews = [...Closer, 0.8895].map((scale) => ({
        scale,
        phone: true,
        sideways: false
    }))
    const Desk = { scale: 0.7753, phone: false, sideways: false }

    it.each([
        { fixture: 'conquer-broken', target: 'pawn:p1:1', views: [Desk, Low, ...UprightViews] },
        { fixture: 'conquer-monster', target: 'monster:behemoth', views: [Low, ...UprightViews] },
        {
            fixture: 'conquer-feudum',
            target: 'feudum:space.forest.2',
            views: [Desk, Low, ...UprightViews]
        }
    ] as const)(
        'Contract, Pick conventions: $fixture: no tab stands over a ring, a picked one raised, nor over the space’s count',
        async ({ fixture, target, views }) => {
            await eachStage(fixture, target, (session, stage) => {
                for (const view of views) {
                    const { offer } = drawnIn(session, view)
                    const stands = standing(session.gameState, offer, Fight)
                    const tabs = spaceChipBoxes(session.gameState, offer)
                    expect(tabs.length).toBeGreaterThan(0)
                    expect(
                        tabs.filter((tab) => stands.some((one) => overlaps(tab, one))),
                        `${stage} at ${view.scale}`
                    ).toEqual([])
                }
            })
        }
    )

    it('Contract, Pick conventions: a desk’s tab keeps its place over the pieces as they rest when one beside it rises', async () => {
        const slots = spaceGeometry(Fight).pieceSlots.slice(0, 3)
        const foot = Math.min(...slots.map(({ y }) => y)) - PieceFrame / 2 - ChipRise
        await eachStage('conquer-monster', 'monster:behemoth', (session, stage) => {
            const tabs = spaceChipBoxes(session.gameState, drawnIn(session, Desk).offer)
            expect(
                tabs.map(({ y, height }) => y + height),
                stage
            ).toEqual(tabs.map(() => expect.closeTo(foot)))
        })
    })

    it('Contract, Pick conventions: upright, a column of tabs under the fight keeps within what the view shows of it and the panel', async () => {
        await eachStage('conquer-broken', 'pawn:p1:1', (session, stage) => {
            for (const view of stage === 'picked' ? UprightViews : []) {
                const { offer, fightPlace } = drawnIn(session, view)
                assertExists(fightPlace, 'R-4.8.2 The pick has its fight')
                const fight = [
                    ...standing(session.gameState, offer, Fight),
                    ...fightBoxes(fightPlace)
                ]
                const tabs = spaceChipBoxes(session.gameState, offer)
                const across = (boxes: readonly BoundingBox[]) =>
                    Math.max(...boxes.map(({ x, width }) => x + width)) -
                    Math.min(...boxes.map(({ x }) => x))
                expect(across([...tabs, ...fight]), `at ${view.scale}`).toBeLessThanOrEqual(
                    Math.max(300 / view.scale, across(fight)) + 0.01
                )
                expect(tabs.filter((tab) => fight.some((one) => overlaps(tab, one)))).toEqual([])
            }
        })
    })

    it('Contract, Phone layout: in a narrow view three tabs, and then two and the panel, stand round their fight in one view of it, clear of the zoom row', async () => {
        /**
         * A 667 by 375 phone's view, 323 px by 181, its frame's 12 px in, and the zoom row's
         * corner.
         */
        const room = { width: 299, height: 157, corner: { width: 112, height: 40 } }
        const view = { width: 323 / Low.scale, height: 181 / Low.scale }
        await eachStage('conquer-broken', 'pawn:p1:1', (session, stage) => {
            const { offer, fightPlace } = drawnIn(session, { ...Low, narrow: true }, room)
            const tabs = spaceChipBoxes(session.gameState, offer)
            const panel = fightPlace ? fightBoxes(fightPlace) : []
            const stands = [...standing(session.gameState, offer, Fight), ...panel]
            expect(offer.packed, stage).toBeDefined()
            expect(tabs.length).toBe(stage === 'lit' ? 3 : 2)
            tabs.forEach((tab, index) => {
                expect(inMap(tab)).toBe(true)
                const others = [...stands, ...tabs.slice(index + 1)]
                expect(
                    others.filter((one) => overlaps(tab, one)),
                    stage
                ).toEqual([])
            })
            const all = [...tabs, ...stands]
            const right = Math.max(...all.map(({ x, width }) => x + width))
            const foot = Math.max(...all.map(({ y, height }) => y + height))
            const top = Math.min(...all.map(({ y }) => y))
            expect(right - Math.min(...all.map(({ x }) => x))).toBeLessThan(view.width)
            expect(foot - top).toBeLessThan(view.height)
            const row = {
                x: right + 12 / Low.scale - view.width,
                y: top - 12 / Low.scale + view.height - 40 / Low.scale,
                width: 112 / Low.scale,
                height: 40 / Low.scale
            }
            expect(
                all.filter((one) => overlaps(one, row)),
                stage
            ).toEqual([])
        })
    })

    it('Contract, Phone layout: a narrow view leaves another pick’s chips on one space as they were packed', async () => {
        const table = await fixtureNamed('conquer-broken').build()
        host = table.host
        const session = await table.host.openSeat(table.seat)
        session.pressTurnCard('conquer')
        flushSync()
        const { gameState, boardOffer } = session
        const targets = [...boardOffer.targets].map(
            ([target, one]): [BoardTarget, BoardTargetOffer] => [
                target,
                one.chip ? { ...one, chip: { kind: 'gain', label: '+3 vp', tone: 'amber' } } : one
            ]
        )
        const room = { width: 299, height: 157, corner: { width: 112, height: 40 } }
        const sizes = chipSizesAt(Low.scale, true, true, room)
        const offer = packedOffer(
            gameState,
            sizedOffer({ ...boardOffer, targets: new Map(targets) }, sizes),
            true
        )
        expect(spaceChipBoxes(gameState, offer).length).toBeGreaterThan(1)
        const { offer: drawn } = drawnPick(gameState, offer, {}, false, true)
        expect(drawn.packed).toEqual(offer.packed)
    })

    it.each([
        { fixture: 'conquer-asks', target: 'pawn:p1:1', wide: 'left' },
        { fixture: 'conquer-broken', target: 'pawn:p1:1', wide: 'left' },
        { fixture: 'conquer-monster', target: 'monster:behemoth', wide: 'left' },
        { fixture: 'conquer-feudum', target: 'feudum:space.forest.2', wide: 'right' }
    ] as const)(
        'R-4.8.2 Contract, Phone layout: held sideways $fixture has its panel at the $wide, close by the fight; at the right in a narrow view; and the same once it is sent',
        async ({ fixture, target, wide }) => {
            const table = await fixtureNamed(fixture).build()
            host = table.host
            const session = await table.host.openSeat(table.seat)
            session.pressTurnCard('conquer')
            flushSync()
            await session.pressTurnTarget(target)
            flushSync()
            const spaceId = session.boardFight?.tally.spaceId
            assertExists(spaceId, 'R-4.8.2 The pick has its fight')
            const { centre } = spaceGeometry(spaceId)
            const cards = () =>
                [false, true].map((narrow) => drawnFight(session, { ...Low, narrow }).card)
            const [inWide, inNarrow] = cards()
            for (const [card, right] of [
                [inWide, wide === 'right'],
                [inNarrow, true]
            ] as const) {
                expect(card.x > centre.x).toBe(right)
                const gap = right ? card.x - centre.x : centre.x - card.x - card.width
                expect(gap).toBeGreaterThan(0)
                expect(gap).toBeLessThan(3 * PieceFrame)
            }
            await session.sendFight()
            await settled(session)
            if (session.boardFight) {
                expect(cards()).toEqual([inWide, inNarrow])
            }
        }
    )

    it('R-4.8.2 Contract, Phone layout: held sideways the extras’ rows stand right of the panel, under the fight’s pieces, all of it no wider than the view', async () => {
        const table = await fixtureNamed('conquer-commit-writs').build()
        host = table.host
        const session = await table.host.openSeat(table.seat)
        flushSync()
        const spaceId = session.boardFight?.tally.spaceId
        assertExists(spaceId, 'R-4.8.2 The attacker is adding to its fight')
        const { card, rows } = drawnFight(session, Low)
        expect(rows.length).toBe(3)
        const boxes = rowBoxes(rows)
        const { gameState, boardOffer } = session
        const pieces = shownOn(gameState, boardOffer, spaceId).shown.map((_piece, slot) => {
            const { x, y } = spaceGeometry(spaceId).pieceSlots[slot]
            const half = PieceFrame / 2
            return { x: x - half, y: y - half, width: PieceFrame, height: PieceFrame }
        })
        expect(pieces.length).toBe(4)
        for (const box of boxes) {
            expect(box.x).toBeGreaterThan(card.x + card.width)
            expect(pieces.filter((piece) => overlaps(box, piece))).toEqual([])
        }
        const right = Math.max(...boxes.map(({ x, width }) => x + width))
        expect((right - card.x) * Low.scale).toBeLessThan(468 - 24)
    })

    it.each(Views)(
        '$view gives the send a finger’s press, on its tab and on no target',
        async (view) => {
            const { session } = await fights(2)
            const { send, card } = drawnFight(session, view)
            assertExists(send, 'R-4.8.2 The attacker may send')
            const { press, at } = send
            expect(press.height * view.scale).toBeGreaterThanOrEqual(44 - 0.01)
            expect(press.width * view.scale).toBeGreaterThanOrEqual(44 - 0.01)
            expect(at.y).toBeGreaterThan(card.y + card.height)
            expect(press.y).toBeLessThan(at.y)
            expect(press.y + press.height).toBeGreaterThan(at.y)
            const sizes = chipSizesAt(view.scale, view.phone, view.sideways)
            const lit = litBoxes(session.gameState, sizedOffer(session.boardOffer, sizes))
            expect(lit.filter((box) => overlaps(press, box))).toEqual([])
        }
    )

    it.each(Views)(
        '$view stands the panel and its send clear of every ring, tab and piece',
        async (view) => {
            const { session } = await fights(2)
            const { gameState, boardOffer } = session
            const place = drawnFight(session, view)
            const sizes = chipSizesAt(view.scale, view.phone, view.sideways)
            const offer = packedOffer(gameState, sizedOffer(boardOffer, sizes), true)
            const pieces = Spaces.flatMap(({ id }) =>
                shownOn(gameState, offer, id).shown.map((_piece, slot) => {
                    const { x, y } = spaceGeometry(id).pieceSlots[slot]
                    return {
                        x: x - PieceFrame / 2,
                        y: y - PieceFrame / 2,
                        width: PieceFrame,
                        height: PieceFrame
                    }
                })
            )
            const lit = litBoxes(gameState, offer)
            expect(lit.length).toBeGreaterThan(2)
            for (const box of fightBoxes(place)) {
                expect(inMap(box)).toBe(true)
                expect([...lit, ...pieces].filter((other) => overlaps(box, other))).toEqual([])
            }
        }
    )
})

describe('R-4.8.2 the commit: its extras in rows by the attacker', () => {
    async function committing() {
        let spaceId: SpaceId = 'space.desert.1'
        const table = await atCards(['conquer', 'tax'], (state, { seat, other }) => {
            const [middle] = middleSpaces(state, 'outpost')
            assertExists(middle, 'A free outpost')
            spaceId = middle
            addPawn(state, seat, 'knight', spaceId)
            addPawn(state, other, 'knight', spaceId)
            state.getPlayerState(other).played.push({ kind: 'defend', use: 'regular' })
            giveGood(state, seat, 'saltpeter')
            giveGood(state, seat, 'saltpeter')
            giveGood(state, seat, 'wood')
            giveGood(state, seat, 'iron')
            holdWrit(state, seat, 'writ.mandate.1')
            holdWrit(state, seat, 'writ.mandate.3')
        })
        const { session, other } = table
        session.pressTurnCard('conquer')
        flushSync()
        const pawn = session.gameState
            .getPlayerState(other)
            .pawns.find((one) => one.spaceId === spaceId)
        assertExists(pawn, 'The defender stands there')
        await session.pressTurnTarget(pawnTarget(other, pawn.n))
        flushSync()
        await session.sendFight()
        await settled(session)
        expect(session.gameState.machineState).toBe(MachineState.CommittingAttack)
        return { ...table, spaceId }
    }

    it.each([
        ['a desk', false],
        ['a phone', true]
    ])(
        'on %s the saltpeter and two weapon rows stand on the map, apart, and clear of the tally',
        async (_name, phone) => {
            const { session, spaceId } = await committing()
            const place = placed(session, phone)
            expect(place.rows.map(({ row }) => row.key)).toEqual([
                'saltpeter',
                'writ.mandate.1',
                'writ.mandate.3'
            ])
            const boxes = place.rows.map((row) => rowBoxes([row]))
            for (const [index, row] of boxes.entries()) {
                for (const box of row) {
                    expect(inMap(box)).toBe(true)
                    expect(overlaps(box, place.card)).toBe(false)
                    for (const other of boxes.slice(index + 1).flat()) {
                        expect(overlaps(box, other)).toBe(false)
                    }
                }
            }
            const { centre } = spaceGeometry(spaceId)
            const [top] = place.rows
            assertExists(top, 'A row')
            if (phone) {
                expect(top.cross.y).toBeGreaterThan(centre.y)
            } else {
                const [attacker] = spaceGeometry(spaceId).pieceSlots
                expect(top.cross.x).toBeLessThan(attacker.x)
            }
        }
    )
})

describe('R-3.14.1 Contract, Asked out of turn: the asked seat’s answer beside its piece', () => {
    function answerIn(session: FeudumGameSession, view: View) {
        const { gameState, boardOffer, boardAnswer, boardFight } = session
        assertExists(boardAnswer, 'R-3.14.1 The attacked seat is asked')
        assertExists(boardFight, 'R-4.8.2 It sees the tally')
        const { fightPlace, answerPlace } = drawnIn(session, view)
        assertExists(fightPlace, 'R-4.8.2 The tally has its place')
        assertExists(answerPlace, 'R-3.14.1 The answer has its place')
        const asked = targetBox(gameState, boardOffer, boardAnswer.target)
        assertExists(asked, 'R-3.14.1 What is attacked stands on the map')
        const { spaceId } = boardFight.tally
        const { pieceSlots } = spaceGeometry(spaceId)
        const size = chipSizesAt(view.scale, view.phone, view.sideways).pressed
        const chip = { ...boardAnswer.chip, size }
        return {
            answerPlace,
            boxes: answerBoxes({ ...boardAnswer, chip }, answerPlace),
            tally: fightPlace.card,
            asked,
            pieces: shownOn(gameState, boardOffer, spaceId).shown.map((_piece, slot) =>
                squareAround(pieceSlots[slot], PieceFrame)
            )
        }
    }

    async function answeredIn(
        fixture: 'conquer-asked-defend' | 'conquer-asked-no-defend',
        view: View
    ) {
        const table = await fixtureNamed(fixture).build()
        host = table.host
        const session = await table.host.openSeat('p1')
        flushSync()
        return answerIn(session, view)
    }

    const Asked: readonly (View & { readonly view: string })[] = [
        ...Views,
        {
            view: 'a narrow phone held sideways',
            scale: 0.5036,
            phone: true,
            sideways: true,
            narrow: true
        }
    ]

    it.each(Asked)(
        '$view: the chip and the cross stand on the map, close by the piece, and cover no piece of the fight, nor the tally',
        async (view) => {
            const { boxes, pieces, tally, asked } = await answeredIn('conquer-asked-defend', view)
            expect(pieces.length).toBe(4)
            for (const box of boxes) {
                expect(inMap(box)).toBe(true)
                expect([...pieces, tally].filter((other) => overlaps(box, other))).toEqual([])
                expect(box.y).toBeGreaterThan(asked.y + asked.height)
            }
            const [chip] = boxes
            expect(chip.y - asked.y - asked.height).toBeLessThan(PieceFrame)
        }
    )

    it.each(Asked)(
        '$view: attacked in its feudum, the seat has them clear of that ringed space too',
        async (view) => {
            const table = await fixtureNamed('conquer-feudum').build()
            host = table.host
            const attacker = await table.host.openSeat(table.seat)
            attacker.pressTurnCard('conquer')
            flushSync()
            await attacker.pressTurnTarget('feudum:space.forest.2')
            flushSync()
            const defender = attacker.boardFight?.tally.defenderId
            assertExists(defender, 'R-4.8.2 The feudum has its ruler')
            await attacker.sendFight()
            await settled(attacker)
            const session = await table.host.openSeat(defender)
            flushSync()
            const { boxes, pieces, tally, asked } = answerIn(session, view)
            for (const box of boxes) {
                expect(inMap(box)).toBe(true)
                expect([...pieces, tally, asked].filter((other) => overlaps(box, other))).toEqual(
                    []
                )
            }
        }
    )

    it('a desk with no ring to stand past has them past the space asked about, on the map', async () => {
        const table = await fixtureNamed('conquer-asked-defend').build()
        host = table.host
        const { gameState, boardOffer, boardAnswer, boardFight } = await table.host.openSeat('p1')
        assertExists(boardAnswer, 'R-3.14.1 The attacked seat is asked')
        assertExists(boardFight, 'R-4.8.2 It sees the tally')
        const target = pawnTarget('p1', 3)
        expect(targetBox(gameState, boardOffer, target)).toBeUndefined()
        const tally = { ...boardFight.tally, target, attackerId: 'p3' }
        const answer = { ...boardAnswer, target }
        const place = placeFight(gameState, boardOffer, { ...boardFight, tally }, false, answer)
        assertExists(place.answer, 'R-3.14.1 The answer has its place')
        const space = squareAround(spaceGeometry(tally.spaceId).centre, SpaceRingFrame)
        for (const box of answerBoxes(answer, place.answer)) {
            expect(inMap(box)).toBe(true)
            expect(overlaps(box, space)).toBe(false)
            expect(Math.abs(middleOf(box).x - middleOf(space).x)).toBeLessThan(3 * PieceFrame)
        }
    })

    it.each(Asked)(
        '$view: without Defend the cross stands in the very same place',
        async (view) => {
            const { answerPlace } = await answeredIn('conquer-asked-defend', view)
            host?.close()
            expect((await answeredIn('conquer-asked-no-defend', view)).answerPlace).toEqual(
                answerPlace
            )
        }
    )
})

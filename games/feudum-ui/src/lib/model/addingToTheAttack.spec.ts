import { flushSync } from 'svelte'
import { assertExists, type BoundingBox } from '@tabletop/common'
import { ActionType, Goods, MachineState, Spaces, type Good, type SpaceId } from '@tabletop/feudum'
import { giveTile, holdWrit } from '@tabletop/feudum/testing'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fixtureNamed, type FixtureName } from '$lib/testing/fixtures.js'
import { settled, type FeudumHost } from '$lib/testing/sessionHarness.js'
import { pickCard, pressTarget } from '$lib/testing/sessionSteps.js'
import { TableArea } from '$lib/utils/boardGeometry.js'
import { sizedOffer } from './boardChrome.js'
import { roleOf, type BoardTarget } from './boardOffer.js'
import { chipBox, DeclinePress } from './chipPairs.js'
import type { PressReach } from './chipPress.js'
import { ChipHeight, chipSizesAt } from './chipSize.js'
import {
    Tally,
    drawnPick,
    fightBoxes,
    rowBoxes,
    rowPresses,
    rowSize,
    sizedAsk,
    targetBox,
    type FightPlace
} from './fightBoard.js'
import type { ViewRoom } from './packedChips.js'
import type { FeudumGameSession } from './session.svelte.js'
import { packedOffer } from './spaceChips.js'

let host: FeudumHost | undefined

beforeEach(() => {
    vi.spyOn(console, 'log').mockImplementation(() => undefined)
})

afterEach(() => {
    host?.close()
    host = undefined
    vi.restoreAllMocks()
})

async function adding(name: FixtureName) {
    const table = await fixtureNamed(name).build()
    host = table.host
    const session = await table.host.openSeat(table.seat)
    flushSync()
    if (session.gameState.machineState === MachineState.PlayingCards) {
        pickCard(session, 'conquer')
        await pressTarget(session, name === 'conquer-feudum' ? Feudum : AnaKnight)
        await session.sendFight()
        await settled(session)
    }
    if (session.gameState.machineState === MachineState.AwaitingDefence) {
        await table.host.send('p1', {
            type: ActionType.AnswerAttack,
            flipDefend: false,
            revealsInfo: true
        })
        await settled(session)
    }
    flushSync()
    expect(session.gameState.machineState).toBe(MachineState.CommittingAttack)
    return { host: table.host, seat: table.seat, session }
}

const AnaKnight: BoardTarget = 'pawn:p1:1'
const Feudum: BoardTarget = 'feudum:space.forest.2'
const Sword = 'writ.mandate.3'
const Bow = 'writ.mandate.1'

const rowOf = (session: FeudumGameSession, key: string) => {
    const row = session.commitPanel?.rows.find((one) => one.key === key)
    assertExists(row, `R-4.8.2 The ${key} row is open`)
    return row
}

function press(session: FeudumGameSession, key: string, choice = 0): void {
    const one = rowOf(session, key).choices[choice]
    assertExists(one?.press, 'R-4.8.2 The chip can be pressed')
    one.press()
    flushSync()
}

function turnDown(session: FeudumGameSession, key: string): void {
    rowOf(session, key).cross.press()
    flushSync()
}

async function takeBack(session: FeudumGameSession): Promise<void> {
    await session.undo()
    flushSync()
}

const Presses: readonly {
    readonly what: string
    readonly does: (session: FeudumGameSession) => void | Promise<void>
    readonly less: Partial<Record<Good, number>>
}[] = [
    { what: 'saltpeter', does: (s) => press(s, 'saltpeter'), less: { saltpeter: 1 } },
    { what: 'saltpeter again', does: (s) => press(s, 'saltpeter'), less: { saltpeter: 2 } },
    { what: 'Undo', does: takeBack, less: { saltpeter: 1 } },
    { what: 'iron', does: (s) => press(s, Sword, 1), less: { saltpeter: 1, iron: 1 } },
    { what: 'the saltpeter cross', does: (s) => turnDown(s, 'saltpeter'), less: { iron: 1 } },
    { what: 'wood', does: (s) => press(s, Bow, 1), less: { iron: 1, wood: 1 } },
    { what: 'Undo', does: takeBack, less: { iron: 1 } },
    { what: 'the bow for free', does: (s) => press(s, Bow), less: { iron: 1 } }
]

describe('R-4.8.2 Contract, Follow-ups: adding to the attack is a pick on a dark map', () => {
    it.each([
        ['conquer-commit', AnaKnight],
        ['conquer-commit-writs', AnaKnight],
        ['conquer-no-ask', AnaKnight],
        ['conquer-feudum', Feudum]
    ] as const)(
        '%s: the target raised, each attacking piece ringed, none a press, the rest dark',
        async (name, attacked) => {
            const { session, seat } = await adding(name)
            const { gameState, boardOffer } = session
            const spaceId = gameState.flow.combat?.spaceId
            const attackers = gameState
                .getPlayerState(seat)
                .pawns.filter((pawn) => pawn.spaceId === spaceId)
                .map(({ n }) => `pawn:${seat}:${n}`)
            expect(attackers.length).toBeGreaterThan(1)
            expect(
                [...boardOffer.targets]
                    .map(([target, { role, still }]) => `${target} ${role} ${still ?? 'pressed'}`)
                    .toSorted()
            ).toEqual(
                [`${attacked} picked true`, ...attackers.map((one) => `${one} lit true`)].toSorted()
            )
            expect(boardOffer.dimsRest).toBe(true)
            expect(roleOf(boardOffer, 'space:space.desert.1')).toBe('dimmed')
        }
    )

    it('a feudum’s: no influence marker is asked for, so a row may stand over one', async () => {
        const { boardOffer } = (await adding('conquer-feudum')).session
        expect(
            [...boardOffer.targets.keys()].filter((target) => target.startsWith('marker:'))
        ).toEqual([])
    })

    it('is lit again as the send goes', async () => {
        const { session } = await adding('conquer-commit')
        expect(session.boardOffer.dimsRest).toBe(true)
        await session.sendFight()
        await settled(session)
        flushSync()
        expect([...session.boardOffer.targets.keys()]).not.toContain(AnaKnight)
    })
})

describe('R-4.8.2 Contract, The own plate: a press counts at once, on its own seat’s screen alone', () => {
    const plateOf = (session: FeudumGameSession) =>
        Object.fromEntries(
            (session.ownPlate?.cells ?? []).map(({ key, count }) => [
                key.replace('good:', ''),
                count
            ])
        )
    const panelOf = (session: FeudumGameSession, seat: string) =>
        Object.fromEntries(
            session.seatPanel(seat).supply.goods.map(({ good, count }) => [good, count])
        )

    it('the plate and the seat’s panel have what is left after each press, cross and Undo', async () => {
        const { session, seat } = await adding('conquer-commit-writs')
        const held = { ...session.gameState.getPlayerState(seat).goods }
        for (const { does, less } of Presses) {
            await does(session)
            const left = Object.fromEntries(
                Goods.map((good) => [good, held[good] - (less[good] ?? 0)])
            )
            expect(plateOf(session)).toMatchObject(left)
            expect(panelOf(session, seat)).toEqual(left)
            const { tally } = session.boardFight ?? {}
            const { commitPanel } = session
            assertExists(tally, 'R-4.8.2 The fight has its tally')
            assertExists(commitPanel, 'R-4.8.2 The extras are still to be added')
            const { attack, defence, attackerWins } = commitPanel.strength
            expect(tally.strength.attack.total).toBe(attack.total)
            expect(tally.strength.defence.total).toBe(defence.total)
            expect(tally.strength.attackerWins).toBe(attackerWins)
        }
    })

    it('R-X.1 no other seat’s page, nor a spectator’s, changes until the send', async () => {
        const { host: table, session } = await adding('conquer-commit-writs')
        const others = [
            await table.openSeat('p1'),
            await table.openSeat('p3'),
            await table.openSpectator()
        ]
        flushSync()
        const drawn = () =>
            others.map((other) =>
                JSON.stringify({
                    state: other.gameState.dehydrate(),
                    offer: [...other.boardOffer.targets],
                    dims: other.boardOffer.dimsRest,
                    fight: other.boardFight,
                    adds: other.commitPanel,
                    plate: other.ownPlate,
                    panels: other.gameState.players.map(({ playerId }) => other.seatPanel(playerId))
                })
            )
        const before = drawn()
        for (const { does } of Presses) {
            await does(session)
            expect(drawn()).toEqual(before)
        }
        await session.sendFight()
        await settled(session)
        await Promise.all(others.map((other) => settled(other)))
        flushSync()
        expect(drawn()).not.toEqual(before)
    })

    it('stays down through the send, and is told no second time as the good leaves', async () => {
        const { session, seat } = await adding('conquer-commit')
        const held = session.gameState.getPlayerState(seat).goods.saltpeter
        press(session, 'saltpeter')
        const seen: (number | undefined)[] = []
        const plan = session.flightAnimator.plan.bind(session.flightAnimator)
        const leaves = { playerId: seat, cell: 'good:saltpeter', count: held - 1, change: -1 }
        vi.spyOn(session.flightAnimator, 'plan').mockImplementation((change) => {
            seen.push(plateOf(session).saltpeter)
            return { ...plan(change), tallies: [{ ...leaves, at: 0 }] }
        })
        const told = vi.spyOn(session.plateTallies, 'onGameStateChange')
        await session.sendFight()
        await settled(session)
        flushSync()
        expect(told.mock.calls.flatMap(([{ tallies }]) => tallies)).toEqual([
            { ...leaves, change: 0, at: 0 }
        ])
        expect(new Set(seen)).toEqual(new Set([held - 1]))
        expect(plateOf(session).saltpeter).toBe(held - 1)
    })

    it('counts at once over a good still landing from the last flight', async () => {
        const { session, seat } = await adding('conquer-commit')
        const held = session.gameState.getPlayerState(seat).goods.saltpeter
        session.plateTallies.counts = new Map([['good:saltpeter', held]])
        press(session, 'saltpeter')
        expect(plateOf(session).saltpeter).toBe(held - 1)
        expect(panelOf(session, seat).saltpeter).toBe(held - 1)
    })

    it('R-4.4-H1 a tile that brings the good leaves the seat’s own counts', async () => {
        const table = await fixtureNamed('conquer-commit').build()
        host = table.host
        table.host.edit((state) => {
            const player = state.getPlayerState(table.seat)
            for (const good of Goods) {
                player.goods[good] = 0
            }
            holdWrit(state, table.seat, Bow)
            giveTile(state, table.seat)
        })
        const session = await table.host.openSeat(table.seat)
        flushSync()
        press(session, 'saltpeter')
        expect(plateOf(session)).toMatchObject({ saltpeter: 0, iron: 0, wood: 0 })
    })
})

const overlaps = (a: BoundingBox, b: BoundingBox) =>
    a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height

const cornerOf = ({ card }: FightPlace) => ({ x: card.x, y: card.y })

const chipsAt = ({ rows }: FightPlace) => new Map(rows.map(({ row, cross }) => [row.key, cross]))

describe('R-4.8.2 Contract, Pick framing: what is added moves nothing', () => {
    const Views = [
        { view: 'a desk', scale: 0.775, phone: false, sideways: false },
        { view: 'an upright phone at rest', scale: 0.5036, phone: true, sideways: false },
        { view: 'an upright phone closer', scale: 0.8, phone: true, sideways: false },
        { view: 'a phone held sideways', scale: 0.5036, phone: true, sideways: true }
    ] as const

    function drawn(session: FeudumGameSession, view: (typeof Views)[number]) {
        const { gameState, boardOffer, boardFight } = session
        assertExists(boardFight, 'R-4.8.2 The fight is drawn')
        const { scale, phone, sideways } = view
        const sizes = chipSizesAt(scale, phone, sideways)
        const { fightPlace, extra } = drawnPick(
            gameState,
            packedOffer(gameState, sizedOffer(boardOffer, sizes), true),
            sizedAsk({ fight: boardFight }, sizes.pressed),
            phone && !sideways,
            false
        )
        assertExists(fightPlace, 'R-4.8.2 The fight has its place')
        return { place: fightPlace, extra }
    }

    it.each(Views)(
        '$view keeps the tally’s top corner, each open row and the frame through every press',
        async (view) => {
            const { session } = await adding('conquer-commit-writs')
            const first = drawn(session, view)
            const places = chipsAt(first.place)
            expect(places.size).toBe(3)
            for (const { does } of Presses) {
                await does(session)
                const { place, extra } = drawn(session, view)
                expect(cornerOf(place)).toEqual(cornerOf(first.place))
                for (const [key, cross] of chipsAt(place)) {
                    expect(cross).toEqual(places.get(key))
                }
                expect(extra).toEqual(first.extra)
            }
        }
    )

    it.each(
        Views.flatMap((view) =>
            (
                [
                    'conquer-commit',
                    'conquer-commit-writs',
                    'conquer-no-ask',
                    'conquer-feudum'
                ] as const
            ).map((name) => ({ ...view, name }))
        )
    )(
        '$view, $name: no chip or cross covers a ringed piece, the tally or its send',
        async ({ name, ...view }) => {
            const { session } = await adding(name)
            const { place } = drawn(session, view)
            const { gameState, boardOffer } = session
            const rings = [...boardOffer.targets.keys()].flatMap(
                (target) => targetBox(gameState, boardOffer, target) ?? []
            )
            expect(rings).toHaveLength(boardOffer.targets.size)
            const rows = rowBoxes(place.rows)
            expect(rows.length).toBeGreaterThan(1)
            const others = [...rings, ...fightBoxes({ ...place, rows: [] })]
            for (const row of rows) {
                expect(others.filter((other) => overlaps(row, other))).toEqual([])
            }
        }
    )
})

describe('R-4.8.2 Contract, Phone layout: a view held sideways with no room for a phone’s sizes', () => {
    const Scale = 0.5036
    /** What a 667 by 375 phone's view leaves of itself, in px, its zoom row at its left foot. */
    const Room = { width: 299, height: 157, corner: { width: 112, height: 40 } }
    const LeastPress = 36
    const Hair = 0.01

    function drawnSnug(session: FeudumGameSession, room: ViewRoom = Room) {
        const { gameState, boardOffer, boardFight } = session
        assertExists(boardFight, 'R-4.8.2 The fight is drawn')
        const sizes = chipSizesAt(Scale, true, true, room)
        const { fightPlace, offer } = drawnPick(
            gameState,
            packedOffer(gameState, sizedOffer(boardOffer, sizes), true),
            sizedAsk({ fight: boardFight }, sizes.pressed),
            false,
            true
        )
        assertExists(fightPlace, 'R-4.8.2 The fight has its place')
        return { place: fightPlace, window: offer.packed?.window }
    }

    /** A hair off each side: two that share an edge don't meet. */
    function pressesOf(place: FightPlace, others: readonly BoundingBox[]): BoundingBox[] {
        const reaches = rowPresses(place, others)
        const press = (x: number, y: number, width: number, { up, down }: PressReach) => ({
            x: x + Hair,
            y: y - up + Hair,
            width: width - 2 * Hair,
            height: up + down - 2 * Hair
        })
        return place.rows.flatMap(({ row, chips, cross }, index) => {
            const before = DeclinePress.before * rowSize(row).unit
            const { chips: chipReaches, cross: reach } = reaches[index]
            return [
                ...chips.map(({ at, chip }, each) => {
                    const { x, width } = chipBox(chip.chip, at)
                    return press(x, at.y, width, chipReaches[each])
                }),
                press(cross.x - before, cross.y, before + reach.right, reach)
            ]
        })
    }

    function rimmed({ card, scale }: FightPlace): BoundingBox {
        const rim = (Tally.rim / 2) * scale
        const { x, y, width, height } = card
        return { x: x - rim, y: y - rim, width: width + 2 * rim, height: height + 2 * rim }
    }

    async function foughtIn(spaceId: SpaceId) {
        const table = await fixtureNamed('conquer-commit-writs').build()
        host = table.host
        table.host.edit((state) => {
            const { combat } = state.flow
            assertExists(combat, 'R-4.8 A fight is on')
            for (const { pawns } of state.players) {
                for (const pawn of pawns) {
                    if (pawn.spaceId === combat.spaceId) {
                        pawn.spaceId = spaceId
                    }
                }
            }
            combat.spaceId = spaceId
        })
        const session = await table.host.openSeat(table.seat)
        flushSync()
        return session
    }

    it.each(Spaces.map(({ id }) => id))(
        'in %s the fight, its three rows and its send stand whole in the view, apart, each press a finger’s',
        async (spaceId) => {
            const session = await foughtIn(spaceId)
            const { place, window } = drawnSnug(session)
            assertExists(window, 'Contract, Phone layout: the view holds it')
            expect(place.scale).toBe(1)
            expect(place.rows.map(({ row }) => row.key)[0]).toBe('saltpeter')
            const levels = place.rows.map(({ cross }) => cross.y)
            expect(levels).toEqual(levels.toSorted((a, b) => a - b))

            const air = 12 / Scale
            const view = {
                x: window.x - air,
                y: window.y - air,
                width: 323 / Scale,
                height: 181 / Scale
            }
            const zoomRow = {
                x: view.x,
                y: view.y + view.height - 40 / Scale,
                width: 112 / Scale,
                height: 40 / Scale
            }
            const { gameState, boardOffer } = session
            const rings = [...boardOffer.targets.keys()].flatMap(
                (target) => targetBox(gameState, boardOffer, target) ?? []
            )
            const rows = rowBoxes(place.rows)
            const tally = fightBoxes({ ...place, rows: [] })
            for (const { x, y, width, height } of [...rings, ...rows, ...tally]) {
                expect(x).toBeGreaterThanOrEqual(view.x)
                expect(y).toBeGreaterThanOrEqual(view.y)
                expect(x + width).toBeLessThanOrEqual(view.x + view.width)
                expect(y + height).toBeLessThanOrEqual(view.y + view.height)
            }
            const { send } = place
            assertExists(send, 'R-4.8.2 The attacker sends')
            const presses = pressesOf(place, [...rings, send.press])
            for (const [index, press] of presses.entries()) {
                expect(Math.min(press.width, press.height) * Scale).toBeGreaterThanOrEqual(
                    LeastPress
                )
                const others = [
                    ...presses.slice(index + 1),
                    ...rows.filter((_row, at) => at !== index),
                    ...rings,
                    send.press,
                    rimmed(place),
                    zoomRow
                ]
                expect(others.filter((other) => overlaps(press, other))).toEqual([])
            }
        }
    )

    const Wide = { width: 444, height: 186, corner: Room.corner }
    const Low = { width: 372, height: 145, corner: Room.corner }

    it.each([
        ['conquer-commit', 812, Wide, 44],
        ['conquer-commit-writs', 812, Wide, 44],
        ['conquer-no-ask', 812, Wide, 44],
        ['conquer-feudum', 812, Wide, 44],
        ['conquer-commit', 740, Low, 30],
        ['conquer-commit-writs', 740, Low, 30],
        ['conquer-no-ask', 740, Low, 44],
        ['conquer-feudum', 740, Low, 30],
        ['conquer-commit', 667, Room, 30],
        ['conquer-commit-writs', 667, Room, 30],
        ['conquer-no-ask', 667, Room, 44],
        ['conquer-feudum', 667, Room, 44]
    ] as const)(
        '%s, a phone %d px wide: a phone’s sizes where the view holds them, a desk’s and the board’s where not',
        async (name, _width, room, chip) => {
            const { session } = await adding(name)
            const { place, window } = drawnSnug(session, room)
            assertExists(window, 'Contract, Phone layout: the view holds it')
            const [row] = place.rows
            expect(ChipHeight * rowSize(row.row).unit * Scale).toBeCloseTo(chip)
            expect(place.scale).toBeCloseTo(chip === 44 ? 1.3 : 1)
            const presses = pressesOf(place, [])
            expect(presses.filter((press) => overlaps(press, rimmed(place)))).toEqual([])
        }
    )

    it('a view with no room for any of it has the closest of them, apart, each press on the table', async () => {
        const { session } = await adding('conquer-commit-writs')
        const { place, window } = drawnSnug(session, { width: 210, height: 80 })
        expect(window).toBeUndefined()
        expect(place.scale).toBe(1)
        const { send } = place
        assertExists(send, 'R-4.8.2 The attacker sends')
        const { gameState, boardOffer } = session
        const rings = [...boardOffer.targets.keys()].flatMap(
            (target) => targetBox(gameState, boardOffer, target) ?? []
        )
        const rows = rowBoxes(place.rows)
        for (const [index, row] of rows.entries()) {
            const others = [...rows.slice(index + 1), ...rings, rimmed(place), send.press]
            expect(others.filter((other) => overlaps(row, other))).toEqual([])
        }
        const levels = place.rows.map(({ cross }) => cross.y)
        const closest = Math.min(...levels.slice(1).map((y, index) => y - levels[index]))
        expect(closest * Scale).toBeCloseTo(36)
        for (const { x, y, width, height } of [...pressesOf(place, []), send.press]) {
            expect(x).toBeGreaterThanOrEqual(TableArea.x)
            expect(y).toBeGreaterThanOrEqual(TableArea.y)
            expect(x + width).toBeLessThanOrEqual(TableArea.x + TableArea.width)
            expect(y + height).toBeLessThanOrEqual(TableArea.y + TableArea.height)
        }
    })

    it('nothing added, turned down or taken back moves a row, the tally or the window', async () => {
        const { session } = await adding('conquer-commit-writs')
        const first = drawnSnug(session)
        const places = chipsAt(first.place)
        for (const { does } of Presses) {
            await does(session)
            const { place, window } = drawnSnug(session)
            expect(window).toEqual(first.window)
            expect(place.scale).toBe(1)
            expect(cornerOf(place)).toEqual(cornerOf(first.place))
            for (const [key, cross] of chipsAt(place)) {
                expect(cross).toEqual(places.get(key))
            }
        }
    })

    it('the tally keeps that size and place once the attack is sent', async () => {
        const { session } = await adding('conquer-commit-writs')
        const { gameState } = session
        const { place } = drawnSnug(session)
        const sizes = chipSizesAt(Scale, true, true)
        const { boardFight } = session
        assertExists(boardFight, 'R-4.8.2 The fight is drawn')
        const { offered: _offered, send: _send, ...sent } = boardFight
        const { fightPlace } = drawnPick(
            gameState,
            session.boardOffer,
            sizedAsk(
                {
                    fight: { ...sent, rows: [], snugAt: { ...cornerOf(place), scale: place.scale } }
                },
                sizes.pressed
            ),
            false,
            true
        )
        expect(fightPlace?.card).toEqual(place.card)
        expect(fightPlace?.scale).toBe(1)
    })
})

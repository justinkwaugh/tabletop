import { giveTile, holdWrit, showLocation } from '@tabletop/feudum/testing'
import { flushSync } from 'svelte'
import { assertExists } from '@tabletop/common'
import {
    ActionType,
    DiscardAnyTime,
    Goods,
    moveOffers,
    placeMarker,
    returnGoodToHaversack,
    Spaces,
    type ActionCardKind,
    type Character,
    type Good,
    type HydratedFeudumGameState,
    type MonsterId,
    type SpaceId,
    type WritId
} from '@tabletop/feudum'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { FeudumHost, settled } from '$lib/testing/sessionHarness.js'
import { abandonVessel, giveVessel, landscapeOn, sellOut, serfOn } from '@tabletop/feudum/testing'
import { atPlayingCards, ruleTown, type TurnTable } from '$lib/testing/turnTable.js'
import {
    chipOf,
    declinesOf,
    monsterTarget,
    pawnTarget,
    pieceTarget,
    pilferTarget,
    roleOf,
    spaceTarget,
    stackTarget,
    type BoardTarget
} from './boardOffer.js'
import { piecesOn, vesselsOn } from './mapView.js'
import { MoveStageOrder, type MoveDraftValues } from './moveDraft.svelte.js'
import type { FeudumGameSession } from './session.svelte.js'
import { StagedDraft } from './stagedDraft.svelte.js'
import {
    allSentBy,
    declineTarget,
    pressTarget,
    pickCard,
    playTwoCards,
    undo
} from '$lib/testing/sessionSteps.js'

let host: FeudumHost | undefined

/** R-1.4 */
function clearGoods(state: HydratedFeudumGameState) {
    for (const { id } of Spaces) {
        const { goods } = state.spaces[id]
        for (const good of Goods) {
            returnGoodToHaversack(state, good, goods[good])
            goods[good] = 0
        }
    }
}

async function table(
    cards: readonly ActionCardKind[],
    arrange?: (state: HydratedFeudumGameState, turn: TurnTable) => void,
    options: Parameters<typeof atPlayingCards>[1] = {}
): Promise<TurnTable & { session: FeudumGameSession }> {
    const turn = await atPlayingCards(cards, options)
    host = turn.host
    turn.host.edit((state) => {
        clearGoods(state)
        arrange?.(state, turn)
        state.recomputeRanks()
    })
    return { ...turn, session: await turn.host.openSeat(turn.seat) }
}

/** R-3.7.1 */
function stand(
    state: HydratedFeudumGameState,
    playerId: string,
    ...pawns: readonly (SpaceId | readonly [SpaceId, Character])[]
): void {
    state.getPlayerState(playerId).pawns.forEach((pawn, index) => {
        const entry = pawns.at(index)
        if (index >= pawns.length || !entry) {
            delete pawn.spaceId
            delete pawn.character
            return
        }
        pawn.spaceId = typeof entry === 'string' ? entry : entry[0]
        pawn.character = typeof entry === 'string' ? 'farmer' : entry[1]
    })
}

function standMonster(
    state: HydratedFeudumGameState,
    monster: MonsterId,
    playerId: string,
    spaceId: SpaceId
) {
    state.monsters[monster] = { playerId, spaceId }
}

/** R-1.4.4 */
function goodOnOutpost(state: HydratedFeudumGameState, spaceId: SpaceId, good: Good = 'iron') {
    showLocation(state, spaceId, 'outpost')
    state.supply.haversack[good] -= 1
    state.spaces[spaceId].goods[good] += 1
}

/** R-X.2 */
function moves(turn: TurnTable): number {
    return allSentBy(turn).filter(({ type }) => type === ActionType.Move).length
}

/** R-3.7.1 */
async function pressDone(session: FeudumGameSession) {
    await session.pressPlayedDone()
    flushSync()
}

async function pressPopup(session: FeudumGameSession, label: string) {
    const choice = session.boardPopup?.choices.find((each) => each.label === label)
    if (!choice) {
        throw new Error(
            `No popup choice ${label} in ${session.boardPopup?.choices.map((each) => each.label).join(' | ')}`
        )
    }
    await session.pressPopupChoice(choice)
    flushSync()
}

function reachOf(session: FeudumGameSession, spaceId: SpaceId): number | undefined {
    return session.boardOffer.targets.get(spaceTarget(spaceId))?.reach
}

function chip(session: FeudumGameSession, target: BoardTarget) {
    return chipOf(session.boardOffer, target)
}

/** R-4.2 */
function pictureTo(session: FeudumGameSession, spaceId: SpaceId) {
    return (session.boardOffer.reachRoutes ?? []).find(
        ({ to, picture }) => to === spaceId && picture
    )?.picture
}

function role(session: FeudumGameSession, target: BoardTarget) {
    return roleOf(session.boardOffer, target)
}

function stepCount(session: FeudumGameSession): number {
    return session.move.value('steps')?.length ?? 0
}

beforeEach(() => {
    vi.spyOn(console, 'log').mockImplementation(() => undefined)
})

afterEach(() => {
    host?.close()
    host = undefined
    vi.restoreAllMocks()
})

const Inland: SpaceId = 'space.desert.3'
const RoadEnd: SpaceId = 'space.desert.1'
const ShipOnly: SpaceId = 'space.badlands.3'
const Elsewhere: SpaceId = 'space.forest.1'
const BehemothOn: SpaceId = 'space.mountain.1'

describe('S25 R-3.7.1 steps and their trail', () => {
    async function twoPawnsAndAMonster() {
        const turn = await table(['move', 'tax'], (state, { seat }) => {
            stand(state, seat, Inland, Elsewhere)
            standMonster(state, 'behemoth', seat, BehemothOn)
            giveVessel(state, seat, 'ship')
        })
        pickCard(turn.session, 'move')
        return { ...turn, pawn: pawnTarget(turn.seat, 1), other: pawnTarget(turn.seat, 2) }
    }

    it('a press pushes (piece, to, way); the piece stays picked; Undo takes the steps back', async () => {
        const { session, seat, pawn, other, host: tableHost } = await twoPawnsAndAMonster()
        const piece = { kind: 'pawn', playerId: seat, n: 1 }

        expect(session.movePanel?.steps).toEqual({ allowance: 3, left: 3 })
        expect(session.movePanel?.stage).toBe('steps')
        expect(role(session, pawn)).toBe('lit')
        expect(role(session, other)).toBe('lit')
        expect(role(session, monsterTarget('behemoth'))).toBe('lit')
        expect(role(session, spaceTarget(RoadEnd))).toBe('dimmed')

        await pressTarget(session, pawn)
        expect(role(session, pawn)).toBe('picked')
        expect(role(session, spaceTarget(RoadEnd))).toBe('lit')
        expect(reachOf(session, RoadEnd)).toBe(1)
        // R-4.2
        expect(chip(session, spaceTarget(RoadEnd))).toBeUndefined()
        expect(session.boardOffer.trail).toEqual([])

        await pressTarget(session, spaceTarget(RoadEnd))
        expect(session.move.value('steps')).toEqual([{ piece, to: RoadEnd, medium: 'road' }])
        expect(session.movePanel?.steps).toEqual({ allowance: 3, left: 2 })
        expect(role(session, pawn)).toBe('picked')
        expect(session.boardOffer.trail).toEqual([
            { n: 1, piece, from: Inland, to: RoadEnd, medium: 'road' }
        ])
        expect(role(session, spaceTarget(ShipOnly))).toBe('lit')
        expect(pictureTo(session, ShipOnly)).toMatchObject({
            label: 'Place your ship',
            art: { kind: 'vessel', vessel: 'ship' }
        })

        await pressTarget(session, spaceTarget(ShipOnly))
        expect(session.move.value('steps')).toEqual([
            { piece, to: RoadEnd, medium: 'road' },
            { piece, to: ShipOnly, medium: 'ship', vessel: 'place' }
        ])
        expect(session.boardOffer.trail?.[1]).toEqual({
            n: 2,
            piece,
            from: RoadEnd,
            to: ShipOnly,
            medium: 'ship',
            rides: 'ship'
        })
        expect(session.movePanel?.steps).toEqual({ allowance: 3, left: 1 })

        await undo(session)
        expect(session.move.value('steps')).toEqual([{ piece, to: RoadEnd, medium: 'road' }])
        expect(session.movePanel?.steps).toEqual({ allowance: 3, left: 2 })
        expect(role(session, pawn)).toBe('picked')

        await undo(session)
        expect(stepCount(session)).toBe(0)
        expect(session.movePanel?.steps).toEqual({ allowance: 3, left: 3 })
        expect(session.turn.card).toBe('move')
        expect(tableHost.sent.size).toBe(0)
    })

    it('another lit piece is picked instead; its Undo goes back to the one that stepped', async () => {
        const { session, seat, pawn, other } = await twoPawnsAndAMonster()
        await pressTarget(session, pawn)
        await pressTarget(session, spaceTarget(RoadEnd))
        await pressTarget(session, other)
        expect(role(session, other)).toBe('picked')
        expect(role(session, pawn)).toBe('lit')
        expect(role(session, spaceTarget(ShipOnly))).toBe('dimmed')

        await undo(session)
        expect(role(session, pawn)).toBe('picked')
        expect(stepCount(session)).toBe(1)

        await pressTarget(session, other)
        await pressTarget(session, spaceTarget('space.sea.1'))
        expect(session.move.value('steps')?.[1]).toMatchObject({
            piece: { kind: 'pawn', playerId: seat, n: 2 }
        })
        expect(role(session, other)).toBe('picked')
        expect(session.boardOffer.trail?.[1].from).toBe(Elsewhere)
    })

    it('a pick pressed again unpicks it, whichever way it was picked', async () => {
        const { session, pawn, other } = await twoPawnsAndAMonster()
        await pressTarget(session, pawn)
        await pressTarget(session, pawn)
        expect(role(session, pawn)).toBe('lit')
        expect(session.move.value('piece')).toBeUndefined()

        await pressTarget(session, pawn)
        await pressTarget(session, spaceTarget(RoadEnd))
        await pressTarget(session, pawn)
        expect(role(session, pawn)).toBe('lit')
        expect(role(session, spaceTarget(ShipOnly))).toBe('dimmed')
        await undo(session)
        expect(role(session, pawn)).toBe('picked')
        expect(stepCount(session)).toBe(1)

        await pressTarget(session, other)
        await pressTarget(session, other)
        expect(role(session, pawn)).toBe('picked')
    })

    it('R-3.7.1, R-4.2.4 a monster steps by its own media, and may go out and come back', async () => {
        const { session } = await twoPawnsAndAMonster()
        const behemoth = monsterTarget('behemoth')
        const piece = { kind: 'monster', monsterId: 'behemoth' }
        await pressTarget(session, behemoth)
        expect(role(session, behemoth)).toBe('picked')
        // R-4.2.4
        await pressTarget(session, spaceTarget('space.mountain.2'))
        expect(session.movePanel?.popup?.choices.map(({ label }) => label)).toEqual([
            'Road',
            'Flying machine'
        ])
        await pressPopup(session, 'Flying machine')
        expect(session.move.value('steps')).toEqual([
            { piece, to: 'space.mountain.2', medium: 'flying-machine' }
        ])
        await pressTarget(session, spaceTarget(BehemothOn))
        await pressPopup(session, 'Road')
        expect(session.move.value('steps')?.[1]).toEqual({
            piece,
            to: BehemothOn,
            medium: 'road'
        })
        expect(session.boardOffer.trail?.[1].from).toBe('space.mountain.2')
    })
})

describe('S26 R-4.2.3 ways to one space', () => {
    it('several ways open a popup of pictures beside the space; a press outside does nothing', async () => {
        const {
            session,
            seat,
            host: tableHost
        } = await table(['move', 'tax'], (state, turn) => {
            stand(state, turn.seat, 'space.mountain.1', Elsewhere)
            giveVessel(state, turn.seat, 'flying-machine')
        })
        pickCard(session, 'move')
        const to = spaceTarget('space.mountain.2')
        await pressTarget(session, pawnTarget(seat, 1))
        expect(session.move.value('piece')).toBeDefined()
        expect(session.movePanel?.popup).toBeUndefined()

        await pressTarget(session, to)
        expect(stepCount(session)).toBe(0)
        expect(session.movePanel?.popup?.anchor).toBe(to)
        expect(session.movePanel?.popup?.pictures).toBe(true)
        expect(session.movePanel?.popup?.choices.map(({ label, art }) => ({ label, art }))).toEqual(
            [
                { label: 'Road', art: { kind: 'road' } },
                {
                    label: 'Place your flying machine',
                    art: {
                        kind: 'vessel',
                        vessel: 'flying-machine',
                        cost: [{ kind: 'vessel', vessel: 'flying-machine', count: 1 }]
                    }
                }
            ]
        )
        await pressTarget(session, spaceTarget('space.badlands.2'))
        await pressTarget(session, pawnTarget(seat, 1))
        expect(stepCount(session)).toBe(0)
        expect(session.movePanel?.popup?.anchor).toBe(to)
        expect(role(session, to)).toBe('lit')

        await undo(session)
        expect(session.movePanel?.popup).toBeUndefined()
        expect(session.move.value('piece')).toBeDefined()

        await pressTarget(session, to)
        await pressPopup(session, 'Road')
        expect(session.movePanel?.popup).toBeUndefined()
        expect(session.move.value('steps')).toEqual([
            {
                piece: { kind: 'pawn', playerId: seat, n: 1 },
                to: 'space.mountain.2',
                medium: 'road'
            }
        ])
        expect(tableHost.sent.size).toBe(0)
    })

    it('a ferry lights, its fare on its route, only while no vessel is for sale', async () => {
        const by = 'space.desert.4'
        const ferryEnd = spaceTarget('space.desert.5')
        const open = await table(['move', 'tax'], (state, { seat }) => {
            stand(state, seat, by, Elsewhere)
            sellOut(state)
        })
        pickCard(open.session, 'move')
        await pressTarget(open.session, pawnTarget(open.seat, 1))
        expect(role(open.session, ferryEnd)).toBe('lit')
        expect(chip(open.session, ferryEnd)).toBeUndefined()
        expect(pictureTo(open.session, 'space.desert.5')).toMatchObject({
            label: 'Ferry · 2s',
            art: { kind: 'fare', count: 2 }
        })
        await pressTarget(open.session, ferryEnd)
        expect(open.session.move.value('steps')).toEqual([
            {
                piece: { kind: 'pawn', playerId: open.seat, n: 1 },
                to: 'space.desert.5',
                medium: 'ferry',
                ferry: true
            }
        ])
        host?.close()

        const closed = await table(['move', 'tax'], (state, { seat }) => {
            stand(state, seat, by, Elsewhere)
        })
        expect(closed.host.state.guilds.alchemist.vesselsForSale.length).toBeGreaterThan(0)
        pickCard(closed.session, 'move')
        await pressTarget(closed.session, pawnTarget(closed.seat, 1))
        expect(role(closed.session, spaceTarget('space.desert.3'))).toBe('lit')
        expect(role(closed.session, ferryEnd)).toBe('dimmed')
    })
})

describe('S27 R-4.2.2 vessels', () => {
    const Port: SpaceId = 'space.desert.1'

    async function atPort(arrange?: (state: HydratedFeudumGameState, seat: string) => void) {
        const turn = await table(['move', 'tax'], (state, { seat }) => {
            stand(state, seat, Port, Elsewhere)
            arrange?.(state, seat)
        })
        pickCard(turn.session, 'move')
        await pressTarget(turn.session, pawnTarget(turn.seat, 1))
        return turn
    }

    it('a ship in supply lights its route with the ship; none, and its neighbour stays dark', async () => {
        const none = await atPort()
        expect(role(none.session, spaceTarget(ShipOnly))).toBe('dimmed')
        host?.close()

        const { session } = await atPort((state, seat) => {
            giveVessel(state, seat, 'ship')
        })
        expect(pictureTo(session, ShipOnly)?.label).toBe('Place your ship')
        expect(role(session, spaceTarget(ShipOnly))).toBe('lit')
    })

    it('an abandoned submersible adds its route, with the submersible to board', async () => {
        const { session } = await atPort((state, seat) => {
            giveVessel(state, seat, 'ship')
            abandonVessel(state, Port, 'submersible')
        })
        expect(pictureTo(session, 'space.sea.3')).toMatchObject({
            label: 'Board the submersible',
            art: { kind: 'vessel', vessel: 'submersible' }
        })
        await pressTarget(session, spaceTarget('space.desert.2'))
        expect(session.movePanel?.popup?.choices.map(({ label }) => label)).toEqual([
            'Place your ship',
            'Board the submersible'
        ])
    })

    it('each choice is a step, and Done sends it, placing or boarding', async () => {
        const placing = await atPort((state, seat) => {
            giveVessel(state, seat, 'ship')
            abandonVessel(state, Port, 'submersible')
        })
        await pressTarget(placing.session, spaceTarget('space.desert.2'))
        await pressPopup(placing.session, 'Place your ship')
        expect(moves(placing)).toBe(0)
        await pressDone(placing.session)
        await settled(placing.session)
        expect(moves(placing)).toBe(1)
        const placed = placing.session.gameState.getPlayerState(placing.seat)
        expect(placed.pawns[0]).toMatchObject({ spaceId: 'space.desert.2', vessel: 'ship' })
        expect(placed.vessels.ship).toBe(0)
        host?.close()

        const boarding = await atPort((state, seat) => {
            giveVessel(state, seat, 'ship')
            abandonVessel(state, Port, 'submersible')
        })
        await pressTarget(boarding.session, spaceTarget('space.desert.2'))
        await pressPopup(boarding.session, 'Board the submersible')
        expect(moves(boarding)).toBe(0)
        await pressDone(boarding.session)
        await settled(boarding.session)
        expect(moves(boarding)).toBe(1)
        const boarded = boarding.session.gameState.getPlayerState(boarding.seat)
        expect(boarded.pawns[0]).toMatchObject({
            spaceId: 'space.desert.2',
            vessel: 'submersible'
        })
        expect(boarded.vessels.ship).toBe(1)
        expect(boarding.session.gameState.spaces[Port].vessels.submersible).toBe(0)
    })

    it('R-4.2-H2 a ship another pawn left this turn is not offered to board', async () => {
        const { session, seat } = await atPort((state, id) => {
            stand(state, id, Port, Port)
            const [pawn] = state.getPlayerState(id).pawns
            pawn.vessel = 'ship'
            state.supply.vessels.ship -= 1
        })
        await pressTarget(session, spaceTarget('space.desert.3'))
        await pressTarget(session, pawnTarget(seat, 2))
        expect(pictureTo(session, ShipOnly)).toBeUndefined()
        expect(role(session, spaceTarget(ShipOnly))).toBe('dimmed')
    })

    it('R-4.2.2 a staged step shows what it leaves and what it boards; back by road the pawn is off its ship', async () => {
        const { session } = await atPort((state, seat) => {
            stand(state, seat, Port, Elsewhere, Elsewhere)
            const [pawn] = state.getPlayerState(seat).pawns
            pawn.vessel = 'ship'
            state.supply.vessels.ship -= 1
            abandonVessel(state, Port, 'submersible')
        })
        const lying = () => vesselsOn(session.gameState, Port, session.boardOffer.vesselsMoved)
        expect(lying()).toMatchObject({ ship: 0, submersible: 1 })
        await pressTarget(session, spaceTarget('space.sea.3'))
        expect(lying()).toMatchObject({ ship: 1, submersible: 0 })
        expect(session.boardOffer.staged).toMatchObject([{ vessel: 'submersible' }])
        await undo(session)
        expect(lying()).toMatchObject({ ship: 0, submersible: 1 })

        await pressTarget(session, spaceTarget(Inland))
        await pressTarget(session, spaceTarget(Port))
        expect(stepCount(session)).toBe(2)
        expect(lying()).toMatchObject({ ship: 1, submersible: 1 })
        const [home, ...others] = session.boardOffer.staged ?? []
        expect(others).toEqual([])
        expect(home).toMatchObject({ from: Port, to: Port })
        expect(home.vessel).toBeUndefined()
        expect(piecesOn(session.gameState, Port, [home])[0]).not.toHaveProperty('vessel')
    })

    it('aboard, the same vessel carries on, shown by its picture; the road steps off, with none', async () => {
        const { session } = await atPort((state, seat) => {
            const [pawn] = state.getPlayerState(seat).pawns
            pawn.vessel = 'ship'
            state.supply.vessels.ship -= 1
        })
        expect(pictureTo(session, ShipOnly)).toMatchObject({
            label: 'Ship',
            art: { kind: 'vessel', vessel: 'ship' }
        })
        expect(role(session, spaceTarget('space.desert.3'))).toBe('lit')
        expect(pictureTo(session, 'space.desert.3')).toBeUndefined()
    })
})

describe('S28 R-4.2.4 pinned', () => {
    it('an opponent’s monster: the pawn is unlit, its chip the monster and a lock; the other pieces light', async () => {
        const { session, seat } = await table(['move', 'tax'], (state, turn) => {
            stand(state, turn.seat, Inland, Elsewhere, 'space.forest.3')
            standMonster(state, 'behemoth', turn.other, Inland)
        })
        pickCard(session, 'move')
        const pinned = pawnTarget(seat, 1)
        expect(session.movePanel?.stage).toBe('steps')
        expect(role(session, pawnTarget(seat, 2))).toBe('lit')
        expect(role(session, pawnTarget(seat, 3))).toBe('lit')
        expect(role(session, pinned)).toBe('dimmed')
        expect(chip(session, pinned)).toMatchObject({
            label: 'Held by the Behemoth',
            art: [{ kind: 'monster', monster: 'behemoth' }, { kind: 'lock' }]
        })

        await pressTarget(session, pinned)
        expect(session.move.value('piece')).toBeUndefined()
        expect(role(session, pinned)).toBe('dimmed')
    })

    it("only the engine's offers light; a press on the pinned pawn is refused and stages nothing", async () => {
        const turn = await table(['move', 'tax'], (state, context) => {
            stand(state, context.seat, Inland, Elsewhere, 'space.forest.3')
            standMonster(state, 'behemoth', context.other, Inland)
        })
        const { session, seat } = turn
        pickCard(session, 'move')
        const offered = moveOffers(session.gameState, seat, { steps: [] })
            .pieces.filter(({ ways }) => ways.length > 0)
            .map(({ piece }) => pieceTarget(piece))
        const lit = [...session.boardOffer.targets]
            .filter(([, { role }]) => role === 'lit')
            .map(([target]) => target)
        expect(lit.toSorted()).toEqual(offered.toSorted())

        const pinned = pawnTarget(seat, 1)
        const staged = { turn: session.turn.selection, move: session.move.selection }
        session.boardChrome.refuse?.(pinned)
        flushSync()
        expect(session.boardChrome.refused).toBe(pinned)
        expect({ turn: session.turn.selection, move: session.move.selection }).toEqual(staged)
        expect(turn.host.sent.size).toBe(0)
    })

    it('a monster of its own pins nothing', async () => {
        const { session, seat } = await table(['move', 'tax'], (state, turn) => {
            stand(state, turn.seat, Inland, Elsewhere)
            standMonster(state, 'behemoth', turn.seat, Inland)
        })
        pickCard(session, 'move')
        expect(role(session, pawnTarget(seat, 1))).toBe('lit')
        expect(chip(session, pawnTarget(seat, 1))).toBeUndefined()
    })

    it('a pawn stepping onto one is pinned there: it is no longer picked, the others light', async () => {
        const { session, seat } = await table(['move', 'tax'], (state, turn) => {
            stand(state, turn.seat, Inland, Elsewhere, 'space.forest.3')
            standMonster(state, 'behemoth', turn.other, RoadEnd)
        })
        pickCard(session, 'move')
        await pressTarget(session, pawnTarget(seat, 1))
        await pressTarget(session, spaceTarget(RoadEnd))
        expect(role(session, pawnTarget(seat, 1))).toBe('dimmed')
        expect(chip(session, pawnTarget(seat, 1))?.label).toBe('Held by the Behemoth')
        expect(role(session, pawnTarget(seat, 2))).toBe('lit')
        expect(role(session, spaceTarget(ShipOnly))).toBe('dimmed')
        expect(session.movePanel?.stage).toBe('steps')
    })

    it('one other piece left to move is picked for the seat, as any lone choice is; Undo takes its step back', async () => {
        const turn = await table(['move', 'tax'], (state, context) => {
            stand(state, context.seat, Inland, Elsewhere)
            standMonster(state, 'behemoth', context.other, Inland)
        })
        const { session, seat } = turn
        pickCard(session, 'move')
        expect(chip(session, pawnTarget(seat, 1))?.label).toBe('Held by the Behemoth')
        expect(session.move.entry('piece')?.source).toBe('auto')
        expect(role(session, pawnTarget(seat, 2))).toBe('picked')
        await pressTarget(session, spaceTarget('space.forest.2'))
        expect(stepCount(session)).toBe(1)
        expect(moves(turn)).toBe(0)
        expect(session.playedControls?.done).toBe('Done')
        await undo(session)
        expect(stepCount(session)).toBe(0)
        expect(session.move.entry('piece')?.source).toBe('auto')
        expect(session.turn.card).toBe('move')
    })
})

describe('S29 R-3.7.3, R-3.7.4 Godspeed and pilfer', () => {
    const Ruled: SpaceId = 'space.forest.3'
    const Pilfered: SpaceId = 'space.desert.3'

    it('the whole Move: Done, a Godspeed step, the pilfer whose press sends, and its Undo', async () => {
        const turn = await table(['move', 'tax'], (state, { seat, other }) => {
            stand(state, seat, [Pilfered, 'monk'], 'space.desert.4', Elsewhere)
            showLocation(state, Ruled, 'farm')
            placeMarker(state, seat, Ruled)
            state.supply.haversack.iron -= 1
            state.spaces[Ruled].goods.iron += 1
            goodOnOutpost(state, Pilfered)
            landscapeOn(state, Pilfered, 'archery-butt')
            serfOn(state, Pilfered, seat, other)
        })
        const { session, seat } = turn
        const monk = pawnTarget(seat, 1)
        const ironBefore = session.gameState.getPlayerState(seat).goods.iron
        pickCard(session, 'move')
        await pressTarget(session, monk)
        // R-3.7.3
        expect(chip(session, spaceTarget(RoadEnd))).toBeUndefined()
        await pressTarget(session, spaceTarget(RoadEnd))
        expect(session.movePanel?.popup).toBeUndefined()
        await pressTarget(session, pawnTarget(seat, 2))
        await pressTarget(session, spaceTarget(Ruled))
        expect(session.movePanel?.stage).toBe('steps')

        await pressDone(session)
        expect(moves(turn)).toBe(0)
        expect(session.movePanel?.stage).toBe('godspeed')
        expect(session.playedControls?.done).toBeUndefined()
        expect(role(session, monk)).toBe('lit')
        expect(declinesOf(session.boardOffer, monk)).toBe(true)
        expect(chip(session, monk)).toMatchObject({
            label: 'Godspeed',
            art: [{ kind: 'word', word: 'Godspeed' }]
        })
        expect(role(session, pawnTarget(seat, 2))).toBe('dimmed')
        expect(role(session, spaceTarget(Pilfered))).not.toBe('lit')
        await pressTarget(session, monk)
        expect(role(session, monk)).toBe('picked')
        expect(session.move.value('godspeedPawn')).toBe(1)
        expect(role(session, spaceTarget(Pilfered))).toBe('lit')
        expect(reachOf(session, Pilfered)).toBe(1)
        expect(chip(session, spaceTarget(Pilfered))).toBeUndefined()
        await pressTarget(session, spaceTarget(Pilfered))
        expect(moves(turn)).toBe(0)
        expect(session.move.value('godspeed')).toEqual({
            pawn: 1,
            to: Pilfered,
            medium: 'road'
        })
        expect(session.boardOffer.trail?.[2]).toEqual({
            n: 3,
            piece: { kind: 'pawn', playerId: seat, n: 1 },
            from: RoadEnd,
            to: Pilfered,
            medium: 'road',
            godspeed: true
        })
        // R-3.7.3
        expect(session.movePanel?.steps).toEqual({ allowance: 3, left: 1 })

        expect(session.movePanel?.stage).toBe('pilfer')
        const iron = pilferTarget(Pilfered, 'space', 'iron')
        expect(role(session, iron)).toBe('lit')
        expect(declinesOf(session.boardOffer, iron)).toBe(true)
        expect(chip(session, iron)).toMatchObject({
            kind: 'gain',
            label: 'Pilfer iron',
            art: [
                { kind: 'good', good: 'iron' },
                { kind: 'word', word: 'Pilfer' }
            ]
        })
        expect(chip(session, pilferTarget(Pilfered, 'landscape', 'targets'))).toMatchObject({
            label: 'Pilfer target',
            art: [{ kind: 'marker' }, { kind: 'word', word: 'Pilfer' }]
        })
        expect(session.boardOffer.targets.has(pilferTarget(Ruled, 'farm', 'iron'))).toBe(false)
        expect(session.playedControls?.send).toBeUndefined()

        await pressTarget(session, iron)
        await settled(session)
        expect(moves(turn)).toBe(1)
        expect(allSentBy(turn).at(-1)).toMatchObject({
            type: ActionType.Move,
            godspeed: { pawn: 1, to: Pilfered, medium: 'road' },
            pilfer: { piece: { kind: 'pawn', n: 1 }, from: 'space', resource: 'iron' }
        })
        const after = session.gameState.getPlayerState(seat)
        expect(after.goods.iron).toBe(ironBefore + 1)
        expect(after.pawns[0].spaceId).toBe(Pilfered)
        expect(session.move.selection).toEqual({})

        expect(session.undoableAction).toBeDefined()
        await undo(session)
        const reversed = session.gameState.getPlayerState(seat)
        expect(reversed.goods.iron).toBe(ironBefore)
        expect(reversed.pawns[1].spaceId).toBe('space.desert.4')
        expect(reversed.played).toEqual([])
        expect(reversed.hand).toContain('move')
        expect(session.gameState.spaces[Pilfered].goods.iron).toBe(1)
    })

    it("Godspeed's red cross turns it down and sends the steps alone; Undo takes the whole Move back", async () => {
        const turn = await table(['move', 'tax'], (state, context) => {
            stand(state, context.seat, [RoadEnd, 'monk'], 'space.desert.4', Elsewhere)
        })
        const { session, seat } = turn
        pickCard(session, 'move')
        await pressTarget(session, pawnTarget(seat, 2))
        await pressTarget(session, spaceTarget('space.forest.3'))
        await pressDone(session)
        expect(session.movePanel?.stage).toBe('godspeed')
        expect(moves(turn)).toBe(0)

        await declineTarget(session, pawnTarget(seat, 1))
        await settled(session)
        expect(moves(turn)).toBe(1)
        const sent = allSentBy(turn).at(-1)
        expect(sent).toMatchObject({ type: ActionType.Move, steps: [{ to: 'space.forest.3' }] })
        expect(sent).not.toHaveProperty('godspeed')
        expect(session.gameState.getPlayerState(seat).pawns[1].spaceId).toBe('space.forest.3')

        await undo(session)
        const reversed = session.gameState.getPlayerState(seat)
        expect(reversed.pawns[1].spaceId).toBe('space.desert.4')
        expect(reversed.played).toEqual([])
        expect(reversed.hand).toContain('move')
    })

    it('Godspeed moves a monk that has not stepped, by the ways of a step; Undo pops its space, then its monk', async () => {
        const turn = await table(['move', 'tax'], (state, context) => {
            stand(state, context.seat, Inland, ['space.mountain.1', 'monk'])
            giveVessel(state, context.seat, 'flying-machine')
        })
        const { session, seat } = turn
        const monk = pawnTarget(seat, 2)
        const MountainTwo = spaceTarget('space.mountain.2')
        pickCard(session, 'move')
        await pressTarget(session, pawnTarget(seat, 1))
        await pressTarget(session, spaceTarget(RoadEnd))
        await pressDone(session)
        expect(role(session, pawnTarget(seat, 1))).toBe('dimmed')
        expect(role(session, monk)).toBe('lit')
        expect(role(session, MountainTwo)).not.toBe('lit')
        await pressTarget(session, monk)
        expect(role(session, MountainTwo)).toBe('lit')
        await pressTarget(session, MountainTwo)
        expect(session.movePanel?.popup?.anchor).toBe(MountainTwo)
        expect(session.movePanel?.popup?.choices.map(({ label }) => label)).toEqual([
            'Road',
            'Place your flying machine'
        ])

        await undo(session)
        expect(session.movePanel?.popup).toBeUndefined()
        expect(role(session, MountainTwo)).toBe('lit')
        await undo(session)
        expect(session.movePanel?.stage).toBe('godspeed')
        expect(role(session, monk)).toBe('lit')
        expect(role(session, MountainTwo)).not.toBe('lit')
        expect(moves(turn)).toBe(0)

        await pressTarget(session, monk)
        await pressTarget(session, MountainTwo)
        await pressPopup(session, 'Place your flying machine')
        await settled(session)
        expect(moves(turn)).toBe(1)
        expect(allSentBy(turn).at(-1)).toMatchObject({
            steps: [{ to: RoadEnd }],
            godspeed: {
                pawn: 2,
                to: 'space.mountain.2',
                medium: 'flying-machine',
                vessel: 'place'
            }
        })
    })

    it('no monk, or none that can step: Done sends, with no Godspeed stage', async () => {
        const none = await table(['move', 'tax'], (state, { seat }) => {
            stand(state, seat, Inland, Elsewhere)
        })
        pickCard(none.session, 'move')
        await pressTarget(none.session, pawnTarget(none.seat, 1))
        await pressTarget(none.session, spaceTarget(RoadEnd))
        expect(moves(none)).toBe(0)
        await pressDone(none.session)
        await settled(none.session)
        expect(moves(none)).toBe(1)
        expect(allSentBy(none).at(-1)).not.toHaveProperty('godspeed')
        host?.close()

        const pinned = await table(['move', 'tax'], (state, { seat, other }) => {
            stand(state, seat, [Inland, 'monk'], Elsewhere)
            standMonster(state, 'behemoth', other, Inland)
        })
        pickCard(pinned.session, 'move')
        await pressTarget(pinned.session, spaceTarget('space.forest.2'))
        expect(moves(pinned)).toBe(0)
        await pressDone(pinned.session)
        await settled(pinned.session)
        expect(moves(pinned)).toBe(1)
        expect(allSentBy(pinned).at(-1)).not.toHaveProperty('godspeed')
    })

    it('a pinned monk stays unlit in the Godspeed stage, carrying its chip; the free monk has Godspeed', async () => {
        const { session, seat } = await table(['move', 'tax'], (state, turn) => {
            stand(state, turn.seat, [Inland, 'monk'], ['space.forest.2', 'monk'])
            standMonster(state, 'behemoth', turn.other, Inland)
        })
        pickCard(session, 'move')
        await pressTarget(session, spaceTarget('space.forest.1'))
        await pressDone(session)
        expect(session.movePanel?.stage).toBe('godspeed')
        expect(role(session, pawnTarget(seat, 1))).toBe('dimmed')
        expect(chip(session, pawnTarget(seat, 1))?.label).toBe('Held by the Behemoth')
        expect(role(session, pawnTarget(seat, 2))).toBe('lit')
        expect(chip(session, pawnTarget(seat, 2))?.label).toBe('Godspeed')
        await pressTarget(session, pawnTarget(seat, 2))
        expect(role(session, spaceTarget('space.forest.2'))).toBe('lit')
        expect(chip(session, spaceTarget('space.forest.2'))).toBeUndefined()
    })

    describe('pilfer', () => {
        async function onto(arrange: (state: HydratedFeudumGameState, turn: TurnTable) => void) {
            const turn = await table(['move', 'tax'], (state, context) => {
                stand(state, context.seat, Inland)
                arrange(state, context)
            })
            pickCard(turn.session, 'move')
            await pressTarget(turn.session, spaceTarget(RoadEnd))
            return turn
        }

        /** R-3.3, R-X.2 */
        async function ontoForTheSeat(
            arrange: (state: HydratedFeudumGameState, turn: TurnTable) => void
        ) {
            const turn = await table(
                ['tax', 'move'],
                (state, context) => {
                    ruleTown(state, context.seat)
                    stand(state, context.seat, Inland)
                    arrange(state, context)
                },
                { pouchGood: 'sulfur' }
            )
            await playTwoCards(turn.session, 'tax', 'move')
            expect(turn.session.turn.entry('card')).toEqual({ value: 'move', source: 'auto' })
            await pressTarget(turn.session, spaceTarget(RoadEnd))
            return turn
        }

        it('R-3.7.4 a landscape the seat’s own serf tends shows nothing: the last step sends', async () => {
            const turn = await onto((state, { seat, other }) => {
                landscapeOn(state, RoadEnd, 'archery-butt')
                serfOn(state, RoadEnd, other, seat)
            })
            await settled(turn.session)
            expect(moves(turn)).toBe(1)
            expect(allSentBy(turn).at(-1)).not.toHaveProperty('pilfer')
        })

        it('R-3.7.4 the last step opens a lone pilfer; its red cross sends the Move without one', async () => {
            const turn = await onto((state) => {
                goodOnOutpost(state, RoadEnd)
            })
            const { session } = turn
            expect(session.movePanel?.stage).toBe('pilfer')
            expect(moves(turn)).toBe(0)
            await declineTarget(session, pilferTarget(RoadEnd, 'space', 'iron'))
            await settled(session)
            expect(moves(turn)).toBe(1)
            expect(allSentBy(turn).at(-1)).not.toHaveProperty('pilfer')
        })

        it('R-3.7.4 a red cross turns down only its pilfer; Undo brings it back; the last cross sends', async () => {
            const turn = await onto((state) => {
                goodOnOutpost(state, RoadEnd)
                goodOnOutpost(state, RoadEnd, 'wood')
            })
            const { session, seat } = turn
            const iron = pilferTarget(RoadEnd, 'space', 'iron')
            const wood = pilferTarget(RoadEnd, 'space', 'wood')
            expect(declinesOf(session.boardOffer, iron)).toBe(true)
            expect(declinesOf(session.boardOffer, wood)).toBe(true)

            await declineTarget(session, iron)
            expect(role(session, iron)).not.toBe('lit')
            expect(role(session, wood)).toBe('lit')
            expect(session.movePanel?.stage).toBe('pilfer')
            expect(moves(turn)).toBe(0)

            await undo(session)
            expect(role(session, iron)).toBe('lit')
            expect(role(session, wood)).toBe('lit')
            expect(stepCount(session)).toBe(1)

            await declineTarget(session, iron)
            expect(moves(turn)).toBe(0)
            await declineTarget(session, wood)
            await settled(session)
            expect(moves(turn)).toBe(1)
            expect(allSentBy(turn).at(-1)).not.toHaveProperty('pilfer')

            await undo(session)
            const reversed = session.gameState.getPlayerState(seat)
            expect(reversed.pawns[0].spaceId).toBe(Inland)
            expect(reversed.hand).toContain('move')
        })

        it('R-3.7.4 a staged pilfer closes the crosses; unpicked, they open again', async () => {
            const { session } = await ontoForTheSeat((state) => {
                goodOnOutpost(state, RoadEnd)
                goodOnOutpost(state, RoadEnd, 'wood')
            })
            const iron = pilferTarget(RoadEnd, 'space', 'iron')
            const wood = pilferTarget(RoadEnd, 'space', 'wood')
            await pressTarget(session, iron)
            expect(declinesOf(session.boardOffer, iron)).toBe(false)
            expect(declinesOf(session.boardOffer, wood)).toBe(false)
            await pressTarget(session, iron)
            expect(declinesOf(session.boardOffer, iron)).toBe(true)
            expect(declinesOf(session.boardOffer, wood)).toBe(true)

            await declineTarget(session, wood)
            expect(role(session, wood)).not.toBe('lit')
            await undo(session)
            expect(role(session, wood)).toBe('lit')
            expect(role(session, iron)).toBe('lit')
        })

        it('R-3.7.4 a cross needs its own chip: a target the seat may not turn down has none', async () => {
            const { session } = await onto((state) => {
                goodOnOutpost(state, RoadEnd)
            })
            expect(declinesOf(session.boardOffer, spaceTarget(RoadEnd))).toBe(false)
            await declineTarget(session, spaceTarget(RoadEnd))
            expect(role(session, pilferTarget(RoadEnd, 'space', 'iron'))).toBe('lit')
        })

        it('R-3.7.4 on a card picked for the seat, a chip pressed again unpicks; another replaces it; the tick sends', async () => {
            const turn = await ontoForTheSeat((state) => {
                goodOnOutpost(state, RoadEnd)
                goodOnOutpost(state, RoadEnd, 'wood')
            })
            const { session } = turn
            const iron = pilferTarget(RoadEnd, 'space', 'iron')
            const wood = pilferTarget(RoadEnd, 'space', 'wood')
            await pressTarget(session, iron)
            await pressTarget(session, iron)
            expect(session.move.value('pilfer')).toBeUndefined()
            await pressTarget(session, iron)
            await pressTarget(session, wood)
            expect(role(session, wood)).toBe('picked')
            expect(role(session, iron)).toBe('lit')
            expect(moves(turn)).toBe(0)
            expect(session.playedControls?.send?.label).toBe('Move · 1 step · pilfer 1 wood')
            expect(session.playedControls?.send?.ready).toBeUndefined()
            await session.sendTurnCard()
            await settled(session)
            expect(moves(turn)).toBe(1)
            expect(allSentBy(turn).at(-1)).toMatchObject({ pilfer: { resource: 'wood' } })
        })

        it('R-3.7.4 two pieces that moved to one space show its goods once', async () => {
            const Meeting: SpaceId = 'space.forest.2'
            const { session, seat } = await table(['move', 'tax'], (state, turn) => {
                stand(state, turn.seat, 'space.forest.1', 'space.forest.3')
                goodOnOutpost(state, Meeting)
            })
            pickCard(session, 'move')
            await pressTarget(session, pawnTarget(seat, 1))
            await pressTarget(session, spaceTarget(Meeting))
            await pressTarget(session, pawnTarget(seat, 2))
            await pressTarget(session, spaceTarget(Meeting))
            expect(session.movePanel?.stage).toBe('pilfer')
            const iron = pilferTarget(Meeting, 'space', 'iron')
            expect(role(session, iron)).toBe('lit')
            expect(session.move.pick?.targets.filter(({ target }) => target === iron)).toHaveLength(
                1
            )
        })

        it('R-3.7.4 a shilling reads in the singular, on its chip and on the tick', async () => {
            const { session } = await ontoForTheSeat((state, { seat, other }) => {
                landscapeOn(state, RoadEnd, 'silver-mine')
                state.supply.shillings -= 1
                serfOn(state, RoadEnd, seat, other)
            })
            const shilling = pilferTarget(RoadEnd, 'landscape', 'shillings')
            expect(chip(session, shilling)).toMatchObject({
                label: 'Pilfer shilling',
                art: [{ kind: 'shilling' }, { kind: 'word', word: 'Pilfer' }]
            })
            await pressTarget(session, shilling)
            expect(session.playedControls?.send?.label).toBe('Move · 1 step · pilfer 1 shilling')
        })

        describe('R-4.10-H2 a pilfered sulfur goes where the seat names', () => {
            const sulfur = pilferTarget(RoadEnd, 'space', 'sulfur')

            it('the popup asks; Undo closes it; its answer sends with the barrel', async () => {
                const turn = await onto((state) => {
                    goodOnOutpost(state, RoadEnd, 'sulfur')
                })
                const { session, seat } = turn
                const barrel = session.gameState.getPlayerState(seat).barrel
                await pressTarget(session, sulfur)
                expect(session.movePanel?.popup).toMatchObject({
                    anchor: sulfur,
                    pictures: true,
                    byChip: true,
                    choices: [
                        { label: 'Keep it', art: { kind: 'good', good: 'sulfur' } },
                        { label: 'Into the barrel', art: { kind: 'barrel' } }
                    ]
                })
                expect(moves(turn)).toBe(0)
                await undo(session)
                expect(session.movePanel?.popup).toBeUndefined()
                expect(session.move.value('pilfer')).toBeUndefined()

                await pressTarget(session, sulfur)
                expect(moves(turn)).toBe(0)
                await pressPopup(session, 'Into the barrel')
                await settled(session)
                expect(moves(turn)).toBe(1)
                expect(allSentBy(turn).at(-1)).toMatchObject({ pilfer: { sulfurToBarrel: true } })
                expect(session.gameState.getPlayerState(seat).barrel).toBe(barrel + 1)
            })

            it('the other pilfers close as it asks, and Undo brings them back', async () => {
                const { session } = await onto((state) => {
                    goodOnOutpost(state, RoadEnd, 'iron')
                    goodOnOutpost(state, RoadEnd, 'sulfur')
                })
                const iron = pilferTarget(RoadEnd, 'space', 'iron')
                expect([role(session, iron), role(session, sulfur)]).toEqual(['lit', 'lit'])
                await pressTarget(session, sulfur)
                expect([role(session, iron), role(session, sulfur)]).toEqual(['dimmed', 'picked'])
                await undo(session)
                expect([role(session, iron), role(session, sulfur)]).toEqual(['lit', 'lit'])
            })

            it('"Keep it" sends, and the sulfur stays in the goods', async () => {
                const turn = await onto((state) => {
                    goodOnOutpost(state, RoadEnd, 'sulfur')
                })
                await pressTarget(turn.session, sulfur)
                await pressPopup(turn.session, 'Keep it')
                await settled(turn.session)
                expect(moves(turn)).toBe(1)
                expect(allSentBy(turn).at(-1)).toMatchObject({ pilfer: { resource: 'sulfur' } })
                expect(allSentBy(turn).at(-1)).not.toMatchObject({
                    pilfer: { sulfurToBarrel: true }
                })
            })

            it('a full barrel asks nothing and the press sends; another good, nothing', async () => {
                const full = await onto((state, { seat }) => {
                    goodOnOutpost(state, RoadEnd, 'sulfur')
                    state.supply.haversack.sulfur -= 3
                    state.getPlayerState(seat).barrel = 3
                })
                await pressTarget(full.session, sulfur)
                await settled(full.session)
                expect(full.session.boardPopup).toBeUndefined()
                expect(moves(full)).toBe(1)
                host?.close()

                const iron = await onto((state) => {
                    goodOnOutpost(state, RoadEnd)
                })
                await pressTarget(iron.session, pilferTarget(RoadEnd, 'space', 'iron'))
                await settled(iron.session)
                expect(iron.session.boardPopup).toBeUndefined()
                expect(moves(iron)).toBe(1)
            })
        })
    })
})

describe('S29 R-3.7.3 Godspeed as a move target', () => {
    const Farmer: SpaceId = 'space.desert.4'

    it("a monk's step mid-steps is one press: its road shows no chip, and no Godspeed chip shows", async () => {
        const { session, seat } = await table(['move', 'tax'], (state, turn) => {
            stand(state, turn.seat, [RoadEnd, 'monk'], Farmer, Elsewhere)
        })
        pickCard(session, 'move')
        await pressTarget(session, pawnTarget(seat, 1))
        expect(role(session, spaceTarget(Inland))).toBe('lit')
        expect(reachOf(session, Inland)).toBe(1)
        expect(chip(session, spaceTarget(Inland))).toBeUndefined()
        const chips = [...session.boardOffer.targets.values()].map(({ chip }) => chip?.label)
        expect(chips).not.toContain('Godspeed')
        await pressTarget(session, spaceTarget(Inland))
        expect(session.movePanel?.popup).toBeUndefined()
        expect(session.move.value('steps')).toEqual([
            { piece: { kind: 'pawn', playerId: seat, n: 1 }, to: Inland, medium: 'road' }
        ])
        expect(session.move.value('godspeed')).toBeUndefined()
        expect(session.movePanel?.stage).toBe('steps')
    })

    it("a lone monk's Godspeed after the steps: the monk's press, then its space's press sends", async () => {
        const turn = await table(['move', 'tax'], (state, context) => {
            stand(state, context.seat, [RoadEnd, 'monk'], Farmer, Elsewhere)
        })
        const { session, seat } = turn
        const monk = pawnTarget(seat, 1)
        pickCard(session, 'move')
        await pressTarget(session, pawnTarget(seat, 2))
        await pressTarget(session, spaceTarget('space.forest.3'))
        await pressDone(session)
        expect(session.movePanel?.stage).toBe('godspeed')
        expect(role(session, monk)).toBe('lit')
        expect(chip(session, monk)?.label).toBe('Godspeed')
        expect(role(session, spaceTarget(Inland))).not.toBe('lit')
        await pressTarget(session, monk)
        expect(role(session, spaceTarget(Inland))).toBe('lit')
        expect(chip(session, spaceTarget(Inland))).toBeUndefined()
        expect(moves(turn)).toBe(0)
        await pressTarget(session, spaceTarget(Inland))
        await settled(session)
        expect(moves(turn)).toBe(1)
        expect(allSentBy(turn).at(-1)).toMatchObject({
            godspeed: { pawn: 1, to: Inland, medium: 'road' }
        })
    })

    it("the Move card's hover lights its pieces, and no Godspeed among the steps", async () => {
        const { session, seat } = await table(['move', 'tax'], (state, turn) => {
            stand(state, turn.seat, [RoadEnd, 'monk'], Farmer, Elsewhere)
        })
        const lights = session.move.lightsOpening({
            state: session.gameState,
            playerId: seat,
            input: {}
        })
        expect(lights).toContain(pawnTarget(seat, 1))
        expect(lights).not.toContain(spaceTarget(Inland))
    })

    it('two monks by one space: the pressed monk names who goes, so its space asks nothing and sends', async () => {
        const turn = await table(['move', 'tax'], (state, { seat }) => {
            stand(state, seat, [RoadEnd, 'monk'], [Farmer, 'monk'], Elsewhere)
        })
        const { session, seat } = turn
        pickCard(session, 'move')
        await pressTarget(session, pawnTarget(seat, 3))
        await pressTarget(session, spaceTarget('space.forest.2'))
        await pressDone(session)
        await pressTarget(session, pawnTarget(seat, 1))
        expect(role(session, pawnTarget(seat, 1))).toBe('picked')
        await pressTarget(session, pawnTarget(seat, 2))
        expect(role(session, pawnTarget(seat, 2))).toBe('picked')
        expect(role(session, pawnTarget(seat, 1))).toBe('lit')
        await pressTarget(session, spaceTarget(Inland))
        await settled(session)
        expect(session.boardPopup).toBeUndefined()
        expect(moves(turn)).toBe(1)
        expect(allSentBy(turn).at(-1)).toMatchObject({
            godspeed: { pawn: 2, to: Inland, medium: 'road' }
        })
    })
})

describe('S30 R-3.7.1 the allowance spent', () => {
    it('the last step opens Godspeed with no Done press: the monk lights, its spaces wait for its press', async () => {
        const turn = await table(['move', 'tax'], (state, context) => {
            stand(state, context.seat, [Inland, 'monk'])
        })
        const { session, seat } = turn
        pickCard(session, 'move')
        expect(session.movePanel?.stage).toBe('steps')
        expect(session.playedControls?.done).toBeUndefined()
        await pressTarget(session, spaceTarget(RoadEnd))
        expect(moves(turn)).toBe(0)
        expect(session.move.value('stopped')).toBeUndefined()
        expect(session.movePanel?.stage).toBe('godspeed')
        expect(session.playedControls?.done).toBeUndefined()
        expect(role(session, pawnTarget(seat, 1))).toBe('lit')
        expect(chip(session, pawnTarget(seat, 1))?.label).toBe('Godspeed')
        expect(role(session, spaceTarget(Inland))).not.toBe('lit')
        expect(role(session, spaceTarget(ShipOnly))).toBe('dimmed')
    })

    it('the last step opens the pilfer when there is no monk: its chip and cross, and no send', async () => {
        const turn = await table(['move', 'tax'], (state, context) => {
            stand(state, context.seat, Inland)
            goodOnOutpost(state, RoadEnd)
        })
        const { session } = turn
        pickCard(session, 'move')
        await pressTarget(session, spaceTarget(RoadEnd))
        expect(session.movePanel?.stage).toBe('pilfer')
        const iron = pilferTarget(RoadEnd, 'space', 'iron')
        expect(role(session, iron)).toBe('lit')
        expect(declinesOf(session.boardOffer, iron)).toBe(true)
        expect(moves(turn)).toBe(0)
    })

    it('R-3.3 on the second of two cards, the tick waits ready with the Move named: a send is a press', async () => {
        const turn = await table(
            ['tax', 'move'],
            (state, { seat }) => {
                ruleTown(state, seat)
                stand(state, seat, Inland)
            },
            { pouchGood: 'sulfur' }
        )
        const { session } = turn
        await playTwoCards(session, 'tax', 'move')
        expect(session.turn.entry('card')).toEqual({ value: 'move', source: 'auto' })
        await pressTarget(session, spaceTarget(RoadEnd))
        await settled(session)
        expect(session.movePanel?.stage).toBe('send')
        expect(session.playedControls?.send).toEqual({
            label: 'Move · 1 step',
            enabled: true,
            ready: true
        })
        expect(moves(turn)).toBe(0)
        expect(session.move.sendsNow).toBeUndefined()
        await session.sendTurnCard()
        await settled(session)
        expect(moves(turn)).toBe(1)
    })

    it('R-3.7.1 Done stands only once a step is staged: before it, Forfeit, and Done does nothing', async () => {
        const turn = await table(['move', 'tax'], (state, { seat }) => {
            stand(state, seat, Inland, Elsewhere)
        })
        const { session, seat } = turn
        pickCard(session, 'move')
        expect(session.playedControls).toEqual({
            forfeit: 'Forfeit',
            steps: { allowance: 2, left: 2 }
        })
        expect(session.movePanel?.done).toBe(false)
        await pressDone(session)
        await settled(session)
        expect(session.move.value('stopped')).toBeUndefined()
        expect(moves(turn)).toBe(0)

        await pressTarget(session, pawnTarget(seat, 1))
        await pressTarget(session, spaceTarget(RoadEnd))
        expect(session.playedControls).toEqual({
            done: 'Done',
            steps: { allowance: 2, left: 1 }
        })
    })

    it('Contract, Site card: a press on a space stages nothing, whether a step is staged or not', async () => {
        const turn = await table(['move', 'tax'], (state, { seat }) => {
            stand(state, seat, Inland, Elsewhere)
        })
        const { session, seat } = turn
        pickCard(session, 'move')
        await pressTarget(session, pawnTarget(seat, 1))
        await pressTarget(session, spaceTarget(RoadEnd))
        const staged = session.playedControls
        expect(staged).toMatchObject({ done: 'Done' })
        session.boardChrome.openSite?.(RoadEnd)
        expect(session.layers.enlarged).toMatchObject({ kind: 'space', spaceId: RoadEnd })
        session.layers.closeEnlarged()
        expect(session.playedControls).toEqual(staged)
    })
})

describe('S62 Undo through stages, then an Action', () => {
    it("a pilfer's cross, step 2, step 1, the card, the Action before; then it stops and hides", async () => {
        const turn = await table(
            ['tax', 'move', 'guild'],
            (state, { seat }) => {
                ruleTown(state, seat)
                stand(state, seat, Inland, Elsewhere)
                goodOnOutpost(state, RoadEnd)
                goodOnOutpost(state, RoadEnd, 'wood')
            },
            { pouchGood: 'sulfur' }
        )
        const { session, seat } = turn
        session.pressTwoCards()
        pickCard(session, 'tax')
        await session.sendTurnCard()
        await settled(session)
        expect(session.gameState.getPlayerState(seat).played).toHaveLength(1)
        expect(session.undoableAction).toBeDefined()

        pickCard(session, 'move')
        await pressTarget(session, pawnTarget(seat, 1))
        await pressTarget(session, spaceTarget(RoadEnd))
        await pressTarget(session, pawnTarget(seat, 2))
        await pressTarget(session, spaceTarget('space.forest.2'))
        const iron = pilferTarget(RoadEnd, 'space', 'iron')
        await declineTarget(session, iron)
        expect(session.move.value('pilferOut')).toEqual([iron])
        expect(stepCount(session)).toBe(2)
        expect(moves(turn)).toBe(0)
        const actions = turn.host.actions.length

        await undo(session)
        expect(session.move.value('pilferOut')).toBeUndefined()
        expect(stepCount(session)).toBe(2)

        await undo(session)
        expect(stepCount(session)).toBe(1)

        await undo(session)
        expect(stepCount(session)).toBe(0)
        expect(session.turn.card).toBe('move')

        await undo(session)
        expect(session.turn.card).toBeUndefined()
        expect(session.gameState.getPlayerState(seat).played).toHaveLength(1)
        expect(turn.host.actions.length).toBe(actions)
        expect(session.hasLocalSelection).toBe(false)
        expect(session.undoableAction).toBeDefined()

        await undo(session)
        expect(session.gameState.getPlayerState(seat).played).toEqual([])
        expect(session.hasLocalSelection).toBe(false)
        expect(session.undoableAction).toBeUndefined()
    })
})

describe('MoveDraft minimum tests', () => {
    async function monkAndPawn() {
        const turn = await table(['move', 'tax'], (state, { seat }) => {
            stand(state, seat, Inland, [Elsewhere, 'monk'], 'space.forest.2')
            goodOnOutpost(state, RoadEnd)
        })
        pickCard(turn.session, 'move')
        return turn
    }

    it('setting a stage clears every later one', async () => {
        const { session, seat } = await monkAndPawn()
        await pressTarget(session, pawnTarget(seat, 1))
        await pressTarget(session, spaceTarget(RoadEnd))
        await pressDone(session)
        await pressTarget(session, pawnTarget(seat, 2))
        await pressTarget(session, spaceTarget('space.forest.2'))
        expect(session.move.value('godspeed')).toBeDefined()

        session.move.set('godspeedTo', 'space.forest.2')
        expect(session.move.value('godspeed')).toBeUndefined()
        expect(session.move.value('godspeedPawn')).toBe(2)
        expect(session.move.value('stopped')).toBe(true)
        session.move.set('piece', { kind: 'pawn', playerId: seat, n: 2 })
        expect(session.move.value('stopped')).toBeUndefined()
        expect(session.move.value('godspeedPawn')).toBeUndefined()
        expect(session.move.value('godspeedTo')).toBeUndefined()
        expect(stepCount(session)).toBe(1)
    })

    it('Undo with a manual stage pops the highest and takes no Action back', async () => {
        const turn = await monkAndPawn()
        const { session, seat } = turn
        await pressTarget(session, pawnTarget(seat, 1))
        await pressTarget(session, spaceTarget(RoadEnd))
        await pressDone(session)
        await declineTarget(session, pawnTarget(seat, 2))
        expect(session.move.value('godspeed')).toBe('none')
        expect(session.movePanel?.stage).toBe('pilfer')
        expect(moves(turn)).toBe(0)
        const actions = turn.host.actions.length

        const popped = [
            () => session.move.value('godspeed'),
            () => session.move.value('stopped'),
            () => session.move.value('steps')
        ]
        for (const read of popped) {
            expect(read()).toBeDefined()
            expect(session.hasLocalSelection).toBe(true)
            await session.undo()
            expect(read()).toBeUndefined()
        }
        expect(session.turn.card).toBe('move')
        await session.undo()
        expect(session.turn.card).toBeUndefined()
        expect(session.hasLocalSelection).toBe(false)
        expect(turn.host.actions.length).toBe(actions)
    })

    it('Undo with only auto stages falls through to the Action undo', async () => {
        const turn = await table(
            ['tax', 'move'],
            (state, { seat }) => {
                ruleTown(state, seat)
                stand(state, seat, Inland)
            },
            { pouchGood: 'sulfur' }
        )
        const { session, seat } = turn
        session.pressTwoCards()
        pickCard(session, 'tax')
        await session.sendTurnCard()
        await settled(session)
        expect(session.turn.entry('card')).toEqual({ value: 'move', source: 'auto' })
        expect(session.move.entry('piece')).toEqual({
            value: { kind: 'pawn', playerId: seat, n: 1 },
            source: 'auto'
        })
        expect(role(session, pawnTarget(seat, 1))).toBe('picked')
        expect(role(session, spaceTarget(RoadEnd))).toBe('lit')
        expect(session.hasLocalSelection).toBe(false)
        expect(session.move.localSelection.undo()).toBe(false)

        await undo(session)
        expect(session.gameState.getPlayerState(seat).played).toEqual([])
    })

    it('a stage the order lacks throws', () => {
        const draft = new StagedDraft<MoveDraftValues>(
            MoveStageOrder.filter((stage) => stage !== 'pilfer')
        )
        expect(() => {
            draft.set('pilfer', 'none')
        }).toThrow(/does not exist in stage order/)
    })

    it('reselecting: the card pressed again, or another, ends the Move and its steps', async () => {
        const { session, seat } = await monkAndPawn()
        await pressTarget(session, pawnTarget(seat, 1))
        await pressTarget(session, spaceTarget(RoadEnd))
        expect(stepCount(session)).toBe(1)

        pickCard(session, 'tax')
        expect(session.movePanel).toBeUndefined()
        expect(session.boardOffer.trail).toBeUndefined()
        expect(session.hasLocalSelection).toBe(true)
        pickCard(session, 'move')
        expect(stepCount(session)).toBe(0)
        expect(session.movePanel?.steps).toEqual({ allowance: 3, left: 3 })

        await pressTarget(session, pawnTarget(seat, 1))
        await pressTarget(session, spaceTarget(RoadEnd))
        pickCard(session, 'move')
        expect(session.turn.card).toBeUndefined()
        expect(session.move.selection).toEqual({})
        pickCard(session, 'move')
        expect(stepCount(session)).toBe(0)
    })

    it('R-3.3 two cards declared on the pouch before the card: Done sends the Move declaring them', async () => {
        const turn = await table(
            ['move', 'tax', 'guild'],
            (state, { seat }) => {
                stand(state, seat, Inland, Elsewhere)
            },
            { pouchGood: 'sulfur' }
        )
        const { session, seat } = turn
        session.pressTwoCards()
        pickCard(session, 'move')
        await pressTarget(session, pawnTarget(seat, 1))
        await pressTarget(session, spaceTarget(RoadEnd))
        expect(stepCount(session)).toBe(1)
        expect(moves(turn)).toBe(0)
        await pressDone(session)
        await settled(session)
        expect(moves(turn)).toBe(1)
        expect(allSentBy(turn).at(-1)).toMatchObject({ type: ActionType.Move, secondCard: true })
    })

    describe('the stacked steps', () => {
        it('Undo pops the latest press and keeps the earlier ones', async () => {
            const { session, seat } = await monkAndPawn()
            await pressTarget(session, pawnTarget(seat, 1))
            await pressTarget(session, spaceTarget(RoadEnd))
            await pressTarget(session, spaceTarget(Inland))
            await undo(session)
            expect(session.move.value('steps')).toHaveLength(1)
            expect(session.move.value('steps')?.[0].to).toBe(RoadEnd)
        })

        it('a push clears every later stage, and Undo pops an open later stage first', async () => {
            const { session, seat } = await monkAndPawn()
            await pressTarget(session, pawnTarget(seat, 1))
            await pressTarget(session, spaceTarget(RoadEnd))
            session.move.set('stopped', true)
            const steps = session.move.value('steps')
            assertExists(steps, 'The step is staged')
            const [first] = steps
            session.move.push('steps', [first, { ...first, to: Inland }])
            expect(session.move.value('steps')).toHaveLength(2)
            expect(session.move.value('stopped')).toBeUndefined()
            expect(session.move.value('piece')).toBeUndefined()

            await undo(session)
            expect(session.move.value('steps')).toHaveLength(1)
            session.move.set('stopped', true)
            await undo(session)
            expect(session.move.value('stopped')).toBeUndefined()
            expect(session.move.value('steps')).toHaveLength(1)
        })

        it('the keep rule: it ends with the displayed state, on every transition kind', async () => {
            // The tiles keep the at-will row open, so the lone card is a press.
            const turn = await table(['move'], (state, { seat }) => {
                ruleTown(state, seat)
                giveTile(state, seat)
                giveTile(state, seat)
                giveTile(state, seat)
                stand(state, seat, Inland, Elsewhere)
            })
            const { session, seat, host: tableHost } = turn
            const spend = () => ({
                type: ActionType.SpendRegionTile,
                tileId: session.gameState.getPlayerState(seat).regionTiles[0],
                good: 'food'
            })
            const stage = async () => {
                expect(session.turn.card).toBeUndefined()
                session.pressTurnCard('move')
                flushSync()
                expect(session.turn.entry('card')).toEqual({ value: 'move', source: 'manual' })
                await pressTarget(session, pawnTarget(seat, 1))
                await pressTarget(session, spaceTarget(RoadEnd))
                expect(stepCount(session)).toBe(1)
            }

            await stage()
            tableHost.sendUnheard(seat, spend())
            await tableHost.reconcile(seat)
            await settled(session)
            expect(session.move.selection).toEqual({})

            await stage()
            await tableHost.send(seat, spend())
            await settled(session)
            expect(session.move.selection).toEqual({})

            await stage()
            await session.forfeitTurnCard()
            await settled(session)
            expect(session.move.selection).toEqual({})
        })

        it("policy 33 another seat's off-turn discard, heard or caught up on, leaves the steps standing", async () => {
            const turn = await table(['move'], (state, { seat, other }) => {
                ruleTown(state, seat)
                giveTile(state, seat)
                stand(state, seat, Inland, Elsewhere)
                holdWrit(state, other, 'writ.mandate.5')
                holdWrit(state, other, 'writ.mandate.6')
            })
            const { session, seat, other, host: tableHost } = turn
            session.pressTurnCard('move')
            flushSync()
            await pressTarget(session, pawnTarget(seat, 1))
            await pressTarget(session, spaceTarget(RoadEnd))
            expect(stepCount(session)).toBe(1)
            const discard = (writId: WritId) => ({
                type: ActionType.DiscardWrit,
                writId,
                ...DiscardAnyTime
            })

            const discards = () =>
                session.actions.filter(
                    ({ type, playerId }) => type === ActionType.DiscardWrit && playerId === other
                ).length

            await tableHost.send(other, discard('writ.mandate.5'))
            await settled(session)
            expect(discards()).toBe(1)
            expect(stepCount(session)).toBe(1)

            tableHost.sendUnheard(other, discard('writ.mandate.6'))
            await tableHost.reconcile(seat)
            await settled(session)
            expect(discards()).toBe(2)
            expect(stepCount(session)).toBe(1)
            expect(session.movePanel?.stage).toBeDefined()
        })

        it('policy 33 a catch-up that brings no Action leaves the steps standing: the decision stands', async () => {
            const turn = await table(['move'], (state, { seat }) => {
                ruleTown(state, seat)
                giveTile(state, seat)
                stand(state, seat, Inland, Elsewhere)
            })
            const { session, seat, host: tableHost } = turn
            session.pressTurnCard('move')
            flushSync()
            await pressTarget(session, pawnTarget(seat, 1))
            await pressTarget(session, spaceTarget(RoadEnd))
            expect(stepCount(session)).toBe(1)

            await tableHost.reconcile(seat)
            await settled(session)
            expect(stepCount(session)).toBe(1)
            expect(session.movePanel?.stage).toBeDefined()
        })

        it('a lone card comes back with no steps: the draft ends with the state too', async () => {
            const { session, seat } = await table(['move'], (state, turn) => {
                stand(state, turn.seat, Inland, Elsewhere)
            })
            expect(session.turn.entry('card')?.source).toBe('auto')
            await pressTarget(session, pawnTarget(seat, 1))
            await pressTarget(session, spaceTarget(RoadEnd))
            expect(stepCount(session)).toBe(1)
            await session.history.goToPreviousAction()
            await settled(session)
            expect(session.isViewingHistory).toBe(true)
            session.history.goToEnd()
            await settled(session)
            expect(session.isViewingHistory).toBe(false)
            expect(session.turn.card).toBe('move')
            expect(stepCount(session)).toBe(0)
        })
    })
})

describe('MoveDraft: Repeat (R-3.15, R-3.7.5)', () => {
    it('Repeat replays Move: the steps are the same; its replay pressed among the round, the step sends it', async () => {
        const turn = await table(['repeat', 'tax'], (state, { seat }) => {
            const player = state.getPlayerState(seat)
            player.played.push({ kind: 'move', use: 'regular' })
            player.successfulMoves = 1
            stand(state, seat, Inland)
        })
        const { session } = turn
        pickCard(session, 'repeat')
        // R-3.15
        expect(session.turn.entry('replay')).toBeUndefined()
        await session.replayFromHand('move')
        expect(session.turn.entry('replay')).toEqual({ value: 'move', source: 'manual' })
        expect(session.turn.mode).toBe(ActionType.Move)
        expect(session.movePanel?.steps).toEqual({ allowance: 1, left: 1 })
        await pressTarget(session, spaceTarget(RoadEnd))
        await settled(session)
        expect(moves(turn)).toBe(1)
        expect(allSentBy(turn).at(-1)).toMatchObject({ type: ActionType.Move, asRepeat: 'repeat' })
    })
})

describe('MoveDraft: who has it (R-X.1; contract: Coexistence and precedence)', () => {
    async function staged() {
        const turn = await table(['move', 'tax'], (state, { seat }) => {
            stand(state, seat, Inland, Elsewhere)
        })
        pickCard(turn.session, 'move')
        await pressTarget(turn.session, pawnTarget(turn.seat, 1))
        await pressTarget(turn.session, spaceTarget(RoadEnd))
        return turn
    }

    it('another seat has no panel, no pick and no trail of a private choice', async () => {
        const turn = await staged()
        const watching = await turn.host.openSeat(turn.other)
        expect(watching.movePanel).toBeUndefined()
        expect(watching.boardOffer.targets.size).toBe(0)
        expect(watching.boardOffer.trail).toBeUndefined()
        await watching.pressTurnTarget(pawnTarget(turn.seat, 1))
        expect(watching.move.selection).toEqual({})
    })

    it('History View shows no choices, a press does nothing, and the steps do not come back', async () => {
        const turn = await staged()
        const { session, seat } = turn
        await session.history.goToPreviousAction()
        await settled(session)
        expect(session.isViewingHistory).toBe(true)
        expect(session.movePanel).toBeUndefined()
        expect(session.move.selection).toEqual({})
        expect(session.boardOffer.dimsRest).toBe(false)
        await session.pressTurnTarget(pawnTarget(seat, 2))
        await session.sendTurnCard()
        expect(turn.host.sent.size).toBe(0)

        session.history.goToEnd()
        await settled(session)
        expect(stepCount(session)).toBe(0)
    })

    it('a dimmed map element does nothing; a target the stage does not name, nothing', async () => {
        const { session } = await staged()
        await session.pressTurnTarget(stackTarget('desert'))
        await session.pressTurnTarget(spaceTarget('space.island.1'))
        expect(stepCount(session)).toBe(1)
    })

    it('with a step left, the step press sends nothing, no tick shows, and a send does nothing', async () => {
        const turn = await staged()
        expect(turn.host.sent.size).toBe(0)
        expect(turn.session.playedControls?.send).toBeUndefined()
        await turn.session.sendTurnCard()
        expect(turn.host.sent.size).toBe(0)
    })
})

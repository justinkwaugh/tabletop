import { ActionSource, assertExists, type GameAction, type Visibility } from '@tabletop/common'
import {
    ActionType,
    DiscardAnyTime,
    type HydratedFeudumGameState,
    nourishGroup,
    placeMarker,
    requireDrawnWrits
} from '@tabletop/feudum'
import {
    alternativeOf,
    asPlayer,
    deedOf,
    giveTile,
    giveVessel,
    holdWrit,
    positionOf,
    setPawns,
    setShillings,
    ShillingMandate,
    Spectator,
    StandingSpace
} from '@tabletop/feudum/testing'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { atNourishingTogether, holdFood } from '$lib/testing/followUpTable.js'
import { settled, type FeudumHost } from '$lib/testing/sessionHarness.js'
import { hydrated } from '$lib/testing/sessionSteps.js'
import { atPlayingCards, ruleOutpost, type TurnTable } from '$lib/testing/turnTable.js'
import type { FeudumGameSession } from './session.svelte.js'

type Move = Record<string, unknown> & { type: ActionType }

let host: FeudumHost | undefined
let sent = 0

beforeEach(() => {
    vi.spyOn(console, 'log').mockImplementation(() => undefined)
})

afterEach(() => {
    host?.close()
    host = undefined
    vi.restoreAllMocks()
})

async function play(session: FeudumGameSession, playerId: string, move: Move): Promise<void> {
    sent += 1
    await session.applyAction({
        id: `sent-${sent}`,
        gameId: session.game.id,
        source: ActionSource.User,
        playerId,
        ...move
    })
    await settled(session)
}

async function press(session: FeudumGameSession, act: () => Promise<void>): Promise<void> {
    await act()
    await settled(session)
}

const typesOf = (actions: readonly GameAction[]) => actions.map(({ type }) => type)

function tileOf({ host }: Pick<TurnTable, 'host'>, seat: string) {
    const [tileId] = hydrated(host.state).getPlayerState(seat).regionTiles
    assertExists(tileId, 'R-4.3.3 The seat has a tile')
    return tileId
}

async function takeAllBack(session: FeudumGameSession): Promise<void> {
    const first = session.undoableTargets.at(-1)
    assertExists(first, 'The seat has an Action to take back')
    await press(session, () => session.undoCommittedAction(first))
}

function expectPagesToShowTheTable(
    host: FeudumHost,
    pages: readonly (readonly [Visibility.Perspective, FeudumGameSession])[]
): void {
    for (const [perspective, page] of pages) {
        expect(positionOf(page.gameState.dehydrate())).toEqual(
            positionOf(host.projected(perspective).currentState)
        )
    }
}

/**
 * R-4.2.2, R-4.4-H1 A tile, a ship and a mandate to use before the card; a merchant and no coin.
 */
function equipped(state: HydratedFeudumGameState, { seat, other }: Omit<TurnTable, 'host'>): void {
    for (const playerId of state.turnManager.turnOrder) {
        setPawns(state, playerId, playerId === seat ? ['merchant', 'farmer'] : [])
    }
    setShillings(state, seat, 0)
    holdFood(state, seat, 1)
    giveTile(state, seat)
    giveVessel(state, seat, 'ship')
    holdWrit(state, seat, ShillingMandate)
    ruleOutpost(state, seat)
    placeMarker(state, other, StandingSpace)
    state.recomputeRanks()
}

const Influenced = { type: ActionType.Influence }
const ForACoin = { type: ActionType.Influence, moneyIsInfluence: StandingSpace }
const Shipped = { type: ActionType.PlaceVessel, vesselType: 'ship', pawn: 1 }
const Mandated = {
    type: ActionType.PlayMandate,
    writId: ShillingMandate,
    alternative: alternativeOf(ShillingMandate, 1)
}
const Discarded = { type: ActionType.DiscardWrit, writId: ShillingMandate, ...DiscardAnyTime }
const Explored = { type: ActionType.Explore, revealsInfo: true }

async function tableOf() {
    const turn = await atPlayingCards(['influence', 'explore', 'tax'])
    host = turn.host
    turn.host.edit((state) => equipped(state, turn))
    const tiled = (good: string) => ({
        type: ActionType.SpendRegionTile,
        tileId: tileOf(turn, turn.seat),
        good
    })
    return { ...turn, tiled }
}

async function playAll(session: FeudumGameSession, playerId: string, moves: readonly Move[]) {
    for (const move of moves) {
        await play(session, playerId, move)
    }
}

/** R-3.10.1 */
async function keepOne(host: FeudumHost, session: FeudumGameSession, seat: string) {
    const keep = requireDrawnWrits(hydrated(host.state)).slice(0, 1)
    await play(session, seat, { type: ActionType.KeepWrits, keep })
}

describe.each([
    { keeper: 'the session keeps the lists', kept: false },
    { keeper: 'the host keeps the lists, as for a title that declares `replay`', kept: true }
])('$keeper', ({ kept }) => {
    async function seated() {
        const table = await tableOf()
        if (kept) {
            table.host.keepLists()
        }
        return { ...table, session: await table.host.openSeat(table.seat) }
    }

    it('R-3.2 the whole turn goes back at one press, and comes back one Action a press', async () => {
        const { host, session, seat, other, tiled } = await seated()
        const watcher = await host.openSeat(other)
        const pages = [
            [asPlayer(seat), session],
            [asPlayer(other), watcher],
            [Spectator, await host.openSpectator()]
        ] as const
        const opened = positionOf(host.state)
        const positions: unknown[] = []
        for (const move of [tiled('iron'), Shipped, Influenced]) {
            await play(session, seat, move)
            positions.push(positionOf(host.state))
        }

        await takeAllBack(session)

        expect(positionOf(host.state)).toEqual(opened)
        expectPagesToShowTheTable(host, pages)
        expect(session.undoableAction).toBeUndefined()
        expect(session.redoPlan?.steps.length).toBe(positions.length)
        for (const position of positions) {
            expect(watcher.redoableAction).toBeUndefined()
            await press(session, () => session.redo())
            expect(positionOf(host.state)).toEqual(position)
            expectPagesToShowTheTable(host, pages)
        }
        expect(session.redoableAction).toBeUndefined()
    })

    it('R-4.3.3 another choice leaves the steps that still hold to be played', async () => {
        const { host, session, seat, tiled } = await seated()
        await playAll(session, seat, [tiled('iron'), Shipped, Influenced])
        await takeAllBack(session)

        await play(session, seat, tiled('wood'))

        expect(session.redoableAction).toBeUndefined()
        const runnable = session.replayPlan?.steps.filter(({ status }) => status === 'runnable')
        expect(typesOf(runnable?.map(({ action }) => action) ?? [])).toEqual([
            ActionType.PlaceVessel,
            ActionType.Influence
        ])
        const before = host.actions.length
        const { length } = session.replayPlan?.steps ?? []
        await press(session, () => session.replayThrough(length - 1))
        expect(typesOf(host.actions.slice(before))).toEqual([
            ActionType.PlaceVessel,
            ActionType.Influence,
            ActionType.AdvanceTurn
        ])
        expect(session.replayPlan).toBeUndefined()
    })

    it('R-3.8.3 a card paid with a coin the other choice never brought does not run', async () => {
        const { host, session, seat } = await seated()
        await playAll(session, seat, [Mandated, ForACoin])
        await takeAllBack(session)

        await play(session, seat, Discarded)

        expect(session.replayPlan?.steps.length).toBe(2)
        expect(session.replayPlan?.runnableCount).toBe(0)
        const before = host.actions.length
        await press(session, () => session.replayThrough(0))
        expect(host.actions.length).toBe(before)
    })

    it('R-3.10.1, R-X.2 a draw ends Redo, and nothing goes back over it', async () => {
        const { host, session, seat, other, tiled } = await seated()
        const pages = [
            [asPlayer(seat), session],
            [asPlayer(other), await host.openSeat(other)],
            [Spectator, await host.openSpectator()]
        ] as const
        await play(session, seat, tiled('iron'))
        await takeAllBack(session)
        expect(session.redoableAction).toBeDefined()

        await play(session, seat, Explored)

        expectPagesToShowTheTable(host, pages)
        for (const [, page] of pages) {
            expect(page.undoableTargets).toEqual([])
            expect(page.redoableAction).toBeUndefined()
            expect(page.replayPlan).toBeUndefined()
        }
        const drawn = positionOf(host.state)
        const [explored] = host.actions.filter(({ type }) => type === ActionType.Explore)
        vi.spyOn(console, 'error').mockImplementation(() => undefined)
        await press(session, () => session.undoCommittedAction(explored))
        expect(positionOf(host.state)).toEqual(drawn)
        expectPagesToShowTheTable(host, pages)
        await keepOne(host, session, seat)
        expect(typesOf(session.undoableTargets)).toEqual([ActionType.KeepWrits])
        await takeAllBack(session)
        expect(positionOf(host.state)).toEqual(drawn)
        expectPagesToShowTheTable(host, pages)
    })
})

describe('seats that answer at once', () => {
    it('R-4.10-H4 a feeding goes back and comes again, and another seat’s stands on every page', async () => {
        const turn = await atNourishingTogether((state, { seat, other }) => {
            for (const playerId of [seat, other]) {
                setPawns(state, playerId, ['farmer'])
                holdFood(state, playerId, 1)
            }
        })
        const { host: table, seat, other } = turn
        host = table
        table.close()
        table.edit((state) => {
            const { nourish } = state.flow
            assertExists(nourish, 'R-4.10 Seats are asked to feed')
            nourish.pending = [...state.turnManager.turnOrder]
            state.activePlayerIds = [...nourish.pending]
        })
        const session = await table.openSeat(seat)
        const pages = [
            [asPlayer(seat), session],
            [asPlayer(other), await table.openSeat(other)],
            [Spectator, await table.openSpectator()]
        ] as const
        const feeding = {
            type: ActionType.Nourish,
            wineFed: [],
            unfed: [],
            simultaneousGroupId: nourishGroup(hydrated(table.state))
        }
        await play(session, seat, feeding)
        await table.send(other, feeding)
        const fed = positionOf(table.state)

        await press(session, () => session.undo())

        const feedings = table.actions.filter(({ type }) => type === ActionType.Nourish)
        expect(feedings.map(({ playerId }) => playerId)).toEqual([other])
        expectPagesToShowTheTable(table, pages)
        await press(session, () => session.redo())
        expect(positionOf(table.state)).toEqual(fed)
        expectPagesToShowTheTable(table, pages)
    })
})

describe('the host keeps the lists of a game that began without them', () => {
    it('R-X.2 changes no State and no Action, and starts from the next Undo', async () => {
        const { host, seat, tiled } = await tableOf()
        await play(await host.openSeat(seat), seat, tiled('iron'))
        const state = structuredClone(host.state)
        const actions = structuredClone(host.actions)
        host.close()
        host.keepLists()

        const session = await host.openSeat(seat)

        expect(host.state).toEqual(state)
        expect(host.actions).toEqual(actions)
        expect(session.redoableAction).toBeUndefined()
        await press(session, () => session.undo())
        await press(session, () => session.redo())
        expect(positionOf(host.state)).toEqual(positionOf(state))
        expect(host.actions.map(deedOf)).toEqual(actions.map(deedOf))
    })
})

describe('an undo vote that goes back over a draw', () => {
    async function votedBack() {
        const table = await tableOf()
        const { host, seat, other } = table
        host.keepLists()
        const session = await host.openSeat(seat)
        const watcher = await host.openSeat(other)
        const spectator = await host.openSpectator()
        const from = host.actions.length
        await play(session, seat, table.tiled('iron'))
        await play(session, seat, Explored)
        await keepOne(host, session, seat)
        const after = positionOf(host.state)
        await host.voteBackTo(from)
        await settled(session)
        const pages = [
            [asPlayer(seat), session],
            [asPlayer(other), watcher],
            [Spectator, spectator]
        ] as const
        return { ...table, session, watcher, spectator, pages, after }
    }

    it('R-5.1 gives the seat its own steps, and tells no other page of them', async () => {
        const { host, session, watcher, spectator, pages } = await votedBack()

        expectPagesToShowTheTable(host, pages)
        expect(session.redoableAction).toBeUndefined()
        expect(typesOf(session.replayPlan?.steps.map(({ action }) => action) ?? [])).toEqual([
            ActionType.SpendRegionTile,
            ActionType.Explore,
            ActionType.KeepWrits
        ])
        expect(watcher.replayPlan).toBeUndefined()
        expect(spectator.replayPlan).toBeUndefined()
    })

    it('R-3.10.1 comes to the same draw and the same writ when replayed as it was', async () => {
        const { host, session, pages, after } = await votedBack()

        for (let step = 0; step < 3; step += 1) {
            await press(session, () => session.replayThrough(0))
        }

        expect(positionOf(host.state)).toEqual(after)
        expectPagesToShowTheTable(host, pages)
        expect(session.replayPlan).toBeUndefined()
    })

    it('R-4.2.2 a vessel for a pawn that has left the board does not run', async () => {
        const table = await tableOf()
        const { host, seat } = table
        host.keepLists()
        const session = await host.openSeat(seat)
        const from = host.actions.length
        await playAll(session, seat, [Shipped, Influenced])
        await host.voteBackTo(from)
        host.close()
        host.edit((state) => setPawns(state, seat, []))

        const again = await host.openSeat(seat)

        expect(again.replayPlan?.steps.length).toBe(2)
        expect(again.replayPlan?.runnableCount).toBe(0)
    })
})

describe('one screen for every seat', () => {
    it('R-3.2 redoes a turn that passed to the next seat, and that seat’s own after it', async () => {
        const { host, seat, other, tiled } = await tableOf()
        const session = await host.openHotseat()
        await play(session, seat, tiled('iron'))
        await play(session, seat, Influenced)
        expect(session.gameState.activePlayerIds).toEqual([other])
        const passed = positionOf(session.gameState.dehydrate())

        await press(session, () => session.undo())
        expect(session.gameState.activePlayerIds).toEqual([seat])
        await press(session, () => session.undo())
        await press(session, () => session.redo())
        await press(session, () => session.redo())

        expect(positionOf(session.gameState.dehydrate())).toEqual(passed)
        expect(session.redoableAction).toBeUndefined()
    })
})

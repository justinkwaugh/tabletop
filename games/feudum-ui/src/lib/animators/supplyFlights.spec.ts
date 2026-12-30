import { afterEach, describe, expect, it, vi } from 'vitest'
import { assert, assertExists } from '@tabletop/common'
import { addPawn, buildFeudum, giveTile, giveVessel, landscapeOn } from '@tabletop/feudum/testing'
import {
    ActionType,
    chooseFavoursOffer,
    discChoices,
    feastOffers,
    goodCountsOf,
    improveCovers,
    isImprove,
    isMove,
    isTendLandscape,
    keepWritsOffer,
    placeMarker,
    Spaces,
    type ActionCardKind,
    type DiscId,
    type Good,
    type HydratedFeudumGameState,
    type TileId
} from '@tabletop/feudum'
import { fixtureNamed } from '$lib/testing/fixtures.js'
import { pawnTarget } from '$lib/model/boardOffer.js'
import { dealtOutOf, favoursDealt, harvestShown } from '$lib/model/harvestDeal.js'
import type { FeudumGameSession } from '$lib/model/session.svelte.js'
import { FeudumHost, settled } from '$lib/testing/sessionHarness.js'
import { anAction, hydrated, pickCard, pressTarget } from '$lib/testing/sessionSteps.js'
import {
    atPlayingCards,
    emptySpace,
    giveGood,
    ruleTown,
    type TurnTable
} from '$lib/testing/turnTable.js'
import { LandscapeSize, spaceGeometry } from '$lib/utils/boardGeometry.js'
import { pieceGap, placedPieces, planBoardMotion, timedWays } from './boardPlan.js'
import {
    planDirectFlights,
    planFlights,
    withTheWalk,
    type Flight,
    type FlightEnd
} from './flightPlan.js'
import { landscapeCell, type PlateTally } from './plateTallies.js'
import { crossingEnd } from './supplyEnds.js'

/** Stated here apart from the plan's own constants, which it checks. */
const Flies = 0.7
const Apart = 0.09
const LeaveWithin = 0.5

let host: FeudumHost | undefined

afterEach(() => {
    host?.close()
    host = undefined
})

async function planOf(
    table: { readonly host: FeudumHost; readonly seat: string },
    move: Parameters<FeudumHost['send']>[1],
    viewerId: string | undefined = table.seat
) {
    host = table.host
    const from = hydrated(table.host.state)
    const sent = table.host.actions.length
    await table.host.send(table.seat, move)
    const action = table.host.actions.slice(sent).find(({ type }) => type === move.type)
    assertExists(action, 'The Action is recorded')
    const to = hydrated(table.host.state)
    return { from, to, action, plan: planFlights({ from, to, action, viewerId }) }
}

/** R-4.2.3 */
const FerryMove = {
    type: ActionType.Move,
    steps: [
        {
            piece: { kind: 'pawn', playerId: 'p1', n: 1 },
            to: 'space.desert.5',
            medium: 'ferry',
            ferry: true
        }
    ]
} as const

const inRow = (flights: readonly Flight[], row: Flight['row']) =>
    flights.filter((flight) => flight.row === row)

const landing = (flight: Flight) => flight.legs[flight.legs.length - 1]

const named = (end: FlightEnd) => (end.kind === 'seen' ? end.of[0] : end)

async function taxTable(towns: number, feudums: readonly DiscId[] = []) {
    const cards: ActionCardKind[] = ['tax', 'guild']
    const table = await atPlayingCards(cards)
    table.host.edit((state) => {
        for (const { playerId } of state.players) {
            for (const pawn of state.getPlayerState(playerId).pawns) {
                delete pawn.spaceId
            }
        }
        const [town] = Array.from({ length: towns }, () => ruleTown(state, table.seat))
        for (const discId of feudums) {
            buildFeudum(state, table.seat, emptySpace(state, 'farm'), discId)
        }
        addPawn(state, table.seat, 'knight', town)
        state.recomputeRanks()
    })
    return table
}

describe('Contract, Animation plan: every piece flies', () => {
    it('R-3.12 a Tax: a coin for each shilling out of its own line, the marker out of the Knight, together', async () => {
        const table = await taxTable(3)
        const { plan, from, action } = await planOf(table, {
            type: ActionType.Tax,
            collect: true
        })
        expect(action).toMatchObject({ metadata: { shillings: 4 } })
        const coins = inRow(plan.flights, 'shillings')
        expect(coins).toHaveLength(4)
        const lines = coins.map((coin) => named(coin.from))
        expect(lines.every(({ kind }) => kind === 'tax')).toBe(true)
        // R-3.12.1 The first place brings 2, each other 1.
        expect(lines[0]).toEqual(lines[1])
        expect(new Set(lines.map((line) => JSON.stringify(line))).size).toBe(3)
        expect(coins.map(({ legs }) => legs[0].at)).toEqual(
            [0, 1, 2, 3].map((index) => expect.closeTo(index * Apart))
        )
        expect(coins.every(({ legs }) => legs[0].duration === Flies)).toBe(true)
        const [marker, ...others] = inRow(plan.flights, 'markers')
        expect(others).toEqual([])
        const knight = from
            .getPlayerState(table.seat)
            .pawns.find(({ character, spaceId }) => character === 'knight' && spaceId)
        expect(named(marker.from)).toMatchObject({
            kind: 'board',
            piece: `pawn:${table.seat}:${knight?.n}`
        })
        expect(landing(marker).to).toEqual({
            kind: 'seat',
            playerId: table.seat,
            part: { part: 'markers' }
        })
        expect(marker.legs[0].at).toBe(coins[0].legs[0].at)
        expect(plan.tallies).toEqual([
            expect.objectContaining({
                cell: 'shillings',
                change: 4,
                at: expect.closeTo(3 * Apart + Flies)
            }),
            expect.objectContaining({ cell: 'markers', change: 1, at: Flies })
        ])
    })

    it('R-3.12 a Tax of 8: eight coins, the last within half a second of the first', async () => {
        const table = await taxTable(5, ['disc.feudum.knight-1', 'disc.feudum.knight-2'])
        const { plan, action } = await planOf(table, { type: ActionType.Tax, collect: false })
        expect(action).toMatchObject({ metadata: { shillings: 8 } })
        const coins = inRow(plan.flights, 'shillings')
        expect(coins).toHaveLength(8)
        const leaves = coins.map(({ legs }) => legs[0].at)
        expect(leaves[7] - leaves[0]).toBeCloseTo(LeaveWithin)
        expect(plan.tallies).toEqual([
            expect.objectContaining({ change: 8, at: expect.closeTo(LeaveWithin + Flies) })
        ])
    })

    it('the gap holds for six pieces and shrinks past them', () => {
        expect(pieceGap(1)).toBe(Apart)
        expect(pieceGap(6)).toBe(Apart)
        expect(pieceGap(7) * 6).toBeCloseTo(LeaveWithin)
        expect(pieceGap(20) * 19).toBeCloseTo(LeaveWithin)
    })

    it('R-3.12 as another seat watches: the same coins, no count of its own plate', async () => {
        const table = await taxTable(3)
        const { plan } = await planOf(table, { type: ActionType.Tax, collect: false }, table.other)
        expect(inRow(plan.flights, 'shillings')).toHaveLength(4)
        expect(plan.tallies).toEqual([])
    })

    it('R-3.9.1 an Improve: its good goes to the space it improves, the count as it leaves', async () => {
        const table = await fixtureNamed('cards-improve-farm').build()
        const from = hydrated(table.host.state)
        const farm = from
            .ruledSpaceIds(table.seat)
            .find((id) => Object.values(from.spaces[id].goods).length > 0)
        assertExists(farm, 'R-3.9 The seat rules the farm')
        const { plan, to, action } = await planOf(table, {
            type: ActionType.Improve,
            spaceId: farm,
            discId: discChoices(hydrated(table.host.state), 'town').at(0)?.discId
        })
        const iron = inRow(plan.flights, 'goods').find(({ from: at }) => at.kind === 'seat')
        assertExists(iron, 'R-3.9.1 The iron is paid')
        expect(named(landing(iron).to)).toMatchObject({
            kind: 'board',
            point: spaceGeometry(farm).centre
        })
        expect(iron.legs[0].at).toBe(0)
        const others = plan.flights.filter((flight) => flight !== iron)
        expect(others.every(({ legs }) => legs[0].at >= Flies)).toBe(true)
        const board = planBoardMotion({ from, to, action })
        expect(board.flightsAt).toBe(0)
        const disc = board.motions.find(
            ({ target }) => 'piece' in target && target.piece === `disc:${farm}`
        )
        expect(disc?.at).toBeCloseTo(Flies)
        expect(plan.tallies?.find(({ cell }) => cell === 'good:iron')).toMatchObject({
            change: -1,
            at: iron.legs[0].at
        })
    })

    it('S15 R-4.3.1 an Improve: the tile lands on the plate, a new cell tagged with its points', async () => {
        const table = await fixtureNamed('cards-improve-town').build()
        const { plan, action } = await planOf(table, {
            type: ActionType.Improve,
            spaceId: 'space.forest.3',
            feudumGuild: 'noble'
        })
        const taken = isImprove(action) ? action.metadata?.tile : undefined
        assertExists(taken, 'R-4.3.1 A tile is taken')
        const [tile] = inRow(plan.flights, 'tiles')
        const lands = landing(tile)
        expect(lands.to).toMatchObject({
            kind: 'seat',
            part: { part: 'tile', tileId: taken.tileId }
        })
        expect(taken.vp).toBeGreaterThan(0)
        expect(plan.tallies?.filter(({ cell }) => cell.startsWith('tile:'))).toEqual([
            {
                playerId: table.seat,
                cell: `tile:${taken.tileId}`,
                count: 1,
                change: taken.vp,
                at: lands.at + lands.duration,
                tile: { tileId: taken.tileId, art: expect.anything(), place: 0 }
            }
        ])
    })

    it('R-4.6.3 a trade the plate counted as it was bought is not told again; a good it didn’t count is', async () => {
        const table = await fixtureNamed('guild-merchant-trade-members').build()
        const { from, to, action, plan } = await planOf(table, {
            type: ActionType.GuildAction,
            guildId: 'merchant',
            fn: 'trade',
            params: { goods: ['iron', 'iron', 'wood'] }
        })
        const paid = plan.tallies?.find(({ cell }) => cell === 'shillings')?.change
        assertExists(paid, 'R-4.6.2 The trade costs shillings')
        const toldWith = (counted: ReadonlyMap<string, number>) =>
            (planFlights({ from, to, action, viewerId: table.seat, counted }).tallies ?? []).map(
                ({ cell, change }) => [cell, change]
            )
        const all = [
            ['good:iron', 2],
            ['good:wood', 1],
            ['shillings', paid]
        ] as const
        expect(toldWith(new Map(all))).toEqual([])
        expect(
            toldWith(
                new Map([
                    ['good:iron', 2],
                    ['shillings', paid + 1]
                ])
            )
        ).toEqual([
            ['good:wood', 1],
            ['shillings', -1]
        ])
    })

    it('R-4.6.3 a Merchant trade: its payment leaves with the goods it buys, each side 0.09 s apart', async () => {
        const table = await fixtureNamed('guild-merchant-trade-members').build()
        const { plan, action } = await planOf(table, {
            type: ActionType.GuildAction,
            guildId: 'merchant',
            fn: 'trade',
            params: { goods: ['iron', 'iron', 'wood'] }
        })
        expect(action).toMatchObject({ metadata: { payment: { members: [{}, {}] } } })
        for (const row of ['goods', 'shillings'] as const) {
            const leaves = inRow(plan.flights, row).map(({ legs }) => legs[0].at)
            expect(leaves).toHaveLength(3)
            leaves.forEach((at, index) => expect(at).toBeCloseTo(index * Apart))
        }
        expect(plan.seconds).toBeCloseTo(2 * Apart + Flies)
        expect(plan.tallies?.find(({ cell }) => cell === 'shillings')?.at).toBe(0)
    })

    it('R-4.6.3 a Farmer trade: the goods sent land before the shillings they earn leave', async () => {
        const table = await fixtureNamed('guild-farmer-trade').build()
        const { state } = table.host
        const farm = Spaces.find(
            ({ id }) =>
                state.spaces[id].ruler?.playerId === table.seat && state.spaces[id].goods.wood > 0
        )
        const { plan, action } = await planOf(table, {
            type: ActionType.GuildAction,
            guildId: 'farmer',
            fn: 'trade',
            params: { farmSpaceId: farm?.id, takeFood: 0 }
        })
        expect(action).not.toMatchObject({ metadata: { payment: expect.anything() } })
        const goods = inRow(plan.flights, 'goods').map(landing)
        const coins = inRow(plan.flights, 'shillings').map(({ legs }) => legs[0].at)
        expect(coins.length).toBeGreaterThan(0)
        expect(Math.min(...coins)).toBeGreaterThan(
            Math.max(...goods.map(({ at, duration }) => at + duration))
        )
    })

    const rowsOf = (flights: readonly Flight[]) =>
        flights.map(({ from }) => (from.kind === 'popup' ? from.row : from.kind))

    function expectOneByOne(goods: readonly Flight[]) {
        const leaves = goods.map(({ legs }) => legs[0].at)
        expect(leaves).toEqual([...leaves].sort((one, other) => one - other))
        expect(new Set(leaves).size).toBe(goods.length)
        expect(leaves[leaves.length - 1] - leaves[0]).toBeLessThanOrEqual(LeaveWithin + 0.001)
        expect(goods.every(({ standsOver }) => standsOver)).toBe(true)
        expect(goods.every(({ face }) => face.kind === 'good' && face.dealt)).toBe(true)
    }

    it('R-3.11.2 a Harvest with favours: out of the split’s rows, the seat’s to its plate first, then the farm’s onto it', async () => {
        const table = await fixtureNamed('cards-harvest-beads').build()
        const { from, to, action } = await planOf(table, {
            type: ActionType.Harvest,
            revealsInfo: true,
            spaceId: 'space.desert.3',
            mode: 'favours'
        })
        expect(action).toMatchObject({ metadata: { total: 9 } })
        const shown = harvestShown({ to, action, viewerId: table.seat })
        assertExists(shown, 'What was drawn shows')
        const { split } = shown.popup
        assertExists(split, 'The split stands in rows')
        const plan = planFlights({
            from,
            to,
            action,
            viewerId: table.seat,
            dealt: shown.dealt
        })
        const goods = inRow(plan.flights, 'goods')
        expect(goods.map((flight) => landing(flight).to.kind)).toEqual([
            ...Array.from({ length: 3 }, () => 'seat'),
            ...Array.from({ length: 6 }, () => 'board')
        ])
        expect(rowsOf(goods)).toEqual([...split.seat, ...split.farm].map(({ row }) => row))
        expectOneByOne(goods)
        expect(goods.map(({ face }) => (face.kind === 'good' ? face.good : undefined))).toEqual(
            [...split.seat, ...split.farm].map(({ good }) => good)
        )
        const lands = Math.max(...goods.slice(0, 3).map((one) => landing(one).at + Flies))
        const tallied = plan.tallies?.filter(({ cell }) => cell.startsWith('good:')) ?? []
        expect(tallied.length).toBeGreaterThan(0)
        for (const { at } of tallied) {
            expect(at).toBeLessThanOrEqual(lands + 0.001)
        }
    })

    async function inspected(viewer: 'seat' | 'other') {
        const table = await fixtureNamed('cards-harvest-farmer').build()
        const other = table.host.state.players.find(({ playerId }) => playerId !== table.seat)
        const viewerId = viewer === 'seat' ? table.seat : other?.playerId
        const change = await planOf(
            table,
            {
                type: ActionType.Harvest,
                revealsInfo: true,
                spaceId: 'space.desert.3',
                mode: 'inspect'
            },
            viewerId
        )
        return { table, viewerId, ...change }
    }

    it('R-3.11.3 an inspected Harvest: each good out of the played card onto its own place in the popup, one after another', async () => {
        const { from, to, action, viewerId } = await inspected('seat')
        const shown = harvestShown({ to, action, viewerId })
        assertExists(shown, 'The goods are dealt')
        const plan = planFlights({ from, to, action, viewerId, dealt: shown.dealt })
        const goods = inRow(plan.flights, 'goods')
        expect(goods).toHaveLength(7)
        expect(goods.map((flight) => landing(flight).to)).toEqual(
            shown.popup.choices.map(({ label }) => ({ kind: 'popup', row: label }))
        )
        for (const flight of goods) {
            expect(named(flight.from)).toMatchObject({ kind: 'played', card: 'harvest' })
            expect(flight.face).toMatchObject({ kind: 'good', dealt: true })
        }
        const leaves = goods.map(({ legs }) => legs[0].at)
        expect(new Set(leaves).size).toBe(7)
        expect(plan.tallies?.filter(({ cell }) => cell.startsWith('good:'))).toEqual([])
    })

    it('docs/hidden-information.md: another seat sees an inspected Harvest’s goods where it did, by the farm, and is shown no popup', async () => {
        const { to, action, viewerId, plan } = await inspected('other')
        expect(harvestShown({ to, action, viewerId })).toBeUndefined()
        expect(harvestShown({ to, action, viewerId: undefined })).toBeUndefined()
        for (const flight of inRow(plan.flights, 'goods')) {
            expect(landing(flight).to).toMatchObject({
                point: spaceGeometry('space.desert.3').centre
            })
        }
    })

    it('R-3.11.3 the favours taken: out of the popup’s own goods, the ones pressed to the plate first', async () => {
        const { table, viewerId } = await inspected('seat')
        const offer = chooseFavoursOffer(hydrated(table.host.state), table.seat)
        assertExists(offer, 'The seat chooses its favours')
        const popup = favoursDealt(hydrated(table.host.state), table.seat, offer)
        const pressed = popup.choices.slice(-2)
        const taken = pressed.map(({ art }) => (art?.kind === 'good' ? art.good : 'food'))
        const { from, to, action } = await planOf(table, {
            type: ActionType.ChooseFavours,
            favours: goodCountsOf(taken)
        })
        const plan = planFlights({
            from,
            to,
            action,
            viewerId,
            dealt: dealtOutOf({
                ...popup,
                choices: popup.choices.map((choice) => ({
                    ...choice,
                    picked: pressed.includes(choice)
                }))
            })
        })
        const goods = inRow(plan.flights, 'goods')
        expect(rowsOf(goods)).toEqual([
            ...pressed.map(({ label }) => label),
            ...popup.choices.slice(0, -2).map(({ label }) => label)
        ])
        expect(goods.slice(0, 2).every((one) => landing(one).to.kind === 'seat')).toBe(true)
        expect(goods.slice(2).every((one) => landing(one).to.kind === 'board')).toBe(true)
        expectOneByOne(goods)
    })

    it('no Action: straight and within the fast bound, with no count tallied', async () => {
        const table = await taxTable(3)
        const { from, to } = await planOf(table, { type: ActionType.Tax, collect: false })
        const back = planDirectFlights({ from: to, to: from, viewerId: table.seat })
        expect(inRow(back.flights, 'shillings')).toHaveLength(4)
        expect(back.seconds).toBeLessThanOrEqual(0.2)
        expect(back.tallies).toBeUndefined()
    })

    it('R-3.12 an Undo of a Tax: each coin back onto its own line, the marker into the Knight, the counts as they leave', async () => {
        const table = await taxTable(3)
        const { from, to, action, plan } = await planOf(table, {
            type: ActionType.Tax,
            collect: true
        })
        const back = planDirectFlights({
            from: to,
            to: from,
            undone: action,
            viewerId: table.seat
        })
        expect(back.seconds).toBeLessThanOrEqual(0.2)
        for (const row of ['shillings', 'markers'] as const) {
            const came = inRow(plan.flights, row).map((flight) => flight.from)
            const goes = inRow(back.flights, row)
            expect(goes.map((flight) => landing(flight).to)).toEqual(came)
            expect(goes.every((flight) => flight.from.kind === 'seat')).toBe(true)
        }
        expect(back.tallies).toEqual([
            expect.objectContaining({ cell: 'shillings', change: -4, at: 0 }),
            expect.objectContaining({ cell: 'markers', change: -1, at: 0 })
        ])
    })

    it('R-4.2.3 a ferry: two coins to the middle of its water as the pawn sets off, −2 at once; an Undo brings them back', async () => {
        const table = await fixtureNamed('move-ferry').build()
        const { from, to, action, plan } = await planOf(table, FerryMove)
        expect(inRow(plan.flights, 'shillings')).toEqual([])
        expect(plan.tallies?.filter(({ cell }) => cell === 'shillings')).toEqual([])
        assert(isMove(action), 'The seat moved')
        const change = { from, to, action, viewerId: table.seat }
        const start = 0.5
        const walked = withTheWalk(change, plan, start)
        const coins = inRow(walked.flights, 'shillings')
        expect(coins.map(({ legs }) => legs[0].at + start)).toEqual([0, expect.closeTo(Apart)])
        expect(coins.every(({ from: end }) => end.kind === 'seat')).toBe(true)
        const [step] = timedWays(action, change)
        const water = step.path?.[Math.floor(step.path.length / 2)]
        assertExists(water, 'R-4.2.3 The ferry crosses')
        for (const coin of coins) {
            const end = named(landing(coin).to)
            assertExists('point' in end ? end.point : undefined, 'A coin lands on the board')
            const { x, y } = 'point' in end ? end.point : water
            expect(Math.hypot(x - water.x, y - water.y)).toBeLessThan(30)
        }
        const held = from.getPlayerState(table.seat).shillings
        expect(walked.tallies?.filter(({ cell }) => cell === 'shillings')).toEqual([
            expect.objectContaining({ change: -2, count: held - 2, at: -start })
        ])
        const back = planDirectFlights({
            from: to,
            to: from,
            undone: action,
            viewerId: table.seat
        })
        const home = inRow(back.flights, 'shillings')
        expect(home.map((coin) => named(coin.from))).toEqual(
            coins.map((coin) => named(landing(coin).to))
        )
        expect(back.tallies).toEqual([
            expect.objectContaining({ cell: 'shillings', change: 2, count: held })
        ])
    })

    it('R-4.2.3, R-3.7.4 an Undo of a ferry that pilfered a shilling: two coins back from the water, one onto its mine', async () => {
        const table = await fixtureNamed('move-ferry').build()
        table.host.edit((state) => {
            landscapeOn(state, 'space.desert.5', 'silver-mine', 1)
            state.supply.shillings -= 1
        })
        const { from, to, action } = await planOf(table, {
            ...FerryMove,
            pilfer: {
                piece: { kind: 'pawn', playerId: 'p1', n: 1 },
                from: 'landscape',
                resource: 'shillings'
            }
        })
        const held = from.getPlayerState(table.seat).shillings
        expect(to.getPlayerState(table.seat).shillings).toBe(held - 1)
        const back = planDirectFlights({
            from: to,
            to: from,
            undone: action,
            viewerId: table.seat
        })
        const coins = inRow(back.flights, 'shillings')
        const home = coins.filter((coin) => landing(coin).to.kind === 'seat')
        const mined = coins.filter((coin) => landing(coin).to.kind === 'board')
        assert(isMove(action), 'The seat moved')
        const water = action.metadata?.steps.map(({ routeId }) => crossingEnd(routeId)) ?? []
        expect(home.map((coin) => named(coin.from))).toEqual([water[0], water[0]])
        expect(mined).toHaveLength(1)
        expect(mined[0].from.kind).toBe('seat')
        expect(landing(mined[0]).to).toMatchObject({
            point: spaceGeometry('space.desert.5').landscape
        })
        expect(back.tallies).toEqual([
            expect.objectContaining({ cell: 'shillings', change: 1, count: held })
        ])
    })

    it('R-4.2.3 a ferry costs what its Action says it paid', async () => {
        const table = await fixtureNamed('move-ferry').build()
        const { from, to, action, plan } = await planOf(table, FerryMove)
        assert(isMove(action), 'The seat moved')
        const { metadata } = action
        assertExists(metadata, 'It is processed')
        const [step] = metadata.steps
        expect(step.fare).toBe(2)
        const dearer = { ...action, metadata: { ...metadata, steps: [{ ...step, fare: 3 }] } }
        const held = from.getPlayerState(table.seat).shillings
        to.getPlayerState(table.seat).shillings = held - 3
        const change = { from, to, action: dearer, viewerId: table.seat }
        const walked = withTheWalk(change, planFlights(change), 0)
        expect(inRow(plan.flights, 'shillings')).toEqual([])
        expect(inRow(walked.flights, 'shillings')).toHaveLength(3)
        expect(walked.tallies?.filter(({ cell }) => cell === 'shillings')).toEqual([
            expect.objectContaining({ change: -3, count: held - 3 })
        ])
        const back = planDirectFlights({
            from: to,
            to: from,
            undone: dearer,
            viewerId: table.seat
        })
        expect(inRow(back.flights, 'shillings')).toHaveLength(3)
    })

    it('R-4.2.2 a ship placed: its count goes as it sets off, −1; an Undo gives it back; one boarded tells nothing', async () => {
        const table = await fixtureNamed('move-board-or-place').build()
        const sailing = (vessel: 'place' | 'board') =>
            ({
                type: ActionType.Move,
                steps: [
                    {
                        piece: { kind: 'pawn', playerId: 'p1', n: 1 },
                        to: 'space.badlands.3',
                        medium: 'ship',
                        vessel
                    }
                ]
            }) as const
        const { from, to, action, plan } = await planOf(table, sailing('place'))
        const change = { from, to, action, viewerId: table.seat }
        const start = 0.5
        const told = ({ tallies = [] }: { readonly tallies?: readonly PlateTally[] }) =>
            tallies.filter(({ cell }) => cell.startsWith('vessel:'))
        expect(told(withTheWalk(change, plan, start))).toEqual([
            { playerId: table.seat, cell: 'vessel:ship', count: 0, change: -1, at: -start }
        ])
        expect(told(withTheWalk({ ...change, viewerId: 'p2' }, plan, start))).toEqual([])
        const back = { from: to, to: from, undone: action, viewerId: table.seat }
        expect(told(planDirectFlights(back))).toEqual([
            { playerId: table.seat, cell: 'vessel:ship', count: 1, change: 1, at: 0 }
        ])
        table.host.close()

        const again = await fixtureNamed('move-board-or-place').build()
        const boarded = await planOf(again, sailing('board'))
        const taken = { ...boarded, viewerId: again.seat }
        expect(told(withTheWalk(taken, boarded.plan, start))).toEqual([])
        expect(
            told(
                planDirectFlights({
                    from: boarded.to,
                    to: boarded.from,
                    undone: boarded.action,
                    viewerId: again.seat
                })
            )
        ).toEqual([])
    })

    it('R-3.9.1 an Undo of an Improve: its good comes back out of the space it improved', async () => {
        const table = await fixtureNamed('cards-improve-farm').build()
        const start = hydrated(table.host.state)
        const farm = start
            .ruledSpaceIds(table.seat)
            .find((id) => Object.values(start.spaces[id].goods).length > 0)
        assertExists(farm, 'R-3.9 The seat rules the farm')
        const { from, to, action } = await planOf(table, {
            type: ActionType.Improve,
            spaceId: farm,
            discId: discChoices(start, 'town').at(0)?.discId
        })
        const back = planDirectFlights({
            from: to,
            to: from,
            undone: action,
            viewerId: table.seat
        })
        const iron = inRow(back.flights, 'goods').find((one) => landing(one).to.kind === 'seat')
        assertExists(iron, 'R-3.9.1 The iron comes back')
        expect(named(iron.from)).toMatchObject({
            kind: 'board',
            point: spaceGeometry(farm).centre
        })
        expect(back.tallies?.find(({ cell }) => cell === 'good:iron')).toMatchObject({ change: 1 })
    })

    it('no end of any plan is a corner of the board the view may hide', async () => {
        const table = await taxTable(3)
        const { plan } = await planOf(table, { type: ActionType.Tax, collect: true })
        const ends = plan.flights.flatMap(({ from, legs }) => [from, ...legs.map(({ to }) => to)])
        const supply = ends.filter((end) => end.kind === 'seen')
        expect(supply.length).toBeGreaterThan(0)
        for (const end of supply) {
            expect(end.of.at(-1)).toMatchObject({ kind: 'table' })
        }
    })
})

describe('S17 R-3.9.3 Tend Landscape', () => {
    const Tended = 'space.forest.2'

    async function tendOf(
        collect: boolean,
        as: 'tender' | 'ruler' = 'tender',
        arrange?: (state: HydratedFeudumGameState, tile: TileId) => void
    ) {
        const table = await fixtureNamed('cards-tend-landscape').build()
        const dealt = hydrated(table.host.state)
        const orchard = dealt
            .getPlayerState(table.seat)
            .regionTiles.find((tileId) => dealt.tileLandscapes[tileId] === 'orchard')
        assertExists(orchard, 'R-4.3.1 The seat holds an orchard')
        if (arrange) {
            table.host.edit((state) => arrange(state, orchard))
        }
        const ruler = dealt.spaces[Tended].ruler?.playerId
        const played = await planOf(
            table,
            { type: ActionType.TendLandscape, spaceId: Tended, tileId: orchard, collect },
            as === 'ruler' ? ruler : table.seat
        )
        assertExists(
            isTendLandscape(played.action) ? played.action.metadata : undefined,
            'R-3.9.3 It is tended'
        )
        return { ...played, seat: table.seat, ruler, orchard }
    }

    const ends = (flight: Flight) => landing(flight).at + landing(flight).duration

    it('the wood is paid, then the tile lands, then its goods fill it one at a time', async () => {
        const { plan, seat } = await tendOf(false)
        const goods = inRow(plan.flights, 'goods')
        const [wood, ...food] = goods
        expect(wood).toMatchObject({ from: { kind: 'seat' }, face: { kind: 'good', good: 'wood' } })
        expect(wood.legs[0].at).toBe(0)
        const [tile] = inRow(plan.flights, 'tiles')
        expect(tile.legs[0].at).toBeGreaterThanOrEqual(ends(wood))
        expect(landing(tile).to).toMatchObject({ kind: 'board', rests: `landscape:${Tended}` })
        expect(food).toHaveLength(3)
        const leaves = food.map(({ legs }) => legs[0].at)
        expect(leaves[0]).toBeGreaterThanOrEqual(ends(tile))
        expect(leaves).toEqual([0, 1, 2].map((index) => expect.closeTo(leaves[0] + index * Apart)))
        const { landscape } = spaceGeometry(Tended)
        const stands = food.map((one) => named(landing(one).to))
        for (const place of stands) {
            const point = place.kind === 'board' ? place.point : undefined
            assertExists(point, 'R-4.3.4 A good lies on the landscape')
            expect(Math.abs(point.x - landscape.x)).toBeLessThan(LandscapeSize / 2)
            expect(Math.abs(point.y - landscape.y)).toBeLessThan(LandscapeSize / 2)
        }
        expect(new Set(stands.map((place) => JSON.stringify(place))).size).toBe(3)
        expect(plan.tallies).toEqual([
            expect.objectContaining({ playerId: seat, cell: 'good:wood', change: -1, at: 0 }),
            {
                playerId: seat,
                cell: landscapeCell(Tended),
                spaceId: Tended,
                count: 2,
                change: 2,
                at: ends(tile)
            }
        ])
    })

    it('Collect: the goods stand on the tile, then 2 go to the seat and 1 to the ruler', async () => {
        const { plan, seat, ruler } = await tendOf(true)
        const food = inRow(plan.flights, 'goods').slice(1)
        expect(food).toHaveLength(3)
        expect(food.every(({ legs }) => legs.length === 2)).toBe(true)
        const filled = Math.max(...food.map(({ legs: [fill] }) => fill.at + fill.duration))
        expect(Math.min(...food.map((one) => landing(one).at))).toBeGreaterThan(filled)
        const goesTo = food.map((one) => {
            const { to } = landing(one)
            return to.kind === 'seat' ? to.playerId : undefined
        })
        expect(goesTo.toSorted()).toEqual([seat, seat, ruler].toSorted())
        expect(plan.tallies?.find(({ cell }) => cell === 'good:food')).toMatchObject({ change: 2 })
    })

    it('as the ruler watches: the points at the tile, the food as it reaches them', async () => {
        const { plan, seat, ruler } = await tendOf(true, 'ruler')
        expect(plan.tallies).toEqual([
            expect.objectContaining({ playerId: ruler, cell: 'good:food', change: 1 }),
            expect.objectContaining({ playerId: seat, cell: landscapeCell(Tended), change: 2 })
        ])
    })

    const archery = (state: HydratedFeudumGameState, tile: TileId) => {
        state.tileLandscapes[tile] = 'archery-butt'
    }
    const seatOfEnd = (end: FlightEnd) => (end.kind === 'seat' ? end.playerId : undefined)

    it('R-4.3.4 an archery butt fills with targets, each then a marker to its seat', async () => {
        const { from, to, plan, seat, ruler } = await tendOf(true, 'tender', archery)
        assertExists(ruler, 'R-4.1.2 The tended space has a ruler')
        const targets = plan.flights.filter(({ face }) => face.kind === 'target')
        expect(targets).toHaveLength(3)
        for (const { row, legs } of targets) {
            expect(row).toBe('markers')
            const [fill, leave, ...others] = legs
            expect(others).toEqual([])
            expect(fill.to).toMatchObject({ kind: 'board' })
            expect(leave).toMatchObject({
                to: { kind: 'seat', part: { part: 'markers' } },
                turnTo: { kind: 'marker', playerId: seatOfEnd(leave.to) }
            })
        }
        expect(targets.map((one) => seatOfEnd(landing(one).to)).toSorted()).toEqual(
            [seat, seat, ruler].toSorted()
        )
        expect(inRow(plan.flights, 'markers')).toHaveLength(3)
        const supplyOf = (state: HydratedFeudumGameState) =>
            state.getPlayerState(seat).influenceSupply
        expect(plan.tallies?.find(({ cell }) => cell === 'markers')).toMatchObject({
            count: supplyOf(from) + 2,
            change: 2
        })
        expect(supplyOf(to)).toBe(supplyOf(from) + 2)
    })

    it('R-4.3.4 a silver mine fills with shillings, two to the seat and one to the ruler', async () => {
        const { plan, seat, ruler } = await tendOf(true, 'tender', (state, tile) => {
            state.tileLandscapes[tile] = 'silver-mine'
        })
        const coins = inRow(plan.flights, 'shillings')
        expect(coins.map(({ face }) => face.kind)).toEqual(['shilling', 'shilling', 'shilling'])
        expect(coins.every(({ legs }) => legs.length === 2)).toBe(true)
        expect(coins.map((one) => seatOfEnd(landing(one).to)).toSorted()).toEqual(
            [seat, seat, ruler].toSorted()
        )
        expect(plan.tallies?.find(({ cell }) => cell === 'shillings')).toMatchObject({ change: 2 })
    })

    it('R-4.3.4 a target whose seat has no marker left to gain goes with a fade', async () => {
        const { plan, seat } = await tendOf(true, 'tender', (state, tile) => {
            archery(state, tile)
            const { ruler } = state.spaces[Tended]
            assertExists(ruler, 'R-4.1.2 The tended space has a ruler')
            state.supply.influence[ruler.playerId] = 0
        })
        const targets = plan.flights.filter(({ face }) => face.kind === 'target')
        expect(targets).toHaveLength(3)
        const [first, second, third] = targets
        expect([first, second].map((one) => seatOfEnd(landing(one).to))).toEqual([seat, seat])
        const [fill, gone] = third.legs
        expect(gone).toMatchObject({ to: fill.to, fade: true })
        expect(gone.at).toBeGreaterThan(landing(first).at)
    })

    it('an Undo brings the wood and the tile back, with no points told', async () => {
        const { from, to, action, seat, orchard } = await tendOf(true)
        const back = planDirectFlights({ from: to, to: from, undone: action, viewerId: seat })
        const [wood, ...others] = back.flights.filter(
            ({ face }) => face.kind === 'good' && face.good === 'wood'
        )
        expect(others).toEqual([])
        expect(landing(wood).to).toMatchObject({
            kind: 'seat',
            playerId: seat,
            part: { part: 'good', good: 'wood' }
        })
        const [tile, ...tiles] = inRow(back.flights, 'tiles')
        expect(tiles).toEqual([])
        expect(tile.from).toMatchObject({ kind: 'board', piece: `landscape:${Tended}` })
        expect(landing(tile).to).toMatchObject({
            kind: 'seat',
            playerId: seat,
            part: { part: 'tile', tileId: orchard }
        })
        const { regionTiles } = from.getPlayerState(seat)
        expect(regionTiles.indexOf(orchard)).toBeLessThan(regionTiles.length - 1)
        expect(back.tallies?.find(({ cell }) => cell === `tile:${orchard}`)?.tile?.place).toBe(
            regionTiles.indexOf(orchard)
        )
        expect(back.tallies?.map(({ cell, change }) => [cell, change])).toEqual(
            expect.arrayContaining([
                ['good:wood', 1],
                ['good:food', -2]
            ])
        )
        expect(back.tallies?.some(({ cell }) => cell === landscapeCell(Tended))).toBe(false)
    })
})

describe('Contract, The own plate: a tile or a vessel used from it', () => {
    async function holding() {
        const table = await atPlayingCards(['tax', 'guild'])
        table.host.edit((state) => {
            giveTile(state, table.seat)
            giveVessel(state, table.seat, 'ship')
        })
        const [tileId] = hydrated(table.host.state).getPlayerState(table.seat).regionTiles
        const pawn = hydrated(table.host.state)
            .getPlayerState(table.seat)
            .pawns.find(({ spaceId }) => spaceId !== undefined)
        assertExists(pawn, 'A pawn stands on the board')
        return { table, tileId, pawn: pawn.n }
    }
    const undoneOf = (change: Awaited<ReturnType<typeof planOf>>, viewerId: string) =>
        planDirectFlights({
            from: change.to,
            to: change.from,
            undone: change.action,
            viewerId
        })

    it('R-4.3.3 a good goes to its cell, tagged +1', async () => {
        const { table, tileId } = await holding()
        const { plan } = await planOf(table, {
            type: ActionType.SpendRegionTile,
            tileId,
            good: 'iron'
        })
        const [iron, ...others] = inRow(plan.flights, 'goods')
        expect(others).toEqual([])
        expect(landing(iron).to).toMatchObject({
            kind: 'seat',
            playerId: table.seat,
            part: { part: 'good', good: 'iron' }
        })
        expect(plan.tallies).toEqual([expect.objectContaining({ cell: 'good:iron', change: 1 })])
    })

    it('R-4.10.2 a sulfur for the barrel goes to the seat’s own barrel on the map, and an Undo from it', async () => {
        const { table, tileId } = await holding()
        const change = await planOf(table, {
            type: ActionType.SpendRegionTile,
            tileId,
            good: 'sulfur',
            sulfurToBarrel: true
        })
        const barrel = { kind: 'barrel', playerId: table.seat }
        expect(inRow(change.plan.flights, 'goods').map((one) => landing(one).to)).toEqual([barrel])
        const back = inRow(undoneOf(change, table.seat).flights, 'goods')
        expect(back.map(({ from }) => from)).toEqual([barrel])
    })

    it('R-4.2.2 a vessel goes from the plate to its pawn, and an Undo brings it back', async () => {
        const { table, pawn } = await holding()
        const change = await planOf(table, {
            type: ActionType.PlaceVessel,
            vesselType: 'ship',
            pawn
        })
        const placed = placedPieces(change.to).get(`pawn:${table.seat}:${pawn}`)
        assertExists(placed, 'The pawn is drawn')
        const plate = {
            kind: 'seat',
            playerId: table.seat,
            part: { part: 'vessel', vessel: 'ship' }
        }
        const [ship, ...others] = change.plan.flights
        expect(others).toEqual([])
        expect(ship.face).toEqual({ kind: 'vessel', vessel: 'ship' })
        expect(ship.from).toMatchObject(plate)
        expect(landing(ship).to).toMatchObject({ kind: 'board', point: { x: placed.point.x } })
        const [back, ...more] = undoneOf(change, table.seat).flights
        expect(more).toEqual([])
        expect(back.from).toMatchObject({ kind: 'board', point: { x: placed.point.x } })
        expect(landing(back).to).toMatchObject(plate)
    })

    it('docs/hidden-information.md: another seat sees no vessel fly', async () => {
        const { table, pawn } = await holding()
        const other = table.host.state.players.find(({ playerId }) => playerId !== table.seat)
        const { plan } = await planOf(
            table,
            { type: ActionType.PlaceVessel, vesselType: 'ship', pawn },
            other?.playerId
        )
        expect(plan.flights).toEqual([])
    })
})

describe('R-4.4-H1 a cost a tile pays', () => {
    async function migrateByTile() {
        const table = await fixtureNamed('short-two-tiles').build()
        const { pawns, regionTiles } = hydrated(table.host.state).getPlayerState(table.seat)
        const spaceId = pawns.find((pawn) => pawn.spaceId)?.spaceId
        const pawn = pawns.find((one) => !one.spaceId)
        assertExists(spaceId, 'A pawn stands on the map')
        assertExists(pawn, 'A pawn is in supply')
        const [tileId] = regionTiles
        const moved = await planOf(table, {
            type: ActionType.Migrate,
            pawn: pawn.n,
            onto: { character: 'monk', spaceId },
            wildTiles: [{ tileId, good: 'food' }]
        })
        return { ...moved, seat: table.seat, tileId }
    }

    it('a Migrate: its food leaves from the tile, as the tile fades, for the board', async () => {
        const { plan, seat, tileId } = await migrateByTile()
        const [food, ...others] = inRow(plan.flights, 'goods')
        expect(others).toEqual([])
        expect(food.from).toMatchObject({
            kind: 'seat',
            playerId: seat,
            part: { part: 'tile', tileId }
        })
        expect(named(landing(food).to)).toMatchObject({ kind: 'board' })
        const [tile, ...more] = inRow(plan.flights, 'tiles')
        expect(more).toEqual([])
        expect(tile.legs).toMatchObject([{ at: food.legs[0].at, fade: true }])
    })

    it('an Undo brings the food back onto the tile', async () => {
        const { from, to, action, seat, tileId } = await migrateByTile()
        const back = planDirectFlights({ from: to, to: from, undone: action, viewerId: seat })
        const [food] = inRow(back.flights, 'goods')
        expect(landing(food).to).toMatchObject({ part: { part: 'tile', tileId } })
    })

    it('R-3.9.1 an Improve: its iron leaves from the tile, as the tile fades', async () => {
        const table = await fixtureNamed('improve-short-two-tiles').build()
        const state = hydrated(table.host.state)
        const [tileId] = state.getPlayerState(table.seat).regionTiles
        const [offer] = improveCovers(state, table.seat)
        const { plan } = await planOf(table, {
            type: ActionType.Improve,
            spaceId: offer.spaceId,
            discId: offer.discs[0].discId,
            wildTiles: [{ tileId, good: 'iron' }]
        })
        const [iron, ...others] = inRow(plan.flights, 'goods')
        expect(others).toEqual([])
        expect(iron.from).toMatchObject({ kind: 'seat', part: { part: 'tile', tileId } })
        const spent = inRow(plan.flights, 'tiles').find(({ legs }) => legs[0].fade)
        expect(spent?.legs).toMatchObject([{ at: iron.legs[0].at, fade: true }])
    })

    it('R-3.15.2 a Déjà Vu: its saltpeter leaves from the tile for the card replayed', async () => {
        const table = await fixtureNamed('repeat-deja-vu-short').build()
        const [tileId] = hydrated(table.host.state).getPlayerState(table.seat).regionTiles
        const { plan } = await planOf(table, {
            type: ActionType.Explore,
            asRepeat: 'deja-vu',
            revealsInfo: true,
            wildTiles: [{ tileId, good: 'saltpeter' }]
        })
        const [saltpeter, ...others] = inRow(plan.flights, 'goods')
        expect(others).toEqual([])
        expect(saltpeter.from).toMatchObject({ part: { part: 'tile', tileId } })
        expect(landing(saltpeter).to).toMatchObject({ kind: 'played' })
    })

    async function expectFromTile(
        table: Parameters<typeof planOf>[0],
        good: Good,
        move: (tileId: TileId) => Parameters<typeof planOf>[1]
    ) {
        const [tileId] = hydrated(table.host.state).getPlayerState(table.seat).regionTiles
        const { plan } = await planOf(table, move(tileId))
        const leaving = inRow(plan.flights, 'goods').filter(({ from }) => from.kind === 'seat')
        expect(leaving).toHaveLength(1)
        expect(leaving[0]).toMatchObject({
            face: { kind: 'good', good },
            from: { playerId: table.seat, part: { part: 'tile', tileId } }
        })
        const spent = inRow(plan.flights, 'tiles').filter(({ legs }) => legs[0].fade)
        expect(spent.map(({ legs }) => legs[0].at)).toEqual([leaving[0].legs[0].at])
    }

    it('R-4.8.2 an attack: its saltpeter leaves from the tile', async () => {
        const table = await fixtureNamed('conquer-commit-short').build()
        await expectFromTile(table, 'saltpeter', (tileId) => ({
            type: ActionType.CommitAttack,
            saltpeter: 1,
            weapons: [],
            wildTiles: [{ tileId, good: 'saltpeter' }]
        }))
    })

    it('R-3.14-H3 Royal Immunity: its food leaves from the tile', async () => {
        const table = await fixtureNamed('starve-asked-short').build()
        await expectFromTile(table, 'food', (tileId) => ({
            type: ActionType.AnswerStarve,
            revealsInfo: true,
            royalImmunity: true,
            wildTiles: [{ tileId, good: 'food' }]
        }))
    })

    it('R-4.4-H1 Shovels & Swords: its iron leaves from the tile', async () => {
        const table = await fixtureNamed('cards-explore-two-tiles').build()
        await table.host.send(table.seat, { type: ActionType.Explore, revealsInfo: true })
        const offer = keepWritsOffer(hydrated(table.host.state), table.seat)
        assertExists(offer, 'R-4.4.1 The drawer is asked to keep')
        await expectFromTile(table, 'iron', (tileId) => ({
            type: ActionType.KeepWrits,
            keep: offer.drawn.slice(0, offer.keep),
            shovelsAndSwords: true,
            revealsInfo: true,
            wildTiles: [{ tileId, good: 'iron' }]
        }))
    })

    it('R-3.16.3, R-4.3-H3 a feast: the tile’s sulfur goes into the barrel, then to the supply', async () => {
        const table = await fixtureNamed('guild-feast-short').build()
        const state = hydrated(table.host.state)
        const [tileId] = state.getPlayerState(table.seat).regionTiles
        const [feast] = feastOffers(state, table.seat, {
            wildTiles: [{ tileId, good: 'sulfur', sulfurToBarrel: true }]
        })
        assertExists(feast, 'R-3.16.3 A feast the tile opens')
        const { plan } = await planOf(table, {
            type: ActionType.Feast,
            spaceId: feast.spaceId,
            opponentId: feast.opponentId,
            guildId: feast.guildId,
            params: { goods: ['sulfur', 'sulfur', 'food', 'food'] },
            wildTiles: [{ tileId, good: 'sulfur', sulfurToBarrel: true }]
        })
        const [paid, ...others] = inRow(plan.flights, 'goods').filter(
            ({ from }) => from.kind === 'seat'
        )
        expect(others).toEqual([])
        expect(paid).toMatchObject({
            face: { kind: 'good', good: 'sulfur' },
            from: { playerId: table.seat, part: { part: 'tile', tileId } }
        })
        expect(paid.legs).toHaveLength(2)
        expect(paid.legs[0].to).toMatchObject({ kind: 'barrel', playerId: table.seat })
        expect(landing(paid).to).not.toMatchObject({ kind: 'barrel' })
        const spent = inRow(plan.flights, 'tiles').filter(({ legs }) => legs[0].fade)
        expect(spent.map(({ legs }) => legs[0].at)).toEqual([paid.legs[0].at])
    })

    it('R-4.4.2 a mandate: the wood from its tile and the food held both go into the raised writ', async () => {
        const table = await fixtureNamed('writs-mat').build()
        const [tileId] = hydrated(table.host.state).getPlayerState(table.seat).regionTiles
        const { plan } = await planOf(table, {
            type: ActionType.PlayMandate,
            writId: 'writ.mandate.5',
            alternative: 'writ.mandate.5.alt.2',
            wildTiles: [{ tileId, good: 'wood' }]
        })
        const goods = inRow(plan.flights, 'goods')
        expect(goods).toHaveLength(2)
        for (const good of goods) {
            expect(landing(good).to).toMatchObject({ kind: 'raised', writId: 'writ.mandate.5' })
        }
        expect(goods.map(({ from }) => from)).toContainEqual(
            expect.objectContaining({ part: { part: 'tile', tileId } })
        )
        expect(inRow(plan.flights, 'tiles')).toHaveLength(1)
    })
})

describe('R-4.10 a Nourish', () => {
    it('R-4.10.1 each food goes to the pawn it feeds', async () => {
        const table = await atPlayingCards(['move'])
        host = table.host
        const { seat } = table
        const fed = (state: HydratedFeudumGameState) =>
            state.getPlayerState(seat).pawns.filter(({ spaceId }) => spaceId)
        table.host.edit((state) => {
            for (let food = 0; food < 3; food += 1) {
                giveGood(state, seat, 'food')
            }
            placeMarker(state, seat, emptySpace(state, 'outpost'))
            addPawn(state, seat, 'monk', Spaces[3].id)
        })
        const from = hydrated(table.host.state)
        const to = hydrated(table.host.state)
        const pawns = fed(from)
        to.getPlayerState(seat).goods.food -= pawns.length
        to.supply.haversack.food += pawns.length
        const action = Object.assign(anAction(seat), {
            type: ActionType.Nourish,
            wineFed: [],
            unfed: [],
            metadata: { foodFed: pawns.map(({ n }) => n), returned: [] }
        })
        const { flights } = planFlights({ from, to, viewerId: seat, action })
        expect(inRow(flights, 'goods').map((flight) => named(landing(flight).to))).toEqual(
            pawns.map(({ n }) => expect.objectContaining({ piece: `pawn:${seat}:${n}` }))
        )
        const back = planDirectFlights({ from: to, to: from, undone: action, viewerId: seat })
        expect(inRow(back.flights, 'goods').map((flight) => named(flight.from))).toEqual(
            pawns.map(({ n }) => expect.objectContaining({ piece: `pawn:${seat}:${n}` }))
        )
    })

    it('R-4.10.2 wine goes from the barrel on the map to the pawn that drinks it, and back on Undo', async () => {
        const table = await fixtureNamed('nourish-choice').build()
        host = table.host
        const { seat } = table
        const from = hydrated(table.host.state)
        const to = hydrated(table.host.state)
        const [drinker] = from.getPlayerState(seat).pawns.filter(({ spaceId }) => spaceId)
        const drunk = to.getPlayerState(seat).pawns.find(({ n }) => n === drinker.n)
        assertExists(drunk, 'The pawn stands in both')
        drunk.wine = 'drunk'
        to.getPlayerState(seat).barrel -= 1
        const action = Object.assign(anAction(seat), {
            type: ActionType.Nourish,
            wineFed: [drinker.n],
            unfed: [],
            metadata: { foodFed: [], returned: [] }
        })
        const barrel = { kind: 'barrel', playerId: seat }
        const pawn = expect.objectContaining({ piece: `pawn:${seat}:${drinker.n}` })
        const there = inRow(planFlights({ from, to, viewerId: seat, action }).flights, 'goods')
        expect(there.map((flight) => [flight.from, named(landing(flight).to)])).toEqual([
            [barrel, pawn]
        ])
        const back = planDirectFlights({ from: to, to: from, undone: action, viewerId: seat })
        const home = inRow(back.flights, 'goods')
        expect(home.map((flight) => [named(flight.from), landing(flight).to])).toEqual([
            [pawn, barrel]
        ])
    })
})

describe('Contract, The own plate: when the press passes the turn', () => {
    async function taxFrom(screenOf: (table: TurnTable) => Promise<FeudumGameSession>) {
        const table = await taxTable(3)
        host = table.host
        const { seat } = table
        const screen = await screenOf(table)
        screen.flightAnimator.useStage({
            locate: () => ({ x: 0, y: 0, size: 20 }),
            forget: () => undefined
        })
        const heard = vi.spyOn(screen.plateTallies, 'onGameStateChange')
        const before = screen.gameState.getPlayerState(seat).shillings
        let shownAhead: number | undefined
        const settle = screen.plateTallies.settle.bind(screen.plateTallies)
        vi.spyOn(screen.plateTallies, 'settle').mockImplementation((how) => {
            shownAhead ??= screen.plateTallies.counts.get('shillings')
            settle(how)
        })
        pickCard(screen, 'tax')
        const knight = screen.gameState
            .getPlayerState(seat)
            .pawns.find(({ character, spaceId }) => character === 'knight' && spaceId)
        assertExists(knight, 'R-3.12-H1 A Knight stands on the board')
        await pressTarget(screen, pawnTarget(seat, knight.n))
        await settled(screen)
        return {
            screen,
            seat,
            before,
            shownAhead,
            calls: heard.mock.calls.map(([change]) => change)
        }
    }

    it('R-3.2 one screen for every seat: the number shows on its own seat’s plate, then the plate passes with no tag', async () => {
        const { screen, seat, before, shownAhead, calls } = await taxFrom(({ host: game }) =>
            game.openHotseat()
        )
        expect(shownAhead).toBe(before + 4)
        expect(calls.some(({ passes }) => passes)).toBe(true)
        expect(screen.myPlayerId).not.toBe(seat)
        expect(screen.plateTallies.tags).toEqual([])
    })

    it('R-3.2 a seat’s own screen keeps its plate, and the tag', async () => {
        const { screen, seat, before, shownAhead, calls } = await taxFrom(
            ({ host: game, seat: own }) => game.openSeat(own)
        )
        expect(shownAhead).toBe(before + 4)
        expect(calls.every(({ passes }) => !passes)).toBe(true)
        expect(screen.myPlayerId).toBe(seat)
        expect(screen.plateTallies.tagOf(seat, 'shillings')?.change).toBe(4)
    })
})

describe('R-1.4.8 the starting goods fly from their card', () => {
    const chosen = ['iron', 'saltpeter', 'sulfur'] as const

    async function taken(sulfurToBarrel: boolean, viewer: 'own' | 'other' = 'own') {
        const table = new FeudumHost(3)
        const seat = table.setupSeat
        const viewerId = viewer === 'own' ? seat : table.order.find((id) => id !== seat)
        const change = await planOf(
            { host: table, seat },
            {
                type: ActionType.ChooseStartingGoods,
                goods: [...chosen],
                ...(sulfurToBarrel ? { sulfurToBarrel } : {})
            },
            viewerId
        )
        const { tallies } = change.plan
        assertExists(tallies, 'The plan tells its counts')
        return { ...change, seat, tallies }
    }

    it('Contract, Setup: each good from its own picture on the send to its own cell, its count told there', async () => {
        const { plan, seat, tallies } = await taken(false)
        const goods = inRow(plan.flights, 'goods')
        expect(goods.map(({ from }) => named(from))).toEqual(
            expect.arrayContaining(chosen.map((good) => ({ kind: 'goods-card', good })))
        )
        expect(goods).toHaveLength(3)
        for (const flight of goods) {
            const from = named(flight.from)
            assertExists(from.kind === 'goods-card' ? from : undefined, 'It leaves the card')
            expect(landing(flight).to).toEqual({
                kind: 'seat',
                playerId: seat,
                part: { part: 'good', good: from.kind === 'goods-card' ? from.good : undefined }
            })
            expect(landing(flight).duration).toBe(Flies)
        }
        expect(tallies.map(({ cell, change }) => [cell, change])).toEqual(
            expect.arrayContaining(chosen.map((good) => [`good:${good}`, 1]))
        )
        expect(tallies).toHaveLength(3)
    })

    it('R-4.10.2 the sulfur for the barrel ends in the seat’s barrel, its count told there and not on the plate', async () => {
        const { plan, seat, tallies } = await taken(true)
        const ends = inRow(plan.flights, 'goods').map((flight) => landing(flight).to)
        expect(ends.filter(({ kind }) => kind === 'barrel')).toEqual([
            { kind: 'barrel', playerId: seat }
        ])
        expect(tallies.map(({ cell }) => cell).sort()).toEqual([
            'barrel',
            'good:iron',
            'good:saltpeter'
        ])
        const [barrel] = tallies.filter(({ cell }) => cell === 'barrel')
        const flight = inRow(plan.flights, 'goods').find((one) => landing(one).to.kind === 'barrel')
        assertExists(flight, 'The sulfur flies')
        expect(barrel).toMatchObject({
            playerId: seat,
            count: 1,
            change: 1,
            at: landing(flight).at + landing(flight).duration
        })
    })

    it('another seat’s choice tells no count of the viewer’s', async () => {
        const { plan, tallies } = await taken(true, 'other')
        expect(inRow(plan.flights, 'goods')).toHaveLength(3)
        expect(tallies).toEqual([])
    })

    it('Undo gives them back as it did: none flies to the card or from a barrel on it', async () => {
        const { from, to, action, seat } = await taken(true)
        const { flights } = planFlights({ from: to, to: from, undone: action, viewerId: seat })
        const ends = inRow(flights, 'goods').flatMap((flight) => [flight.from, landing(flight).to])
        expect(ends).not.toEqual([])
        expect(
            ends
                .flatMap((end) => (end.kind === 'seen' ? end.of : [end]))
                .filter(({ kind }) => kind === 'goods-card' || kind === 'barrel')
        ).toEqual([])
    })
})

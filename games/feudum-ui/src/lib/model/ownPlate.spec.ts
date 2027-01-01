import { giveTile, giveVessel, holdWrit } from '@tabletop/feudum/testing'
import { flushSync } from 'svelte'
import { assertExists } from '@tabletop/common'
import { ActionType, Goods, MachineState, type HydratedFeudumGameState } from '@tabletop/feudum'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
    atNourishing,
    holdFood,
    seatedAtCards,
    type SeatTable
} from '$lib/testing/followUpTable.js'
import { settled } from '$lib/testing/sessionHarness.js'
import { allSentBy, pressDraft } from '$lib/testing/sessionSteps.js'
import { returnGoods } from '$lib/testing/turnTable.js'
import { pawnTarget, roleOf } from './boardOffer.js'
import type { FeudumGameSession } from './session.svelte.js'
import { plateCellsOf, type PlateCell } from './ownPlate.js'
import { leastPlateWidth } from './plateRow.js'

let table: SeatTable | undefined

beforeEach(() => {
    vi.spyOn(console, 'log').mockImplementation(() => undefined)
})

afterEach(() => {
    table?.host.close()
    table = undefined
    vi.restoreAllMocks()
})

type Arrange = (state: HydratedFeudumGameState, seat: string) => void

/** R-4.4-H1 */
async function atWill(arrange: Arrange): Promise<SeatTable> {
    table = await seatedAtCards(['tax', 'move', 'guild'], (state, { seat }) => {
        returnGoods(state, seat)
        arrange(state, seat)
    })
    expect(table.session.gameState.machineState).toBe(MachineState.PlayingCards)
    return table
}

const twoTilesAndAShip: Arrange = (state, seat) => {
    holdFood(state, seat, 1)
    giveTile(state, seat)
    giveTile(state, seat)
    giveVessel(state, seat, 'ship')
    holdWrit(state, seat, 'writ.mandate.5')
}

function plateOf(session: FeudumGameSession) {
    const plate = session.ownPlate
    assertExists(plate, 'Contract, The own plate: the seat has its plate')
    return plate
}

function cellOf(session: FeudumGameSession, key: string) {
    const cell = plateOf(session).cells.find((one) => one.key === key)
    assertExists(cell, `Contract, The own plate: a cell ${key}`)
    return cell
}

async function pressCell(session: FeudumGameSession, key: string) {
    const { choice } = cellOf(session, key)
    assertExists(choice?.press, `Contract, The own plate: the cell ${key} takes a press`)
    await pressDraft(session, choice)
    flushSync()
}

const keysOf = (cells: readonly PlateCell[]) => cells.map(({ key }) => key)

describe('Contract, The own plate: the seat’s own pieces above the map', () => {
    it('R-1.1, R-4.3, R-4.2 the five goods, shillings, markers, free discs, each tile and each vessel held, in that order, from State alone', async () => {
        const { session, seat } = await atWill(twoTilesAndAShip)
        const state = session.gameState
        const player = state.getPlayerState(seat)
        const [first, second] = player.regionTiles
        expect(keysOf(plateCellsOf(state, seat))).toEqual([
            ...Goods.map((good) => `good:${good}`),
            'shillings',
            'markers',
            'discs',
            `tile:${first}`,
            `tile:${second}`,
            'vessel:ship'
        ])
        expect(keysOf(plateOf(session).cells)).toEqual(keysOf(plateCellsOf(state, seat)))
        expect(plateOf(session).playerId).toBe(seat)
        const counts = Object.fromEntries(
            plateCellsOf(state, seat).map(({ key, count, shown, dim }) => [
                key,
                { count, shown, dim }
            ])
        )
        expect(counts['good:food']).toEqual({ count: 1, shown: '1', dim: false })
        expect(counts['good:wood']).toEqual({ count: 0, shown: '0', dim: true })
        expect(counts.shillings).toMatchObject({
            count: player.shillings,
            dim: player.shillings === 0
        })
        expect(counts.markers).toMatchObject({ count: player.influenceSupply })
        expect(counts.discs).toMatchObject({
            count: state.freeDiscs(seat),
            shown: String(state.freeDiscs(seat))
        })
        expect(counts[`tile:${first}`]).toEqual({ count: 1, shown: '', dim: false })
        expect(counts['vessel:ship']).toEqual({ count: 1, shown: '1', dim: false })
    })

    it('S86 Contract, Pick framing: a number a landing changed stands in the room of the State’s own', async () => {
        const { session, seat } = await atWill(twoTilesAndAShip)
        const food = plateCellsOf(session.gameState, seat, new Map([['good:food', 11]])).find(
            ({ key }) => key === 'good:food'
        )
        expect(food).toMatchObject({ count: 11, shown: '11', stands: '1' })
    })

    it('R-4.6.3 a staged trade changes its counts, and a piece that lands is told over it', async () => {
        const { session, seat } = await atWill(twoTilesAndAShip)
        const staged = new Map([
            ['good:food', 2],
            ['good:wood', 1],
            ['shillings', -1]
        ])
        const held = session.gameState.getPlayerState(seat).shillings
        const cells = plateCellsOf(session.gameState, seat, new Map([['good:food', 9]]), [], staged)
        const cell = (key: string) => cells.find((one) => one.key === key)
        expect(cell('good:wood')).toMatchObject({ count: 1, shown: '1', stands: '0', dim: false })
        expect(cell('shillings')).toMatchObject({ count: held - 1 })
        expect(cell('good:food')).toMatchObject({ count: 9 })
        expect(cell('good:iron')).toMatchObject({ count: 0, dim: true })
    })

    it('R-4.2.2 the last ship a Move uses reads 0 while its tag stands, then its cell goes', async () => {
        const { session, seat } = await atWill(twoTilesAndAShip)
        const sailed = new Map([['vessel:ship', 0]])
        const told = new Set(['vessel:ship'])
        const shipIn = (cells: ReturnType<typeof plateCellsOf>) =>
            cells.find(({ key }) => key === 'vessel:ship')
        const state = session.gameState
        expect(shipIn(plateCellsOf(state, seat, sailed, [], undefined, told))).toMatchObject({
            count: 0,
            shown: '0',
            dim: false
        })
        expect(shipIn(plateCellsOf(state, seat, sailed))).toBeUndefined()
    })

    it('S15 R-4.2.2, R-4.3.1, R-4.6.3 the plate asks for its line by the State alone: nothing that joins, leaves or is staged moves it', async () => {
        const { session, seat } = await atWill((state, holder) => {
            twoTilesAndAShip(state, holder)
            state.getPlayerState(holder).shillings = 9
        })
        const state = session.gameState
        const plate = () => plateOf(session)
        const line = () => [false, true].map((phone) => leastPlateWidth(plate().stands, phone))
        const own = plateCellsOf(state, seat)
        const lines = line()
        const art = { kind: 'tile', name: 'Desert I', epoch: 1, region: 'desert' } as const
        const ahead = { tileId: state.regionStacks.desert[0], art, place: 2 }
        for (const coming of [true, false]) {
            session.plateTallies.tiles = [{ ...ahead, coming }]
            expect(plate().cells).toHaveLength(own.length + 1)
            expect(plate().stands).toEqual(own)
            expect(line()).toEqual(lines)
        }
        session.plateTallies.tiles = []
        session.plateTallies.counts = new Map([
            ['vessel:ship', 0],
            ['shillings', 10]
        ])
        expect(plate().cells).toHaveLength(own.length - 1)
        expect(cellOf(session, 'shillings').shown).toBe('10')
        expect(plate().stands).toEqual(own)
        session.plateTallies.counts = new Map()
        vi.spyOn(session.guild, 'onPlate', 'get').mockReturnValue(new Map([['shillings', 1]]))
        expect(line()).toEqual(lines)
        expect(plate().stands).toEqual(own)
    })

    it('S15 R-4.3.1 a tile that joins ahead of the State is a cell at its own place among the seat’s, once', async () => {
        const { session, seat } = await atWill(twoTilesAndAShip)
        const state = session.gameState
        const [first, second] = state.getPlayerState(seat).regionTiles
        const [last, middle] = state.regionStacks.desert
        const art = { kind: 'tile', name: 'Desert I', epoch: 1, region: 'desert' } as const
        const cells = plateCellsOf(state, seat, new Map(), [
            { tileId: last, art, place: 3, coming: true },
            { tileId: middle, art, place: 1, coming: false },
            { tileId: first, art, place: 0, coming: false }
        ])
        expect(keysOf(cells).slice(-5)).toEqual([
            `tile:${first}`,
            `tile:${middle}`,
            `tile:${second}`,
            `tile:${last}`,
            'vessel:ship'
        ])
        expect(cells.slice(-5).map(({ joins }) => joins)).toEqual([
            undefined,
            'landed',
            undefined,
            'coming',
            undefined
        ])
    })

    it('every cell is named: its count and its piece', async () => {
        const { session } = await atWill(twoTilesAndAShip)
        expect(cellOf(session, 'good:food').label).toBe('1 food')
        expect(cellOf(session, 'vessel:ship').label).toBe('1 ship')
        expect(cellOf(session, 'discs').label).toMatch(/^\d+ free discs?$/)
    })

    it('a vessel kind the seat holds none of has no cell, and the goods always stand', async () => {
        const { session } = await atWill(() => undefined)
        expect(keysOf(plateOf(session).cells)).toEqual([
            ...Goods.map((good) => `good:${good}`),
            'shillings',
            'markers',
            'discs'
        ])
    })

    it('R-X.1 a watcher has no seat, so no plate', async () => {
        const { host } = await atWill(twoTilesAndAShip)
        const watcher = await host.openSpectator()
        await settled(watcher)
        expect(watcher.ownPlate).toBeUndefined()
    })

    it('R-X.1 the plate is the viewer’s own: another seat’s plate holds its own pieces', async () => {
        const { host, other } = await atWill(twoTilesAndAShip)
        const session = await host.openSeat(other)
        await settled(session)
        expect(plateOf(session).playerId).toBe(other)
        expect(keysOf(plateOf(session).cells).some((key) => key.startsWith('tile:'))).toBe(false)
    })

    it('the goods, shillings, markers and discs take no press', async () => {
        const { session } = await atWill(twoTilesAndAShip)
        for (const key of ['good:food', 'shillings', 'markers', 'discs']) {
            expect(cellOf(session, key).choice).toBeUndefined()
        }
    })
})

describe('Contract, The own plate: a tile or a vessel pressed starts the at-will flow', () => {
    it('the at-will row has no chips: the plate holds the tiles and the vessels', async () => {
        const { session } = await atWill(twoTilesAndAShip)
        expect(session.atWillPanel).toBeUndefined()
        expect(
            session.actionPanel.blocks.some((block) => 'name' in block && block.name === 'at-will')
        ).toBe(false)
    })

    it('R-4.3.3 a tile pressed opens the goods with the haversack’s counts; a good pressed sends what the chip sent', async () => {
        const turn = await atWill(twoTilesAndAShip)
        const { session } = turn
        const [, second] = session.gameState.getPlayerState(turn.seat).regionTiles
        await pressCell(session, `tile:${second}`)
        expect(cellOf(session, `tile:${second}`).choice?.picked).toBe(true)
        expect(allSentBy(turn)).toHaveLength(0)
        const goods = session.ownPlate?.goods
        const haversack = session.gameState.supply.haversack
        expect(goods?.map(({ label }) => label)).toContain(`food ${haversack.food}`)
        await pressDraft(
            session,
            goods?.find(({ label }) => label.startsWith('food'))
        )
        await settled(session)
        const sent = allSentBy(turn)
        expect(sent).toHaveLength(1)
        expect(sent[0]).toMatchObject({
            type: ActionType.SpendRegionTile,
            tileId: second,
            good: 'food'
        })
    })

    it('a tile pressed again lets it go, and nothing sends', async () => {
        const turn = await atWill(twoTilesAndAShip)
        const { session } = turn
        const [first] = session.gameState.getPlayerState(turn.seat).regionTiles
        await pressCell(session, `tile:${first}`)
        await pressCell(session, `tile:${first}`)
        expect(cellOf(session, `tile:${first}`).choice?.picked).toBe(false)
        expect(plateOf(session).goods).toBeUndefined()
        expect(session.atWillPanel).toBeUndefined()
        expect(allSentBy(turn)).toHaveLength(0)
    })

    it('R-4.3.3 a lone tile is still a press of its own: the plate press sends nothing, the good press sends', async () => {
        const turn = await atWill((state, seat) => {
            giveTile(state, seat)
        })
        const { session } = turn
        const [tile] = session.gameState.getPlayerState(turn.seat).regionTiles
        await pressCell(session, `tile:${tile}`)
        expect(allSentBy(turn)).toHaveLength(0)
        await pressDraft(
            session,
            session.ownPlate?.goods?.find(({ label }) => label.startsWith('food'))
        )
        await settled(session)
        expect(allSentBy(turn).map(({ type }) => type)).toEqual([ActionType.SpendRegionTile])
    })

    it('R-4.2.2 a vessel pressed lights the pawns on the board; a pawn pressed sends what the chip sent', async () => {
        const turn = await atWill(twoTilesAndAShip)
        const { session, seat } = turn
        await pressCell(session, 'vessel:ship')
        expect(cellOf(session, 'vessel:ship').choice?.picked).toBe(true)
        expect(allSentBy(turn)).toHaveLength(0)
        const pawn = session.gameState.getPlayerState(seat).pawns.find((row) => row.spaceId)
        assertExists(pawn, 'A pawn stands on the board')
        const target = pawnTarget(seat, pawn.n)
        expect(roleOf(session.boardOffer, target)).toBe('lit')
        await session.pressTurnTarget(target)
        await settled(session)
        const sent = allSentBy(turn)
        expect(sent).toHaveLength(1)
        expect(sent[0]).toMatchObject({
            type: ActionType.PlaceVessel,
            vesselType: 'ship',
            pawn: pawn.n
        })
    })

    it('R-4.2.2 the vessel cell lights the pawns it would place on, before it is pressed', async () => {
        const { session, seat } = await atWill(twoTilesAndAShip)
        const lights = cellOf(session, 'vessel:ship').choice?.lights?.() ?? []
        const pawns = session.gameState.getPlayerState(seat).pawns.filter((row) => row.spaceId)
        expect(lights).toEqual(pawns.map(({ n }) => pawnTarget(seat, n)))
    })

    it('R-X.2 Undo after a tile spent from the plate puts the tile and the good back', async () => {
        const turn = await atWill(twoTilesAndAShip)
        const { session } = turn
        const [first] = session.gameState.getPlayerState(turn.seat).regionTiles
        const food = cellOf(session, 'good:food').count
        await pressCell(session, `tile:${first}`)
        await pressDraft(
            session,
            session.ownPlate?.goods?.find(({ label }) => label.startsWith('food'))
        )
        await settled(session)
        expect(cellOf(session, 'good:food').count).toBe(food + 1)
        expect(keysOf(plateOf(session).cells)).not.toContain(`tile:${first}`)
        await session.undo()
        await settled(session)
        expect(cellOf(session, 'good:food').count).toBe(food)
        expect(keysOf(plateOf(session).cells)).toContain(`tile:${first}`)
    })

    it('R-X.2 Undo after a tile pressed lets it go, and undoes no Action', async () => {
        const turn = await atWill(twoTilesAndAShip)
        const { session } = turn
        const [first] = session.gameState.getPlayerState(turn.seat).regionTiles
        const actions = turn.host.actions.length
        await pressCell(session, `tile:${first}`)
        await session.undo()
        await settled(session)
        expect(cellOf(session, `tile:${first}`).choice?.picked).toBe(false)
        expect(turn.host.actions).toHaveLength(actions)
    })

    it('R-4.10 a seat nourishing spends a tile from the plate', async () => {
        table = await atNourishing((state, { seat }) => {
            holdFood(state, seat, 0)
            giveTile(state, seat)
        })
        const { session, seat } = table
        const [tile] = session.gameState.getPlayerState(seat).regionTiles
        const { pays } = cellOf(session, `tile:${tile}`)
        assertExists(pays, 'R-4.3.3 The tile takes a press')
        await session.pressTilePays(pays)
        expect(session.nourishPanel).toBeDefined()
        await pressDraft(
            session,
            session.ownPlate?.goods?.find(({ good }) => good === 'iron')
        )
        await settled(session)
        expect(session.gameState.getPlayerState(seat)).toMatchObject({
            regionTiles: [],
            goods: { iron: 1 }
        })
    })

    it('R-4.10 a seat nourishing that is not short spends a tile from the plate', async () => {
        table = await atNourishing((state, { seat }) => {
            holdFood(state, seat, 3)
            giveTile(state, seat)
        })
        const { session, seat } = table
        const [tile] = session.gameState.getPlayerState(seat).regionTiles
        await pressCell(session, `tile:${tile}`)
        expect(session.nourishPanel).toBeDefined()
        expect(session.ownPlate?.goods?.length).toBeGreaterThan(0)
    })

    it('R-X.1 in History View the plate shows and takes no press', async () => {
        const turn = await atWill(twoTilesAndAShip)
        const { session } = turn
        const [first] = session.gameState.getPlayerState(turn.seat).regionTiles
        await pressCell(session, `tile:${first}`)
        await pressDraft(
            session,
            session.ownPlate?.goods?.find(({ label }) => label.startsWith('food'))
        )
        await settled(session)
        await session.history.goToPreviousAction()
        await settled(session)
        expect(session.isViewingHistory).toBe(true)
        expect(keysOf(plateOf(session).cells)).toContain(`tile:${first}`)
        expect(plateOf(session).cells.every(({ choice }) => choice === undefined)).toBe(true)
    })
})

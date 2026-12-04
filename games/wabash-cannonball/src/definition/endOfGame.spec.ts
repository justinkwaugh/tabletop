import { describe, expect, it } from 'vitest'
import { GameResult, validateGameResult } from '@tabletop/common'
import { DETROIT, FORT_WAYNE, HexKind, MAP_HEXES } from '../components/map.js'
import { RailroadId, buildableCubes } from '../components/railroads.js'
import { Decision } from '../components/rules.js'
import { EndCondition } from '../model/endCheck.js'
import type { HydratedWabashGameState } from '../model/gameState.js'
import { Table, holdings, openedTable } from '../testing/table.js'
import { ActionType } from './actions.js'
import { WabashRuntime } from './runtime.js'
import { MachineState } from './states.js'

const FARMS = MAP_HEXES.filter((hex) => hex.kind === HexKind.Farm).map((hex) => hex.id)
const DEVELOPABLE: readonly HexKind[] = [HexKind.City, HexKind.Mine, HexKind.Timber]

// The turn player takes a Decision; with markerIntoEnd its marker joins Capitalization's
// in End and General Dividends follow.
function takeDecision(table: Table, markerIntoEnd: boolean) {
    table.edit((state) => {
        state.decisions[Decision.Capitalization] = 3
        state.decisions[Decision.Development] = markerIntoEnd ? 3 : 0
    })
    table.act(table.active, { type: ActionType.Develop })
}

function buildAllTrack(state: HydratedWabashGameState, railroadId: RailroadId) {
    state.railroad(railroadId).track.push(...FARMS.slice(0, buildableCubes(railroadId)))
}

function sellOut(state: HydratedWabashGameState, railroadId: RailroadId, shares: number) {
    state.railroad(railroadId).shares = holdings(...state.seatOrder.slice(0, shares))
}

const CONDITIONS: [string, EndCondition, (state: HydratedWabashGameState) => void][] = [
    [
        'three railroads have built all their track',
        EndCondition.TrackBuilt,
        (state) => {
            buildAllTrack(state, RailroadId.PA)
            buildAllTrack(state, RailroadId.BO)
            buildAllTrack(state, RailroadId.NYC)
        }
    ],
    [
        'three railroads have sold all their shares, the Wabash counting',
        EndCondition.SharesSold,
        (state) => {
            state.railroad(RailroadId.Wabash).track = [FORT_WAYNE]
            sellOut(state, RailroadId.PA, 3)
            sellOut(state, RailroadId.BO, 4)
            sellOut(state, RailroadId.Wabash, 2)
        }
    ],
    [
        'three development cubes are left',
        EndCondition.DevelopmentCubes,
        (state) => {
            state.developed = MAP_HEXES.filter((hex) => DEVELOPABLE.includes(hex.kind))
                .slice(0, 17)
                .map((hex) => hex.id)
        }
    ],
    [
        'Detroit is fully developed',
        EndCondition.DetroitDeveloped,
        (state) => {
            state.industry[DETROIT] = 7
        }
    ]
]

describe.each(CONDITIONS)(
    'the end of the game when %s (End of the game)',
    (_name, condition, meet) => {
        it('comes at General Dividends', () => {
            const table = openedTable()
            table.edit(meet)
            takeDecision(table, true)
            expect(table.lastAction()).toMatchObject({
                type: ActionType.PayGeneralDividends,
                metadata: { endConditions: [condition] }
            })
            expect(table.state.machineState).toBe(MachineState.EndOfGame)
            expect(() => validateGameResult(table.state)).not.toThrow()
        })

        it('waits for General Dividends when met mid-cycle (rulings: the game ends only at General Dividends)', () => {
            const table = openedTable()
            table.edit(meet)
            takeDecision(table, false)
            expect(table.state.machineState).toBe(MachineState.ChoosingDecision)
            expect(table.state.result).toBeUndefined()
            expect(table.active).toBe(table.seat(1))
            takeDecision(table, true)
            expect(table.state.machineState).toBe(MachineState.EndOfGame)
        })
    }
)

// Detroit fully developed, nobody holding a share (so no dividend changes the cash), and the
// players' cash as given.
function endWithCash(table: Table, cash: number[]) {
    table.edit((state) => {
        state.industry[DETROIT] = 7
        for (const railroad of state.railroads) {
            railroad.shares = {}
        }
        cash.forEach((amount, index) => {
            state.getPlayerState(table.seat(index)).cash = amount
        })
    })
    takeDecision(table, true)
}

describe('the result (End of the game)', () => {
    it('goes to the player with the most cash, each scored by their cash', () => {
        const table = openedTable()
        const [dana, rhys, ann, tovah] = [0, 1, 2, 3].map((index) => table.seat(index))
        endWithCash(table, [60, 40, 20, 10])
        expect(table.state.result).toBe(GameResult.Win)
        expect(table.state.winningPlayerIds).toEqual([dana])
        expect(WabashRuntime.scoring.finalScores(table.state)).toEqual({
            [dana]: 60,
            [rhys]: 40,
            [ann]: 20,
            [tovah]: 10
        })
    })

    it('is a draw naming every player tied on the most cash (rulings: ties share the win)', () => {
        const table = openedTable()
        endWithCash(table, [50, 10, 50, 50])
        expect(table.state.result).toBe(GameResult.Draw)
        expect(table.state.winningPlayerIds).toEqual([table.seat(0), table.seat(2), table.seat(3)])
        expect(() => validateGameResult(table.state)).not.toThrow()
    })
})

describe('the progress (End of the game)', () => {
    const progress = (table: Table) => WabashRuntime.progression.progress(table.state)

    it('reports the opening auctions first', () => {
        expect(progress(new Table(4))).toEqual({ fraction: 0, label: 'Opening auctions' })
    })

    it('reports the General Dividends paid and the end condition nearest to holding', () => {
        const table = openedTable()
        expect(progress(table)).toEqual({
            fraction: 0.2,
            label: 'Dividends paid 0 · 4 shares to the end'
        })
        table.edit((state) => {
            state.industry[DETROIT] = 4
            state.cycles.series = [
                { type: 'round', start: 10, end: 40, number: 1 },
                { type: 'round', start: 40, end: 70, number: 2 },
                { type: 'round', start: 70, number: 3 }
            ]
        })
        expect(progress(table)).toEqual({
            fraction: 4 / 7,
            label: 'Dividends paid 2 · 3 Detroit steps to the end'
        })
    })

    it('reports the last cycle once an end condition holds', () => {
        const table = openedTable()
        table.edit((state) => {
            state.developed = MAP_HEXES.filter((hex) => DEVELOPABLE.includes(hex.kind))
                .slice(0, 17)
                .map((hex) => hex.id)
        })
        expect(progress(table)).toEqual({
            fraction: 1,
            label: 'Dividends paid 0 · last cycle',
            final: true
        })
    })
})

import { expect, it } from 'vitest'
import { ActionSource, MachineContext } from '@tabletop/common'
import { PlacingStationHandler } from './placingStationHandler.js'
import {
    TestCompanyId,
    TestHomeLocationId,
    hydratedRailwayState,
    minimalPlayState,
    minimalStationRules
} from '../testing/index.js'

function enterWithCash(amount: number) {
    const state = hydratedRailwayState({
        ...minimalPlayState(),
        machineState: 'PlacingStation',
        cash: [{ owner: { kind: 'company', companyId: TestCompanyId }, amount }],
        stations: [
            {
                id: 'home',
                companyId: TestCompanyId,
                status: 'placed',
                position: { locationId: TestHomeLocationId, nodeId: 'city', slot: 0 }
            },
            { id: 'second', companyId: TestCompanyId, status: 'available' }
        ],
        stationStep: { companyId: TestCompanyId, placedStationIds: [], completed: false }
    })
    const context = new MachineContext({ gameConfig: {}, gameState: state })
    new PlacingStationHandler(minimalStationRules, 'BuyingTrains').enter(context)
    return context.getPendingActions()
}

it('finishes the station step by itself only when no placement is legal', () => {
    expect(enterWithCash(40)).toEqual([])
    expect(enterWithCash(39)).toMatchObject([
        { type: 'FinishStations', source: ActionSource.System, companyId: TestCompanyId }
    ])
})

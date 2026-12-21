import { expect, it } from 'vitest'
import {
    EmergencyTrainFunding,
    StationPlacement,
    TrackConstruction,
    TrainPurchase,
    type EighteenXXState
} from '@tabletop/18xx'
import { exampleGame } from '@tabletop/18xx/scenarios'
import { laidTiles } from '@tabletop/18xx/testing'
import {
    TheOldPrinceStationRules,
    TheOldPrinceStockRules,
    TheOldPrinceTileSet,
    TheOldPrinceTrackRules,
    TheOldPrinceTrainFundingRules,
    TheOldPrinceTrainRules
} from './index.js'
import { TheOldPrinceScenarios } from './scenarios/index.js'

function funding(state: EighteenXXState) {
    return new EmergencyTrainFunding(
        state,
        TheOldPrinceTrainFundingRules,
        TheOldPrinceStockRules,
        TheOldPrinceTrainRules
    )
}

it('lets PEIR run without a train, place no station and buy one train an operating round', () => {
    const { state } = exampleGame(TheOldPrinceScenarios, 'trains')
    expect(TheOldPrinceTrainRules.requiresTrain(state, 'PEIR')).toBe(false)

    state.stationStep = { companyId: 'PEIR', placedStationIds: [], completed: false }
    state.stations.push({ id: 'PEIR:extra', companyId: 'PEIR', status: 'available' })
    expect(
        new StationPlacement(state, TheOldPrinceStationRules).evaluate({
            companyId: 'PEIR',
            stationId: 'PEIR:extra',
            position: { locationId: 'K19', nodeId: 'city', slot: 0 }
        }).reason
    ).toContain('No station placement')

    state.trainPurchaseStep = { companyId: 'PEIR', purchasedTrainIds: [] }
    const offer = () =>
        new TrainPurchase(state, TheOldPrinceTrainRules)
            .offers()
            .find((offer) => offer.definitionId === '2H')!.evaluation
    const first = offer().details!
    state.trainPurchaseStep.purchasedTrainIds = [first.trainId]
    expect(offer().reason).toContain('allowance')
})

it('charges $20 for a second yellow lay and allows no third lay or upgrade after a lay', () => {
    const { state } = exampleGame(TheOldPrinceScenarios, 'construction')
    const lay = (locationId: string, color: string) =>
        state.trackStep!.lays.push(
            ...laidTiles(state.tileInventory, TheOldPrinceTileSet, [{ locationId, color }])
        )
    expect(TheOldPrinceTrackRules.allowance(state, 'yellow')).toEqual({ cost: 0 })
    lay('K17', 'yellow')
    expect(TheOldPrinceTrackRules.allowance(state, 'yellow')).toEqual({ cost: 20 })
    expect(TheOldPrinceTrackRules.allowance(state, 'green')).toHaveProperty('reason')
    lay('J16', 'yellow')
    expect(TheOldPrinceTrackRules.allowance(state, 'yellow')).toHaveProperty('reason')

    state.trackStep!.lays = []
    lay('K17', 'green')
    expect(TheOldPrinceTrackRules.allowance(state, 'yellow')).toHaveProperty('reason')
})

it.each([
    { locationId: 'M13', definitionIds: ['the-old-prince:5X', 'the-old-prince:6X'] },
    { locationId: 'V12', definitionIds: ['the-old-prince:5T'] }
])('offers only the labeled yellow tiles at $locationId', ({ locationId, definitionIds }) => {
    const { state } = exampleGame(TheOldPrinceScenarios, 'construction')
    state.phaseId = '2H'
    state.tileInventory = TheOldPrinceTrackRules.tileSet.createInventory()
    const station = state.stations.find(
        (station) => station.companyId === 'ML' && station.status === 'placed'
    )
    if (station?.status !== 'placed') throw new Error('Expected a placed ML station')
    const city = TheOldPrinceTrackRules.map.location(locationId).preprintedTile.nodes[0]
    station.position = { locationId, nodeId: city.id, slot: 0 }
    const choices = new TrackConstruction(state, TheOldPrinceTrackRules).choices(locationId)
    expect(new Set(choices.map((choice) => choice.definitionId))).toEqual(new Set(definitionIds))
})

it('funds a Union Bank railway from its treasury, then Union Bank, then Union Bank’s owner', () => {
    const { state } = exampleGame(TheOldPrinceScenarios, 'funding-chain')
    const union = { kind: 'company', companyId: 'UB' } as const
    const alex = { kind: 'player', playerId: 'alex' } as const
    for (const certificate of state.certificates)
        if (
            certificate.id !== 'ML:president' &&
            certificate.owner.kind === 'company' &&
            certificate.owner.companyId === 'UB'
        ) {
            certificate.owner = { kind: 'bank' }
            certificate.poolId = 'market'
        }
    for (const cash of state.cash)
        if (cash.owner.kind === 'company' && cash.owner.companyId === 'UB') cash.amount = 10
        else if (cash.owner.kind === 'company' && cash.owner.companyId === 'ML') cash.amount = 20
    const purchase = funding(state).purchases()[0]
    expect(funding(state).begin(purchase).contributors).toEqual([union, alex])
    expect(funding(state).preview(purchase)).toMatchObject({
        contributions: [{ owner: union, amount: 10 }],
        choice: { kind: 'sell', owner: alex },
        amountToRaise: purchase.price - 20 - 10 - 10
    })
})

it('issues every treasury share in one block, even above 30%', () => {
    const { state } = exampleGame(TheOldPrinceScenarios, 'funding')
    for (const certificate of state.certificates)
        if (
            certificate.kind === 'share' &&
            certificate.companyId === 'ML' &&
            !certificate.president &&
            certificate.id !== 'ML:share:1'
        ) {
            certificate.owner = { kind: 'company', companyId: 'ML' }
            certificate.poolId = 'treasury:ML'
        }
    const model = funding(state)
    state.trainFunding = model.begin(model.purchases()[0])
    expect(model.next()).toMatchObject({
        kind: 'issue',
        details: { sales: [{ companyId: 'ML', shares: 7 }] }
    })
})

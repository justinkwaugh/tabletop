import { expect, it } from 'vitest'
import { ActionSource } from '@tabletop/common'
import {
    cashOwnedBy,
    evaluateCompanyFlotation,
    evaluateCompanyStart,
    evaluateSharePurchase,
    exceedsStockLimits,
    getCompany,
    placeStockMarker,
    presidentOf,
    privateIncomePayments,
    sharesOwned,
    type EighteenXXState,
    type Owner,
    type StartCompany
} from '@tabletop/18xx'
import { exampleGame, purchase } from '@tabletop/18xx/scenarios'
import { finishTurn } from '@tabletop/18xx/testing'
import {
    TheOldPrinceCharters,
    TheOldPrinceCompanyRules,
    TheOldPrinceMarket,
    TheOldPrinceStockRules,
    TheOldPrinceTrainDepot,
    peirShares
} from './index.js'
import { TheOldPrinceScenarios } from './scenarios/index.js'

const alex = { kind: 'player', playerId: 'alex' } as const
const blair = { kind: 'player', playerId: 'blair' } as const
const casey = { kind: 'player', playerId: 'casey' } as const
const union = { kind: 'company', companyId: 'UB' } as const

function start(
    companyId: string,
    marketSpaceId: string,
    expectedPrice: number,
    buyer: Owner = alex
): StartCompany {
    return {
        id: 'start',
        gameId: 'purchase-example',
        type: 'StartCompany',
        source: ActionSource.User,
        playerId: 'alex',
        buyer,
        companyId,
        marketSpaceId,
        expectedPrice
    }
}

function give(state: EighteenXXState, id: string, owner: Owner, poolId?: string) {
    const certificate = state.certificates.find((certificate) => certificate.id === id)
    if (!certificate) throw new Error(`Missing certificate ${id}`)
    certificate.owner = owner
    if (poolId) certificate.poolId = poolId
    else delete certificate.poolId
}

it('floats onto the PEIR station it replaces and exchanges the PEIR share', () => {
    const { game, engine, state } = exampleGame(TheOldPrinceScenarios, 'flotation')
    expect(state.stations.find((station) => station.id === 'PEIR:A')).toMatchObject({
        status: 'placed',
        position: { locationId: 'D6', nodeId: 'city' }
    })
    const result = engine.executeCanonicalAction({ game, state, action: purchase('A:share:4', 80) })
    const floated = result.updatedState
    expect(getCompany(floated, 'A')).toMatchObject({ funded: true, floated: true })
    expect(floated.certificates.find((certificate) => certificate.id === 'PEIR:share:2')).toBe(
        undefined
    )
    expect(sharesOwned(floated, 'A', alex)).toBe(5)
    expect(peirShares(floated)).toHaveLength(4)
    expect(floated.stations.find((station) => station.id === 'PEIR:A')?.status).toBe('removed')
    expect(floated.stations.find((station) => station.id === 'A:home')).toMatchObject({
        status: 'placed',
        position: { locationId: 'D6', nodeId: 'city', slot: 0 }
    })
    expect(floated.stationReservations.some((reservation) => reservation.companyId === 'A')).toBe(
        false
    )

    let undone = floated
    for (const action of result.processedActions.toReversed())
        undone = engine.undoProcessedAction({ state: undone, action })
    expect(undone).toEqual(state)
})

it('starts a company for Union Bank using its cash before its owner’s', () => {
    const { game, engine, state } = exampleGame(TheOldPrinceScenarios, 'starting')
    const result = engine.executeCanonicalAction({
        game,
        state,
        action: start('A', '3:1', 160, union)
    })
    expect(cashOwnedBy(result.updatedState, union)).toBe(0)
    expect(cashOwnedBy(result.updatedState, alex)).toBe(120)
    expect(presidentOf(result.updatedState, 'A')).toEqual(union)
    expect(result.updatedState.stockRound.companyPurchases).toEqual(['UB'])
    expect(result.updatedState.tranches[1].companyIds).toEqual(['A'])
})

it('refuses to start a started company, PEIR, an unavailable par or one with a player-owned PEIR share', () => {
    const { state } = exampleGame(TheOldPrinceScenarios, 'starting')
    const reason = (action: StartCompany) =>
        evaluateCompanyStart(state, action, TheOldPrinceStockRules, TheOldPrinceCompanyRules).reason
    expect(reason(start('A', '3:1', 160))).toBeUndefined()
    expect(reason(start('ML', '3:1', 160))).toBeDefined()
    expect(reason(start('PEIR', '3:1', 160))).toBeDefined()
    expect(reason(start('A', '1:1', 184))).toBeDefined()
    give(state, 'PEIR:share:2', { kind: 'bank' })
    expect(reason(start('A', '3:1', 160))).toContain('owned by a player')
})

it('offers fewer start prices as the phase advances', () => {
    const { state } = exampleGame(TheOldPrinceScenarios, 'starting')
    for (const [phase, expected] of [
        ['3H', [80, 74, 65, 58]],
        ['5H', [74, 65, 58]],
        ['3+', [65, 58]],
        ['7', [58]]
    ] as const) {
        state.phaseId = phase
        expect(
            TheOldPrinceCompanyRules.startMarketSpaces(state, 'A').map(
                (id) => TheOldPrinceMarket.space(id).price
            )
        ).toEqual(expected)
    }
})

it('counts reserved stock as sold toward flotation', () => {
    const { state } = exampleGame(TheOldPrinceScenarios, 'flotation')
    expect(evaluateCompanyFlotation(state, 'A', TheOldPrinceCompanyRules)).toBeUndefined()
    give(state, 'A:share:4', { kind: 'bank' }, 'reserved')
    expect(evaluateCompanyFlotation(state, 'A', TheOldPrinceCompanyRules)?.payments[0].amount).toBe(
        800
    )
})

it('keeps a forced PEIR ownership excess but allows no further purchase', () => {
    const { game, engine, state } = exampleGame(TheOldPrinceScenarios, 'flotation')
    give(state, 'A:share:2', alex)
    give(state, 'A:share:3', alex)
    const result = engine.executeCanonicalAction({ game, state, action: purchase('A:share:4', 80) })
    expect(sharesOwned(result.updatedState, 'A', alex)).toBe(7)
    expect(exceedsStockLimits(result.updatedState, alex, TheOldPrinceStockRules)).toBe(false)
    let nextTurn = result.updatedState
    for (const playerId of ['blair', 'casey'])
        nextTurn = engine.executeCanonicalAction({
            game,
            state: nextTurn,
            action: finishTurn(game.id, playerId)
        }).updatedState
    expect(nextTurn.activePlayerIds).toEqual(['alex'])
    expect(
        evaluateSharePurchase(
            nextTurn,
            { playerId: 'alex', buyer: alex, certificateId: 'A:share:6' },
            TheOldPrinceStockRules
        ).reason
    ).toContain('ownership limit')
})

it('closes PEIR and the King’s Mail on the final PEIR exchange', () => {
    const { game, engine, state } = exampleGame(TheOldPrinceScenarios, 'flotation')
    state.certificates = state.certificates.filter(
        (certificate) => certificate.companyId !== 'PEIR' || certificate.id === 'PEIR:share:2'
    )
    state.stations = state.stations.map((station) =>
        station.companyId === 'PEIR' && station.id !== 'PEIR:A'
            ? { id: station.id, companyId: station.companyId, status: 'removed' }
            : station
    )
    const peir = { kind: 'company', companyId: 'PEIR' } as const
    const trainIds = ['3H', '7', 'D'].map((definitionId) => {
        const train = TheOldPrinceTrainDepot.nextTrain(state.trainInventory, definitionId)!
        TheOldPrinceTrainDepot.purchase(state.trainInventory, train.id, definitionId, peir)
        return train.id
    })
    const closed = engine.executeCanonicalAction({
        game,
        state,
        action: purchase('A:share:4', 80)
    }).updatedState
    expect(getCompany(closed, 'PEIR').closed).toBe(true)
    expect(peirShares(closed)).toHaveLength(0)
    expect(presidentOf(closed, 'PEIR')).toBeUndefined()
    expect(cashOwnedBy(closed, peir)).toBe(0)
    expect(closed.trainInventory.trains.filter((train) => trainIds.includes(train.id))).toEqual([])
    expect(getCompany(closed, 'KM').closed).toBe(true)
    expect(closed.certificates.find((certificate) => certificate.id === 'KM:charter')).toBe(
        undefined
    )
    expect(
        privateIncomePayments(closed, { charters: TheOldPrinceCharters }).filter(
            (payment) => payment.to.kind === 'company' && payment.to.companyId === 'PEIR'
        )
    ).toEqual([])
})

it('resolves both presidencies when the PEIR exchange changes the largest holdings', () => {
    const { game, engine, state } = exampleGame(TheOldPrinceScenarios, 'starting')
    const company = getCompany(state, 'MS')
    company.started = true
    company.parPrice = 80
    state.tranches[1].companyIds.push('MS')
    placeStockMarker(state.stockMarket, 'MS', '3:1')
    give(state, 'MS:president', alex)
    give(state, 'MS:share:1', blair)
    give(state, 'MS:share:2', blair)
    give(state, 'MS:share:3', casey)
    const floated = engine.executeCanonicalAction({
        game,
        state,
        action: purchase('MS:share:4', 80, union)
    }).updatedState
    expect(sharesOwned(floated, 'MS', blair)).toBe(3)
    expect(presidentOf(floated, 'MS')).toEqual(blair)
    expect(peirShares(floated)).toHaveLength(4)
    expect(presidentOf(floated, 'PEIR')).toEqual(casey)
})

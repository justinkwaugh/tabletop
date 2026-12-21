import { expect, it } from 'vitest'
import { ActionSource, assertExists, type GameAction } from '@tabletop/common'
import {
    TrackConstruction,
    applyPrivateEffects,
    evaluateSharePurchase,
    exceedsStockLimits,
    getCompany,
    presidentOf,
    privateExchangeOffers,
    privateIncomePayments,
    privateOwner,
    privateTrainPurchase,
    sharesOwned,
    trainsOwnedBy,
    type EighteenXXState,
    type PurchaseOfferRequest
} from '@tabletop/18xx'
import { exampleGame } from '@tabletop/18xx/scenarios'
import { Definition } from './definition/gameDefinition.js'
import { TheOldPrinceCharters } from './charters.js'
import { TheOldPrincePrivateRules } from './privateRules.js'
import { TheOldPrinceStockRules } from './stockRules.js'
import { TheOldPrinceTrackRules } from './trackRules.js'
import { TheOldPrinceTrainRules } from './trains.js'
import { TheOldPrinceTransferRules } from './transferRules.js'
import { TheOldPrinceScenarios } from './scenarios/index.js'
import type { TheOldPrinceState } from './state.js'

function action(state: EighteenXXState, type: string, fields: object = {}): GameAction {
    return {
        id: `${type}:${state.actionCount}`,
        gameId: state.gameId,
        source: ActionSource.User,
        type,
        playerId: state.activePlayerIds[0],
        ...fields
    }
}

function construction(state: TheOldPrinceState) {
    return new TrackConstruction(
        Definition.runtime.hydrator.hydrateState(state),
        TheOldPrinceTrackRules
    )
}

function layRequest(state: TheOldPrinceState, locationId: string, definitionId?: string) {
    const details = construction(state)
        .choices(locationId)
        .find((choice) => !definitionId || choice.definitionId === definitionId)
    assertExists(details, `A lay is offered at ${locationId}`)
    const { companyId, rotation, nodeMapping, cost } = details
    return {
        details,
        request: {
            companyId,
            locationId,
            definitionId: details.definitionId,
            rotation,
            nodeMapping,
            expectedCost: cost
        }
    }
}

function giveToPlayer(state: EighteenXXState, certificateId: string, playerId: string) {
    const certificate = state.certificates.find((item) => item.id === certificateId)
    assertExists(certificate, `${certificateId} exists`)
    certificate.owner = { kind: 'player', playerId }
    delete certificate.poolId
}

it('Hunslet buys a train before track finishes and resumes construction', () => {
    const { game, engine, state } = exampleGame(TheOldPrinceScenarios, 'powers')
    const request: PurchaseOfferRequest = {
        companyId: 'ML',
        asset: { kind: 'private', privateCompanyId: 'HS' },
        seller: { kind: 'player', playerId: 'blair' },
        price: 100
    }
    const offered = engine.executeCanonicalAction({
        game,
        state,
        action: action(state, 'OfferPurchase', request)
    }).updatedState
    const bought = engine.executeCanonicalAction({
        game,
        state: offered,
        action: action(offered, 'RespondToPurchaseOffer', {
            offerId: offered.purchaseOffer!.id,
            accept: true
        })
    }).updatedState
    bought.trainInventory.trains = bought.trainInventory.trains.filter(
        (train) => !(train.status === 'depot' && train.definitionId === '4H')
    )
    const details = privateTrainPurchase(
        Definition.runtime.hydrator.hydrateState(bought),
        'ML',
        TheOldPrinceTrainRules
    )
        .offers()
        .find((item) => item.evaluation.details)?.evaluation.details
    assertExists(details, 'Hunslet offers a train')
    const { companyId, trainId, definitionId, price } = details
    const result = engine.executeCanonicalAction({
        game,
        state: bought,
        action: action(bought, 'BuyPrivateTrain', {
            privateCompanyId: 'HS',
            companyId,
            trainId,
            definitionId,
            expectedPrice: price
        })
    }).updatedState
    expect(result.phaseId).toBe('5H')
    expect(result.machineState).toBe('LayingTrack')
    expect(result.trackStep).toEqual(state.trackStep)
    expect(result.trainPurchaseStep).toBeUndefined()
    expect(getCompany(result, 'HS').closed).toBe(true)
})

it('Hunslet resolves compulsory discards before returning to construction', () => {
    const { game, engine, state } = exampleGame(TheOldPrinceScenarios, 'powers')
    state.phaseId = '6H'
    const hunslet = state.certificates.find((item) => item.companyId === 'HS')!
    hunslet.owner = { kind: 'company', companyId: 'ML' }
    const depot = TheOldPrinceTrainRules.depot
    state.trainInventory = depot.createInventory()
    for (const rank of ['5H', '5H', '6H']) {
        const train = depot.nextTrain(state.trainInventory, rank)!
        depot.purchase(state.trainInventory, train.id, rank, { kind: 'company', companyId: 'ML' })
    }
    const ranks = depot.definition.supply.map((entry) => entry.definitionId)
    state.trainInventory.trains = state.trainInventory.trains.filter(
        (train) =>
            !(train.status === 'depot' && ranks.indexOf(train.definitionId) < ranks.indexOf('2+'))
    )
    const train = depot.nextTrain(state.trainInventory, '2+')!
    const bought = engine.executeCanonicalAction({
        game,
        state,
        action: action(state, 'BuyPrivateTrain', {
            privateCompanyId: 'HS',
            companyId: 'ML',
            trainId: train.id,
            definitionId: '2+',
            expectedPrice: 220
        })
    }).updatedState
    expect(bought.machineState).toBe('DiscardingTrains')
    expect(bought.phaseChange?.continuation).toEqual({
        machineState: 'LayingTrack',
        companyId: 'ML'
    })
    const discarded = engine.executeCanonicalAction({
        game,
        state: bought,
        action: action(bought, 'DiscardTrain', {
            companyId: 'ML',
            trainId: trainsOwnedBy(bought, { kind: 'company', companyId: 'ML' })[0].id
        })
    }).updatedState
    expect(discarded.machineState).toBe('LayingTrack')
    expect(discarded.trackStep).toEqual(state.trackStep)
    expect(discarded.trainPurchaseStep).toBeUndefined()
    expect(discarded.phaseChange).toBeUndefined()
})

it('restricts Hunslet’s sale and removes the unused construction tile at 4+', () => {
    const { state } = exampleGame(TheOldPrinceScenarios, 'powers')
    const hydrated = Definition.runtime.hydrator.hydrateState(state)
    const priceRange = (companyId: string, privateCompanyId: string) =>
        TheOldPrinceTransferRules.priceRange(hydrated, companyId, {
            kind: 'private',
            privateCompanyId
        })
    expect(priceRange('PEIR', 'HS')).toBeUndefined()
    expect(priceRange('ML', 'VR')).toBeUndefined()
    expect(priceRange('ML', 'HS')).toEqual({ minimum: 1, maximum: 200 })
    hydrated.phaseId = '3H'
    expect(priceRange('ML', 'HS')).toBeUndefined()
    hydrated.phaseId = '4+'
    applyPrivateEffects(
        hydrated,
        TheOldPrincePrivateRules.phaseEffects(hydrated),
        TheOldPrinceStockRules
    )
    expect(
        TheOldPrinceTrackRules.tileSet.availablePieces(hydrated.tileInventory, '18xx:9')
    ).toEqual([])
    expect(getCompany(hydrated, 'SBC').closed).toBe(true)
})

it.each([true, false])(
    'Vernon River Bridge permission pauses and resumes track construction, accept=%s',
    (accept) => {
        const { game, engine, state } = exampleGame(TheOldPrinceScenarios, 'powers')
        const { details, request } = layRequest(state, 'N18')
        expect(details.consentPlayerId).toBe('casey')
        expect(() =>
            engine.executeCanonicalAction({
                game,
                state,
                action: action(state, 'LayTile', request)
            })
        ).toThrow()
        const pending = engine.executeCanonicalAction({
            game,
            state,
            action: action(state, 'RequestTrackConsent', request)
        }).updatedState
        expect(pending.activePlayerIds).toEqual(['casey'])
        expect(pending.tileInventory).toEqual(state.tileInventory)
        const response = action(pending, 'RespondToTrackConsent', {
            requestId: pending.trackConsent!.id,
            accept
        })
        expect(() =>
            engine.executeCanonicalAction({
                game,
                state: pending,
                action: { ...response, playerId: 'alex' }
            })
        ).toThrow()
        const result = engine.executeCanonicalAction({
            game,
            state: pending,
            action: response
        }).updatedState
        expect(result.trackConsent).toBeUndefined()
        expect(result.activePlayerIds[0]).toBe('alex')
        expect(result.trackStep!.lays).toHaveLength(accept ? 1 : 0)
        expect(result.tileInventory.placements.N18?.definitionId).toBe(
            accept ? request.definitionId : undefined
        )
    }
)

it('lets the Vernon River Bridge owner lay at N18 without asking for permission', () => {
    const { game, engine, state } = exampleGame(TheOldPrinceScenarios, 'powers')
    giveToPlayer(state, 'VR:charter', 'alex')
    const result = engine.executeCanonicalAction({
        game,
        state,
        action: action(state, 'LayTile', layRequest(state, 'N18').request)
    })
    expect(result.processedActions).toHaveLength(1)
    expect(result.updatedState.trackConsent).toBeUndefined()
    expect(result.updatedState.tileInventory.placements.N18).toBeDefined()
})

it('keeps the construction tile owner-specific and leaves a laid one in place at 4+', () => {
    const { game, engine, state } = exampleGame(TheOldPrinceScenarios, 'powers')
    const offersTile9 = (position: TheOldPrinceState) =>
        construction(position)
            .choices('K17')
            .some((choice) => choice.definitionId === '18xx:9')
    expect(offersTile9(state)).toBe(false)
    giveToPlayer(state, 'SBC:charter', 'alex')
    const { details, request } = layRequest(state, 'K17', '18xx:9')
    const laid = engine.executeCanonicalAction({
        game,
        state,
        action: action(state, 'LayTile', request)
    }).updatedState
    expect(laid.trackStep!.lays).toHaveLength(1)
    expect(TheOldPrinceTrackRules.tileSet.availablePieces(laid.tileInventory, '18xx:9')).toEqual([])
    laid.phaseId = '4+'
    applyPrivateEffects(laid, TheOldPrincePrivateRules.phaseEffects(laid), TheOldPrinceStockRules)
    expect(laid.tileInventory.placements.K17?.definitionId).toBe('18xx:9')
    expect(laid.tileInventory.retiredPieceIds).not.toContain(details.placement.pieceId)
})

it('cancels a retained pass with an extra exchange and leaves an ordinary purchase available', () => {
    const { game, engine, state } = exampleGame(TheOldPrinceScenarios, 'privates')
    state.stockRound.passedPlayerIds = ['casey', 'alex', 'blair']
    const result = engine.executeCanonicalAction({
        game,
        state,
        action: action(state, 'ExchangePrivate', {
            privateCompanyId: 'MC',
            certificateId: 'So:share:6'
        })
    }).updatedState
    expect(result.stockRound.passedPlayerIds).toEqual(['casey', 'blair'])
    expect(result.stockRound.turn).toMatchObject({ acted: true, bought: false })
    expect(
        evaluateSharePurchase(
            result,
            {
                playerId: 'alex',
                buyer: { kind: 'player', playerId: 'alex' },
                certificateId: 'ML:share:5'
            },
            TheOldPrinceStockRules
        ).details
    ).toBeDefined()
})

it('exchanges for a reserved share after trading the railway and permits holding more than 60%', () => {
    const { game, engine, state } = exampleGame(TheOldPrinceScenarios, 'privates')
    const owner = { kind: 'player', playerId: 'alex' } as const
    for (const certificate of state.certificates)
        if (
            certificate.kind === 'share' &&
            certificate.companyId === 'So' &&
            certificate.poolId !== 'reserved'
        ) {
            certificate.owner = owner
            delete certificate.poolId
        }
    state.stockRound.turn.bought = true
    state.stockRound.sales.push({ owner, companyId: 'So' })
    const result = engine.executeCanonicalAction({
        game,
        state,
        action: action(state, 'ExchangePrivate', {
            privateCompanyId: 'MC',
            certificateId: 'So:share:6'
        })
    }).updatedState
    expect(sharesOwned(result, 'So', owner)).toBe(8)
    expect(exceedsStockLimits(result, owner, TheOldPrinceStockRules)).toBe(false)
    expect(result.ownershipLimitExemptions).toContainEqual({
        owner,
        companyId: 'So',
        maximumShares: 8
    })
})

it('offers Ice Boats only another started railway’s Bank shares', () => {
    const { game, engine, state } = exampleGame(TheOldPrinceScenarios, 'privates')
    let current = state
    for (let i = 0; i < 3; i++)
        current = engine.executeCanonicalAction({
            game,
            state: current,
            action: action(current, 'FinishStockTurn')
        }).updatedState
    const offers = privateExchangeOffers(
        current,
        'drew',
        TheOldPrincePrivateRules,
        TheOldPrinceStockRules
    ).filter((offer) => offer.privateCompanyId === 'IB')
    expect(offers.length).toBeGreaterThan(0)
    expect(offers.every((offer) => offer.certificateId.startsWith('A:share:'))).toBe(true)
})

it('closes every private but Union Bank at 4+ and exchanges the shortline privates', () => {
    const { state } = exampleGame(TheOldPrinceScenarios, 'private-events')
    for (const [index, playerId] of ['alex', 'alex', 'casey', 'casey', 'drew'].entries())
        giveToPlayer(state, `So:share:${index + 1}`, playerId)
    state.phaseId = '4+'
    const effects = TheOldPrincePrivateRules.phaseEffects(state)
    expect(effects).toContainEqual({ kind: 'close', privateCompanyId: 'KM' })
    expect(effects.filter((effect) => effect.kind === 'exchange')).toHaveLength(3)
    applyPrivateEffects(state, effects, TheOldPrinceStockRules)
    for (const id of ['MC', 'VR', 'SB', 'IB', 'SBC', 'HS', 'MLC', 'SLC', 'KM'])
        expect(getCompany(state, id).closed).toBe(true)
    expect(getCompany(state, 'UB').closed).not.toBe(true)
    expect(presidentOf(state, 'So')).toEqual({ kind: 'player', playerId: 'alex' })
    expect(sharesOwned(state, 'So', { kind: 'player', playerId: 'casey' })).toBe(3)
    expect(state.certificates.find((item) => item.id === 'So:share:8')?.owner).toEqual({
        kind: 'player',
        playerId: 'casey'
    })
})

it('closes a concession when its railway operates, ending its private income', () => {
    const { state } = exampleGame(TheOldPrinceScenarios, 'operations')
    state.companies.push({ id: 'MLC', kind: 'private', privateRevenue: 20 })
    state.certificates.push({
        id: 'MLC:charter',
        companyId: 'MLC',
        kind: 'private',
        owner: { kind: 'player', playerId: 'alex' }
    })
    const concessionIncome = () =>
        privateIncomePayments(state, { charters: TheOldPrinceCharters }).filter(
            (payment) =>
                payment.to.kind === 'player' &&
                payment.to.playerId === 'alex' &&
                payment.amount === 20
        ).length
    const incomeBefore = concessionIncome()
    applyPrivateEffects(
        state,
        TheOldPrincePrivateRules.operationEffects(state, 'ML'),
        TheOldPrinceStockRules
    )
    expect(getCompany(state, 'MLC').closed).toBe(true)
    expect(privateOwner(state, 'MLC')).toBeUndefined()
    expect(concessionIncome()).toBe(incomeBefore - 1)
    expect(TheOldPrincePrivateRules.operationEffects(state, 'ML')).toEqual([])
})

import { expect, it } from 'vitest'
import { ActionSource, type GameAction } from '@tabletop/common'
import { getCompany, privateTrackConstruction, type TrackRequest } from '@tabletop/18xx'
import { exampleGame } from '@tabletop/18xx/scenarios'
import {
    Shikoku1889PrivatePowerRules,
    Shikoku1889TrackRules,
    type Shikoku1889State
} from './index.js'
import { Shikoku1889Scenarios } from './scenarios/index.js'

const hydrate = (state: Shikoku1889State) =>
    Shikoku1889Scenarios.runtime.hydrator.hydrateState(state)

function action(state: Shikoku1889State, type: string, fields: object = {}): GameAction {
    return {
        id: `${type}:${state.actionCount}`,
        gameId: state.gameId,
        source: ActionSource.User,
        type,
        playerId: state.activePlayerIds[0],
        ...fields
    }
}

// Lays a private's tile at the location using its first legal choice.
function privateLay(
    state: Shikoku1889State,
    privateCompanyId: string,
    playerId: string,
    locationId: string,
    type = 'LayPrivateTile'
) {
    const hydrated = hydrate(state)
    const terms = Shikoku1889PrivatePowerRules.trackTerms(hydrated, privateCompanyId, playerId)!
    const { companyId, definitionId, rotation, nodeMapping, cost } = privateTrackConstruction(
        hydrated,
        terms,
        Shikoku1889TrackRules
    ).choices(locationId)[0]
    const lay = action(state, type, {
        playerId,
        privateCompanyId,
        companyId,
        locationId,
        definitionId,
        rotation,
        nodeMapping,
        expectedCost: cost,
        ...(type === 'LayPrivateTileOutOfTurn'
            ? { outOfTurn: true, sequenced: true, index: state.actionCount }
            : {})
    })
    return { ...lay, definitionId, rotation }
}

// Casey owns Mitsubishi Ferry, whose port goes on B11.
const portLay = (state: Shikoku1889State, type?: string) =>
    privateLay(state, 'MF', 'casey', 'B11', type)

function requestWindow(state: Shikoku1889State, requested = true) {
    return action(state, 'SetPrivatePowerRequest', {
        playerId: 'casey',
        outOfTurn: true,
        supersedable: true,
        requested
    })
}

it('gives Ehime’s seller one optional extra lay on C4, then resumes the buyer’s construction', () => {
    // Blair’s Iyo is laying track; Alex sells it Ehime Railroad.
    const { game, engine, state } = exampleGame(Shikoku1889Scenarios, 'powers')
    const offered = engine.executeCanonicalAction({
        game,
        state,
        action: action(state, 'OfferPurchase', {
            companyId: 'IR',
            asset: { kind: 'private', privateCompanyId: 'ER' },
            seller: { kind: 'player', playerId: 'alex' },
            price: 80
        })
    }).updatedState
    const bought = engine.executeCanonicalAction({
        game,
        state: offered,
        action: action(offered, 'RespondToPurchaseOffer', {
            offerId: offered.purchaseOffer!.id,
            accept: true
        })
    }).updatedState
    expect(bought.privateTrackLay).toEqual({ privateCompanyId: 'ER', playerId: 'alex' })
    expect(bought.activePlayerIds).toEqual(['alex'])

    const lay = privateLay(bought, 'ER', 'alex', 'C4')
    const laid = engine.executeCanonicalAction({ game, state: bought, action: lay }).updatedState
    const declined = engine.executeCanonicalAction({
        game,
        state: bought,
        action: action(bought, 'DeclinePrivateTile', { privateCompanyId: 'ER' })
    }).updatedState
    expect(laid.tileInventory.placements.C4).toMatchObject({
        definitionId: lay.definitionId,
        rotation: lay.rotation
    })
    expect(declined.tileInventory).toEqual(state.tileInventory)
    for (const resolved of [laid, declined]) {
        expect(resolved.privateTrackLay).toBeUndefined()
        expect(resolved.usedPrivatePowerIds).toContain('ER')
        expect(resolved.trackStep).toEqual(state.trackStep)
        expect(resolved.activePlayerIds).toEqual(['blair'])
    }
})

it('lets Mitsubishi lay its port once off-turn in a stock round, but not during a rival’s operation', () => {
    const { game, engine, state } = exampleGame(Shikoku1889Scenarios, 'privates')
    expect(state.activePlayerIds).not.toContain('casey')
    expect(() => engine.executeCanonicalAction({ game, state, action: portLay(state) })).toThrow()
    const requested = engine.executeCanonicalAction({
        game,
        state,
        action: requestWindow(state)
    }).updatedState
    const laid = engine.executeCanonicalAction({
        game,
        state: requested,
        action: portLay(requested, 'LayPrivateTileOutOfTurn')
    }).updatedState
    expect(laid.usedPrivatePowerIds).toContain('MF')
    expect(laid.privatePowerRequests).toBeUndefined()
    expect(laid.stockRound).toEqual(state.stockRound)
    expect(laid.activePlayerIds).toEqual(state.activePlayerIds)
    expect(getCompany(laid, 'MF').closed).not.toBe(true)
    expect(Shikoku1889PrivatePowerRules.trackTerms(hydrate(laid), 'MF', 'casey')).toBeUndefined()

    const rival = exampleGame(Shikoku1889Scenarios, 'transfers')
    expect(
        Shikoku1889PrivatePowerRules.trackTerms(hydrate(rival.state), 'MF', 'casey')
    ).toBeUndefined()
    expect(engine.getValidActionTypesForPlayer(rival.game, rival.state, 'casey')).toEqual([
        'SetPrivatePowerRequest'
    ])
})

it('opens a Mitsubishi window before a rival company only on request, and the window ends it', () => {
    // Blair’s Iyo is finishing its turn; Awa operates next.
    const { game, engine, state } = exampleGame(Shikoku1889Scenarios, 'transfers')
    const finish = (from: Shikoku1889State) =>
        engine.executeCanonicalAction({
            game,
            state: from,
            action: action(from, 'FinishOperatingTurn', { companyId: 'IR' })
        }).updatedState
    const unrequested = finish(state)
    expect(unrequested.privatePowerWindow).toBeUndefined()
    expect(unrequested.trackStep?.companyId).toBe('AR')

    const pending = finish(
        engine.executeCanonicalAction({ game, state, action: requestWindow(state) }).updatedState
    )
    expect(pending.privatePowerWindow).toEqual({ companyId: 'AR', passedPlayerIds: [] })
    expect(pending.activePlayerIds).toEqual(['casey'])
    for (const use of [true, false]) {
        const choice = use
            ? portLay(pending)
            : action(pending, 'ContinueOperatingRound', { companyId: 'AR' })
        const resolved = engine.executeCanonicalAction({
            game,
            state: pending,
            action: choice
        }).updatedState
        expect(resolved.privatePowerWindow).toBeUndefined()
        expect(resolved.privatePowerRequests).toBeUndefined()
        expect(resolved.trackStep?.companyId).toBe('AR')
        expect(resolved.usedPrivatePowerIds.includes('MF')).toBe(use)
    }
})

it('cancels a Mitsubishi request, and drops it when the private has closed', () => {
    const { game, engine, state } = exampleGame(Shikoku1889Scenarios, 'transfers')
    const requested = engine.executeCanonicalAction({
        game,
        state,
        action: requestWindow(state)
    }).updatedState
    expect(requested.privatePowerRequests).toEqual(['casey'])
    const cancelled = engine.executeCanonicalAction({
        game,
        state: requested,
        action: requestWindow(requested, false)
    }).updatedState
    expect(cancelled.privatePowerRequests).toBeUndefined()

    getCompany(requested, 'MF').closed = true
    const result = engine.executeCanonicalAction({
        game,
        state: requested,
        action: action(requested, 'FinishOperatingTurn', { companyId: 'IR' })
    })
    expect(result.processedActions).toContainEqual(
        expect.objectContaining({
            type: 'DropPrivatePowerRequest',
            requesterId: 'casey',
            reason: 'private-closed'
        })
    )
    expect(result.updatedState.privatePowerRequests).toBeUndefined()
    expect(result.updatedState.privatePowerWindow).toBeUndefined()
})

it('keeps the port tile for Mitsubishi’s lay', () => {
    const { state } = exampleGame(Shikoku1889Scenarios, 'construction')
    const port: TrackRequest = {
        companyId: 'IR',
        locationId: 'B11',
        definitionId: '18xx:437',
        rotation: 0,
        nodeMapping: {}
    }
    expect(Shikoku1889TrackRules.restriction(state, port)).toContain('Mitsubishi')
})

it('waives mountain-only terrain for Sumitomo’s owning railway, but not river and mountain', () => {
    const { state } = exampleGame(Shikoku1889Scenarios, 'powers')
    const hydrated = hydrate(state)
    hydrated.certificates.find((item) => item.companyId === 'SRR')!.owner = {
        kind: 'company',
        companyId: 'IR'
    }
    const mountains = Shikoku1889TrackRules.map.definition.locations.filter((item) =>
        item.terrain?.kinds.includes('mountain')
    )
    for (const location of mountains) {
        const request = {
            companyId: 'IR',
            locationId: location.id,
            definitionId: '18xx:7',
            rotation: 0,
            nodeMapping: {}
        } as const
        expect(Shikoku1889TrackRules.terrainCost!(hydrated, request, 80)).toBe(
            location.terrain!.kinds.includes('water') ? 80 : 0
        )
        expect(
            Shikoku1889TrackRules.terrainCost!(hydrated, { ...request, companyId: 'AR' }, 80)
        ).toBe(80)
    }
    getCompany(hydrated, 'SRR').closed = true
    expect(
        Shikoku1889TrackRules.terrainCost!(
            hydrated,
            {
                companyId: 'IR',
                locationId: 'D7',
                definitionId: '18xx:7',
                rotation: 0,
                nodeMapping: {}
            },
            80
        )
    ).toBe(80)
})

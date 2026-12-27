import { expect, it } from 'vitest'
import { ActionSource } from '@tabletop/common'
import type {
    EighteenXXState,
    RequestTrackConsent,
    RespondToTrackConsent,
    TrackConsent
} from '@tabletop/18xx'
import { historyStateFixture } from '../table/history.fixture.js'
import { trackConsentDecline } from './trackConsentNotice.js'

const lay = { companyId: 'R', locationId: 'H12', definitionId: 'tile', rotation: 0 as const }
const consent: TrackConsent = {
    id: 'request',
    playerId: 'alex',
    details: {
        ...lay,
        nodeMapping: {},
        placement: { pieceId: 'tile/1', definitionId: 'tile', rotation: 0 },
        cost: 0,
        consentPlayerId: 'blake',
        terrainCost: 0,
        allowanceCost: 0,
        movedStations: []
    }
}
const request: RequestTrackConsent = {
    id: 'request',
    gameId: 'history',
    source: ActionSource.User,
    playerId: 'alex',
    type: 'RequestTrackConsent',
    ...lay,
    nodeMapping: {},
    expectedCost: 0
}

function response(accepted: boolean): RespondToTrackConsent {
    return {
        id: 'response',
        gameId: 'history',
        source: ActionSource.User,
        playerId: 'blake',
        type: 'RespondToTrackConsent',
        requestId: 'request',
        accept: accepted,
        metadata: { request: consent, accepted }
    }
}

function layingTrack(actionCount: number): EighteenXXState {
    return {
        ...historyStateFixture(),
        machineState: 'LayingTrack',
        actionCount,
        trackStep: { companyId: 'R', lays: [], completed: false }
    }
}

it('finds the refusal the laying company is back to building after', () => {
    const declined = response(false)
    expect(trackConsentDecline([request, declined], layingTrack(2))).toBe(declined)
    expect(trackConsentDecline([request, response(true)], layingTrack(2))).toBeUndefined()
})

it('finds no refusal once the company has moved on from it, or before it was given', () => {
    const actions = [request, response(false)]
    expect(
        trackConsentDecline(actions, { ...layingTrack(2), trackConsent: consent })
    ).toBeUndefined()
    expect(
        trackConsentDecline(actions, { ...layingTrack(2), machineState: 'BuyingTrains' })
    ).toBeUndefined()
    expect(trackConsentDecline([...actions, request], layingTrack(3))).toBeUndefined()
    expect(trackConsentDecline(actions, layingTrack(1))).toBeUndefined()
    expect(
        trackConsentDecline(actions, {
            ...layingTrack(2),
            trackStep: { companyId: 'S', lays: [], completed: false }
        })
    ).toBeUndefined()
})

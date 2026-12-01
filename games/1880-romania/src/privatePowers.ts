import { ActionSource, assert, type HydratedAction } from '@tabletop/common'
import {
    RailwayMapState,
    closePrivate,
    controllingOwner,
    getCompany,
    grantPermits,
    locationMarkers,
    nextOperatingCompany,
    privateOwner,
    settleCashPayments,
    stepAction,
    titleAction,
    trainPrivate,
    trainPrivateDecision,
    TrainPrivatePhaseChanges,
    type PhaseChanges,
    type PhaseRules,
    type PrivatePowerRules,
    type StepAction,
    type TrainMarker,
    type TrainPrivate,
    type TrainRules
} from '@tabletop/18xx'
import * as Type from 'typebox'
import { P1Id, P4Id, P5Id, P6Id, P7Id } from './companies.js'
import { DanubeHarborIds, MapRomania } from './map.js'
import { requireStateRomania, type HydratedStateRomania } from './state.js'
import { MajorIdsRomania, PermitCompaniesRomania } from './stock.js'
import { TileSetRomania } from './tiles.js'
import { TrainMarkerRomania, TrainRulesRomania } from './trainRules.js'
import { PhasesRomania, TenderId, TenderTrainId, TrainDepotRomania } from './trains.js'

const Id = Type.String({ minLength: 1 })

/** The states in which a private's owner may use its power "at any time": their own turns. */
const PowerStates: readonly string[] = [
    'StockRound',
    'LayingTrack',
    'PlacingStation',
    'RunningTrains',
    'BuyingTrains'
]

/** The open private's owner, when a player holds it. */
export function privatePlayer(state: HydratedStateRomania, privateId: string): string | undefined {
    if (getCompany(state, privateId).closed) return undefined
    const owner = privateOwner(state, privateId)
    return owner?.kind === 'player' ? owner.playerId : undefined
}

/** The floated share companies a player directs, which may receive a private's power. */
export function directedCompanies(state: HydratedStateRomania, playerId: string): string[] {
    return MajorIdsRomania.filter((companyId) => {
        const company = getCompany(state, companyId)
        return (
            company.floated &&
            !company.closed &&
            controllingOwner(state, companyId)?.playerId === playerId
        )
    })
}

/**
 * Whether the private's owner may use it now: in their own stock turn, or in an operating step of
 * one of their companies (§II.3.1).
 */
function powerTurn(state: HydratedStateRomania, privateId: string, playerId: string): boolean {
    if (privatePlayer(state, privateId) !== playerId) return false
    if (!state.activePlayerIds.includes(playerId) || !PowerStates.includes(state.machineState))
        return false
    if (state.machineState === 'StockRound') return !state.stockRound.completed
    const companyId = nextOperatingCompany(state)
    return !!companyId && controllingOwner(state, companyId)?.playerId === playerId
}

// P1, the Banater Montanbahn: closed for Ł20 to its owner or Ł40 to one of their companies.

export const BanaterPlayerAmount = 20
export const BanaterCompanyAmount = 40

/** Where P1's owner may send its money now: themselves, then each of their companies. */
export function banaterRecipients(state: HydratedStateRomania, playerId: string): string[] {
    if (!powerTurn(state, P1Id, playerId)) return []
    return [playerId, ...directedCompanies(state, playerId)]
}

const CloseBanaterAction = titleAction('CloseBanater', {
    /** The owner's player id, or one of their share companies. */
    recipientId: Id,
    metadata: Type.Optional(
        Type.Object({ amount: Type.Integer({ minimum: 1 }) }, { additionalProperties: false })
    )
})
export const CloseBanater = CloseBanaterAction.schema
export type CloseBanater = Type.Static<typeof CloseBanater>
export const isCloseBanater = CloseBanaterAction.is

/** P1's owner closes it: Ł20 from the bank to them, or Ł40 to one of their companies (§II.3.1). */
export class HydratedCloseBanater extends CloseBanaterAction.Base {
    declare playerId: string
    declare recipientId: string
    declare metadata?: { amount: number }
    isValid(state: HydratedStateRomania): boolean {
        return (
            this.source === ActionSource.User &&
            banaterRecipients(state, this.playerId).includes(this.recipientId)
        )
    }
    apply(state: HydratedStateRomania): void {
        assert(this.isValid(state), 'P1 cannot be closed so')
        const toPlayer = this.recipientId === this.playerId
        const amount = toPlayer ? BanaterPlayerAmount : BanaterCompanyAmount
        settleCashPayments(state, [
            {
                from: { kind: 'bank' },
                to: toPlayer
                    ? { kind: 'player', playerId: this.playerId }
                    : { kind: 'company', companyId: this.recipientId },
                amount
            }
        ])
        closePrivate(state, P1Id)
        this.metadata = { amount }
    }
}

export const CloseBanaterStep: StepAction<HydratedStateRomania> = stepAction(
    CloseBanaterAction.type,
    (action: HydratedAction): action is HydratedCloseBanater =>
        action instanceof HydratedCloseBanater,
    (state, playerId) => banaterRecipients(state, playerId).length > 0
)

// P5, REMAR: its +1 tender, assigned for good to a share company.

/** The companies P5's owner may give its tender to now. */
export function tenderCompanies(state: HydratedStateRomania, playerId: string): string[] {
    if (state.tenderCompanyId || !powerTurn(state, P5Id, playerId)) return []
    return directedCompanies(state, playerId)
}

const AssignTenderAction = titleAction('AssignTender', { companyId: Id })
export const AssignTender = AssignTenderAction.schema
export type AssignTender = Type.Static<typeof AssignTender>
export const isAssignTender = AssignTenderAction.is

/**
 * P5's owner gives its tender to one of their share companies, where it stays to the end, never
 * rusting and counting toward no limit (§II.3.1).
 */
export class HydratedAssignTender extends AssignTenderAction.Base {
    declare playerId: string
    declare companyId: string
    isValid(state: HydratedStateRomania): boolean {
        return (
            this.source === ActionSource.User &&
            tenderCompanies(state, this.playerId).includes(this.companyId)
        )
    }
    apply(state: HydratedStateRomania): void {
        assert(this.isValid(state), 'The tender cannot be assigned here')
        state.trainInventory.trains.push({
            id: TenderTrainId,
            definitionId: TenderId,
            status: 'owned',
            owner: { kind: 'company', companyId: this.companyId }
        })
        state.tenderCompanyId = this.companyId
    }
}

export const AssignTenderStep: StepAction<HydratedStateRomania> = stepAction(
    AssignTenderAction.type,
    (action: HydratedAction): action is HydratedAssignTender =>
        action instanceof HydratedAssignTender,
    (state, playerId) => tenderCompanies(state, playerId).length > 0
)

// P6, Malaxa: exchanged for a building permit of two consecutive phases.

export const MalaxaPermits = ['AB', 'BC', 'CD'] as const

/** The companies P6's owner may give its permit to now. */
export function malaxaCompanies(state: HydratedStateRomania, playerId: string): string[] {
    return powerTurn(state, P6Id, playerId) ? directedCompanies(state, playerId) : []
}

const ExchangeMalaxaAction = titleAction('ExchangeMalaxa', {
    companyId: Id,
    permits: Type.Union([Type.Literal('AB'), Type.Literal('BC'), Type.Literal('CD')]),
    metadata: Type.Optional(
        Type.Object(
            { permits: Type.String({ pattern: '^A?B?C?D?$', minLength: 1 }) },
            { additionalProperties: false }
        )
    )
})
export const ExchangeMalaxa = ExchangeMalaxaAction.schema
export type ExchangeMalaxa = Type.Static<typeof ExchangeMalaxa>
export const isExchangeMalaxa = ExchangeMalaxaAction.is

/**
 * P6's owner exchanges it for building rights in two consecutive phases, added at once to one of
 * their share companies; P6 then leaves play (§II.3.1).
 */
export class HydratedExchangeMalaxa extends ExchangeMalaxaAction.Base {
    declare playerId: string
    declare companyId: string
    declare permits: string
    declare metadata?: { permits: string }
    isValid(state: HydratedStateRomania): boolean {
        return (
            this.source === ActionSource.User &&
            (MalaxaPermits as readonly string[]).includes(this.permits) &&
            malaxaCompanies(state, this.playerId).includes(this.companyId)
        )
    }
    apply(state: HydratedStateRomania): void {
        assert(this.isValid(state), 'Malaxa cannot be exchanged so')
        const permits = grantPermits(state, this.companyId, this.permits)
        closePrivate(state, P6Id)
        this.metadata = { permits }
    }
}

export const ExchangeMalaxaStep: StepAction<HydratedStateRomania> = stepAction(
    ExchangeMalaxaAction.type,
    (action: HydratedAction): action is HydratedExchangeMalaxa =>
        action instanceof HydratedExchangeMalaxa,
    (state, playerId) => malaxaCompanies(state, playerId).length > 0
)

// P4, the Danube and Black Sea Railway: its +10 token on a Danube harbor.

export const DanubeMarkerKind = 'danube-port'
export const DanubeBonus = 10

/** The stop P4's token stands on, once laid. */
export function danubePort(
    state: HydratedStateRomania
): { locationId: string; nodeId: string } | undefined {
    const [marker] = locationMarkers(state, { privateCompanyId: P4Id })
    return marker?.nodeId ? { locationId: marker.locationId, nodeId: marker.nodeId } : undefined
}

/**
 * The stops of the Danube harbors: a city or town; on a hex of two, the token goes on one of them
 * (Lonny, BGG 2026-11-09).
 */
export function harborStops(state: HydratedStateRomania): { locationId: string; nodeId: string }[] {
    const mapState = new RailwayMapState(MapRomania, TileSetRomania, state.tileInventory)
    // Only the harbors the game's board prints (§XI).
    return DanubeHarborIds.filter((locationId) => mapState.inPlay(locationId)).flatMap(
        (locationId) =>
            mapState
                .tile(locationId)
                .face.nodes.filter((node) => node.kind === 'city' || node.kind === 'town')
                .map((node) => ({ locationId, nodeId: node.id }))
    )
}

export const PrivatePowerRulesRomania: PrivatePowerRules = {
    trackTerms: () => undefined,
    earlyTrainCompany: () => undefined,
    // P4's owner lays its token in one of their turns, once (§II.3.1).
    markerTerms(stateObject, privateCompanyId, playerId) {
        const state = requireStateRomania(stateObject)
        if (privateCompanyId !== P4Id || danubePort(state)) return undefined
        if (!powerTurn(state, P4Id, playerId)) return undefined
        const stops = harborStops(state)
        return {
            kind: DanubeMarkerKind,
            locationIds: [...new Set(stops.map((stop) => stop.locationId))],
            stops
        }
    }
}

// P7, Electroputere S.A.

/**
 * With the first 3+3-train, bought or exported, Electroputere is exchanged for another, which its
 * owner gives at once to one of their share companies; a company then over its limit gives up the
 * trains its director chooses. An owner without a company loses the train (§II.3.1; Lonny, BGG
 * 2026-10-23: one of the five 3+3-trains).
 */
export const Electroputere: TrainPrivate<HydratedStateRomania> = trainPrivate<HydratedStateRomania>(
    {
        privateId: P7Id,
        forcedPhaseId: 'B2',
        depot: TrainDepotRomania,
        phases: PhasesRomania,
        get majorIds(): readonly string[] {
            return MajorIdsRomania
        },
        get trainRules(): TrainRules {
            return TrainRulesRomania
        },
        get trainMarker(): TrainMarker<HydratedStateRomania> {
            return TrainMarkerRomania
        },
        phaseRules: (): Pick<PhaseRules, 'activePlayers' | 'decisionState'> => PhaseDecisionRomania,
        voluntarySteps: [],
        forcedRoom: 'discard-after'
    }
)

/** Electroputere's owner's choice of company waits before the phase's discards. */
export const PhaseDecisionRomania: Pick<PhaseRules, 'decisionState'> = {
    decisionState: (state) => trainPrivateDecision(requireStateRomania(state))
}

/**
 * The first 3-train puts every company's reserved shares on sale and pays the second half of its
 * capital to each with half its shares sold (§VI.7, §VII.3.11); the first 3+3-train forces
 * Electroputere's exchange.
 */
export const PhaseChangesRomania: PhaseChanges = {
    schema: TrainPrivatePhaseChanges,
    apply(stateObject, event) {
        const state = requireStateRomania(stateObject)
        if (event.toPhaseId === 'B1') {
            PermitCompaniesRomania.releaseReservedShares(state)
            for (const companyId of MajorIdsRomania)
                PermitCompaniesRomania.receiveSecondCapital(state, companyId)
        }
        return Electroputere.applyPhaseChange(state, event)
    }
}

export const PrivateActionsRomania = [
    CloseBanaterAction.define((action) => new HydratedCloseBanater(action)),
    AssignTenderAction.define((action) => new HydratedAssignTender(action)),
    ExchangeMalaxaAction.define((action) => new HydratedExchangeMalaxa(action)),
    ...Electroputere.actions
]

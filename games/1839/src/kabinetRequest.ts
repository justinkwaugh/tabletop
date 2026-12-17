import {
    controllingOwner,
    getCompany,
    stepAction,
    systemEvent,
    titleAction,
    type ActionDefinition,
    type EveryStateActions,
    type StepAction
} from '@tabletop/18xx'
import { ActionSource, assert, type HydratedAction } from '@tabletop/common'
import * as Type from 'typebox'
import { isPublicCompany } from './companies.js'
import { KabinetId } from './ids.js'
import type { HydratedState1839 } from './state.js'
import { kabinetOwnerId, kabinetStations, stationStepOpen } from './stations.js'
import { phaseAtLeast } from './trains.js'

const Id = Type.String({ minLength: 1 })

/** Whether the player may ask to act in this company's station step. */
export function kabinetRequestable(
    state: HydratedState1839,
    playerId: string,
    companyId: string
): boolean {
    const company = state.companies.find(({ id }) => id === companyId)
    const director = controllingOwner(state, companyId)?.playerId
    return (
        kabinetOwnerId(state) === playerId &&
        phaseAtLeast(state, 'blue') &&
        isPublicCompany(companyId) &&
        !!company &&
        !company.closed &&
        !!director &&
        director !== playerId
    )
}

/** The companies whose station steps the player may ask to act in. */
export function kabinetRequestCompanyIds(state: HydratedState1839, playerId: string): string[] {
    return state.companies
        .map(({ id }) => id)
        .filter((companyId) => kabinetRequestable(state, playerId, companyId))
}

const RequestKabinetAction = titleAction('RequestKabinet', {
    outOfTurn: Type.Literal(true),
    supersedable: Type.Literal(true),
    /** The company to pause for; none withdraws the request. */
    companyId: Type.Optional(Id)
})
export const RequestKabinet = RequestKabinetAction.schema
export type RequestKabinet = Type.Static<typeof RequestKabinet>
export const isRequestKabinet = RequestKabinetAction.is

/**
 * The Kabinet-Rochussen's owner asks ahead to act in a company's next station step, or withdraws:
 * play pauses for them once as that step starts, to move a station or pass (§14.2.3.2.1).
 */
export class HydratedRequestKabinet extends RequestKabinetAction.Base implements RequestKabinet {
    declare type: 'RequestKabinet'
    declare playerId: string
    declare outOfTurn: true
    declare supersedable: true
    declare companyId?: string
    isValid(state: HydratedState1839): boolean {
        if (this.source !== ActionSource.User) return false
        const standing = state.kabinetRequest
        if (!this.companyId) return standing?.playerId === this.playerId
        return (
            standing?.companyId !== this.companyId &&
            kabinetRequestable(state, this.playerId, this.companyId)
        )
    }
    apply(state: HydratedState1839): void {
        assert(this.isValid(state), 'Only the Kabinet-Rochussen’s owner asks to move a station')
        if (this.companyId)
            state.kabinetRequest = { playerId: this.playerId, companyId: this.companyId }
        else delete state.kabinetRequest
    }
}

/** Whether play is paused for the Kabinet-Rochussen's owner in the station step. */
export function kabinetPaused(state: HydratedState1839): boolean {
    const request = state.kabinetRequest
    return (
        !!request &&
        state.machineState === 'PlacingStation' &&
        state.stationStep?.companyId === request.companyId &&
        state.activePlayerIds.length === 1 &&
        state.activePlayerIds[0] === request.playerId
    )
}

/** Ends the request, giving the station step back to the company's director. */
function endRequest(state: HydratedState1839): void {
    const companyId = state.kabinetRequest?.companyId
    delete state.kabinetRequest
    const director = companyId ? controllingOwner(state, companyId) : undefined
    if (director && state.stationStep?.companyId === companyId)
        state.activePlayerIds = [director.playerId]
}

const PassKabinetAction = titleAction('PassKabinet', { companyId: Id })
export const PassKabinet = PassKabinetAction.schema
export type PassKabinet = Type.Static<typeof PassKabinet>
export const isPassKabinet = PassKabinetAction.is

/** The Kabinet-Rochussen's owner moves nothing where play paused for them. */
export class HydratedPassKabinet extends PassKabinetAction.Base implements PassKabinet {
    declare type: 'PassKabinet'
    declare playerId: string
    declare companyId: string
    isValid(state: HydratedState1839): boolean {
        return (
            this.source === ActionSource.User &&
            kabinetPaused(state) &&
            state.kabinetRequest?.playerId === this.playerId &&
            state.kabinetRequest.companyId === this.companyId
        )
    }
    apply(state: HydratedState1839): void {
        assert(this.isValid(state), 'Only the player paused for passes the Kabinet-Rochussen')
        endRequest(state)
    }
}

export const KabinetRequestDropReason = Type.Union([
    Type.Literal('no-legal-use'),
    Type.Literal('private-closed'),
    Type.Literal('owner-changed'),
    Type.Literal('directs-company')
])
export type KabinetRequestDropReason = Type.Static<typeof KabinetRequestDropReason>

const DropKabinetRequestAction = systemEvent('DropKabinetRequest', {
    requesterId: Id,
    companyId: Id,
    reason: KabinetRequestDropReason
})
export const DropKabinetRequest = DropKabinetRequestAction.schema
export type DropKabinetRequest = Type.Static<typeof DropKabinetRequest>
export const isDropKabinetRequest = DropKabinetRequestAction.is

/** A request ends unused where its company's station step comes and the owner cannot act. */
export class HydratedDropKabinetRequest
    extends DropKabinetRequestAction.Base
    implements DropKabinetRequest
{
    declare type: 'DropKabinetRequest'
    declare requesterId: string
    declare companyId: string
    declare reason: KabinetRequestDropReason
    isValid(state: HydratedState1839): boolean {
        return (
            this.source === ActionSource.System &&
            state.kabinetRequest?.playerId === this.requesterId &&
            state.kabinetRequest.companyId === this.companyId
        )
    }
    apply(state: HydratedState1839): void {
        assert(this.isValid(state), 'Only a standing Kabinet-Rochussen request is dropped')
        endRequest(state)
    }
}

/** Why a request for this station step ends unused, if it does. */
function dropReason(
    state: HydratedState1839,
    request: { playerId: string; companyId: string }
): KabinetRequestDropReason | undefined {
    if (getCompany(state, KabinetId).closed) return 'private-closed'
    if (kabinetOwnerId(state) !== request.playerId) return 'owner-changed'
    if (controllingOwner(state, request.companyId)?.playerId === request.playerId)
        return 'directs-company'
    return kabinetStations(state, request.companyId).length ? undefined : 'no-legal-use'
}

/**
 * Where a request's company is in its station step with nothing yet placed, swapped or moved,
 * play pauses for the owner, or the request ends unused: the drop to add, if it does. A request
 * made once the step's station is used waits for the company's next step.
 */
export function pauseForKabinet(
    state: HydratedState1839
): Pick<DropKabinetRequest, 'requesterId' | 'companyId' | 'reason'> | undefined {
    const request = state.kabinetRequest
    if (!request || !stationStepOpen(state, request.companyId)) return undefined
    if (state.stationProposal || state.stationReturns) return undefined
    const reason = dropReason(state, request)
    if (reason) return { requesterId: request.playerId, companyId: request.companyId, reason }
    state.activePlayerIds = [request.playerId]
    return undefined
}

/** Whether the request holds this station step open for the owner to act in. */
export function kabinetRequestHolds(state: HydratedState1839, companyId: string): boolean {
    const request = state.kabinetRequest
    return !!request && request.companyId === companyId && !dropReason(state, request)
}

/** The request ends with the player leaving the game, or the company it names. */
export function dropKabinetRequestOf(
    state: HydratedState1839,
    playerId: string,
    gone: (companyId: string) => boolean
): void {
    const request = state.kabinetRequest
    if (!request || (request.playerId !== playerId && !gone(request.companyId))) return
    const paused = kabinetPaused(state)
    delete state.kabinetRequest
    const director = controllingOwner(state, request.companyId)?.playerId
    if (paused && director && !gone(request.companyId)) state.activePlayerIds = [director]
}

function isHydratedPass(action: HydratedAction): action is HydratedPassKabinet {
    return action instanceof HydratedPassKabinet
}
export const KabinetPassStep: StepAction<HydratedState1839> = stepAction(
    'PassKabinet',
    isHydratedPass,
    (state, playerId) => kabinetPaused(state) && state.kabinetRequest?.playerId === playerId
)

/** The request's Action in every state: to make, change or withdraw it. */
export function kabinetRequestTypes(state: HydratedState1839, playerId: string): string[] {
    return state.kabinetRequest?.playerId === playerId ||
        kabinetRequestCompanyIds(state, playerId).length
        ? ['RequestKabinet']
        : []
}

export const KabinetRequestActions1839: ActionDefinition[] = [
    RequestKabinetAction.define((action) => new HydratedRequestKabinet(action)),
    PassKabinetAction.define((action) => new HydratedPassKabinet(action)),
    DropKabinetRequestAction.define((action) => new HydratedDropKabinetRequest(action))
]

/** The request may be made, changed or withdrawn in every state, in turn or not. */
export const KabinetRequestEveryState: EveryStateActions<HydratedState1839> = {
    owns: (action) => action instanceof HydratedRequestKabinet,
    isValid: (action, state) => action instanceof HydratedRequestKabinet && action.isValid(state),
    types: kabinetRequestTypes,
    next: (_action, _state, machineState) => machineState
}

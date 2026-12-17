import {
    CompanyClosure,
    closePrivate,
    closeShareCompany,
    controllingOwner,
    getCompany,
    systemEvent,
    titleAction,
    trainsOwnedBy,
    type ActionDefinition
} from '@tabletop/18xx'
import { ActionSource, assert, assertExists, type HydratedAction } from '@tabletop/common'
import * as Type from 'typebox'
import { BrownPrivateIds, SharesPerCompany1839, isLocal } from './companies.js'
import { addGovernmentStation } from './government.js'
import { IpoPoolId1839 } from './names.js'
import { companyOrder1839 } from './order.js'
import { NationalizingState, type HydratedState1839, type StateHandler1839 } from './state.js'
import { diepenbrockTrainOwner, giveDiepenbrockTrainTo } from './diepenbrock.js'

const Id = Type.String({ minLength: 1 })

export const Nationalization1839 = Type.Object(
    {
        closure: CompanyClosure,
        directorId: Type.Optional(Id),
        /** The hexes where government stations took the company's places. */
        stationLocationIds: Type.Array(Id),
        /** The company's brown private, closed with it when its owner left the game. */
        closedPrivateId: Type.Optional(Id)
    },
    { additionalProperties: false }
)
export type Nationalization1839 = Type.Static<typeof Nationalization1839>

/**
 * Nationalizes a company: its cash, trains and privates go without recompense, its stations
 * become the government's, and its shares leave the game, or a local's return to the IPO to be
 * started again (§14.3.4.2). ``operatingId`` is the company whose turn its director's leaving ends.
 */
export function nationalize(
    state: HydratedState1839,
    companyId: string,
    operatingId?: string
): Nationalization1839 {
    const directorId = controllingOwner(state, companyId)?.playerId
    const positions = state.stations.flatMap((station) =>
        station.companyId === companyId && station.status === 'placed' ? [station.position] : []
    )
    const closure = closeShareCompany(
        state,
        companyId,
        'removed',
        isLocal(companyId)
            ? {
                  poolId: IpoPoolId1839,
                  shareCount: SharesPerCompany1839,
                  keepsAllStations: true
              }
            : undefined
    )
    for (const position of positions) addGovernmentStation(state, position)
    state.hexReservations = (state.hexReservations ?? []).filter(
        (reservation) => reservation.companyId !== companyId
    )
    const set = state.operatingSet
    // A local back in the IPO operates no more this round; its turn under way ends with it.
    if (
        set &&
        !set.completed &&
        companyId !== operatingId &&
        !set.completedCompanyIds.includes(companyId)
    )
        set.companyOrder = set.companyOrder.filter((id) => id !== companyId)
    return {
        closure,
        ...(directorId ? { directorId } : {}),
        stationLocationIds: [...new Set(positions.map(({ locationId }) => locationId))]
    }
}

/** Closes a nationalized company's brown private, as when its director leaves the game (§14.2.3.3). */
export function closeBrownPrivateOf(
    state: HydratedState1839,
    companyId: string
): string | undefined {
    const privateId = BrownPrivateIds.find((id) => state.privateMajors[id] === companyId)
    if (!privateId || getCompany(state, privateId).closed) return undefined
    closePrivate(state, privateId)
    return privateId
}

/**
 * Whether the company may nationalize: it still owns a train, or its director can give it
 * Diepenbrock's on the spot (§14.3.4.1).
 */
export function mayNationalize(state: HydratedState1839, companyId: string): boolean {
    const company = getCompany(state, companyId)
    if (company.closed || !company.floated) return false
    if (trainsOwnedBy(state, { kind: 'company', companyId }).length) return true
    const director = controllingOwner(state, companyId)?.playerId
    return !!director && diepenbrockTrainOwner(state) === director
}

/** The company deciding now, and its director. */
export function nationalizationDecision(
    state: HydratedState1839
): { companyId: string; playerId: string } | undefined {
    const companyId = state.nationalizing?.[0]
    const playerId = companyId && controllingOwner(state, companyId)?.playerId
    return companyId && playerId ? { companyId, playerId } : undefined
}

const StartNationalizationAction = systemEvent('StartNationalization', {
    metadata: Type.Optional(
        Type.Object({ companyIds: Type.Array(Id) }, { additionalProperties: false })
    )
})
export const StartNationalization = StartNationalizationAction.schema
export type StartNationalization = Type.Static<typeof StartNationalization>
export const isStartNationalization = StartNationalizationAction.is

export class HydratedStartNationalization
    extends StartNationalizationAction.Base
    implements StartNationalization
{
    declare type: 'StartNationalization'
    declare metadata?: StartNationalization['metadata']
    apply(state: HydratedState1839): void {
        assert(
            this.source === ActionSource.System && state.nationalizationDue,
            'Companies nationalize as the first train of a rank is bought'
        )
        delete state.nationalizationDue
        const companyIds = companyOrder1839(state).filter((id) => mayNationalize(state, id))
        if (companyIds.length) state.nationalizing = companyIds
        this.metadata = { companyIds: [...companyIds] }
    }
}

const DecideNationalizationAction = titleAction('DecideNationalization', {
    companyId: Id,
    nationalize: Type.Boolean(),
    metadata: Type.Optional(
        Type.Object(
            { nationalization: Type.Optional(Nationalization1839) },
            { additionalProperties: false }
        )
    )
})
export const DecideNationalization = DecideNationalizationAction.schema
export type DecideNationalization = Type.Static<typeof DecideNationalization>
export const isDecideNationalization = DecideNationalizationAction.is

export class HydratedDecideNationalization
    extends DecideNationalizationAction.Base
    implements DecideNationalization
{
    declare type: 'DecideNationalization'
    declare playerId: string
    declare companyId: string
    declare nationalize: boolean
    declare metadata?: DecideNationalization['metadata']
    isValid(state: HydratedState1839): boolean {
        const decision = nationalizationDecision(state)
        return (
            this.source === ActionSource.User &&
            state.machineState === NationalizingState &&
            decision?.companyId === this.companyId &&
            decision.playerId === this.playerId
        )
    }
    apply(state: HydratedState1839): void {
        assert(this.isValid(state), 'Only the deciding company’s director may decide')
        const remaining = (state.nationalizing ?? []).filter((id) => id !== this.companyId)
        if (!this.nationalize) {
            setNationalizing(state, remaining)
            return
        }
        assert(giveDiepenbrockTrainTo(state, this.companyId), 'A nationalized company has a train')
        const nationalization = nationalize(state, this.companyId)
        if (!state.nationalizerIds.includes(this.playerId))
            state.nationalizerIds.push(this.playerId)
        // One gift of Diepenbrock's train may have left another company without its chance.
        setNationalizing(
            state,
            remaining.filter((id) => mayNationalize(state, id))
        )
        this.metadata = { nationalization }
    }
}

function setNationalizing(state: HydratedState1839, companyIds: string[]): void {
    if (companyIds.length) state.nationalizing = companyIds
    else delete state.nationalizing
}

export const NationalizationActions1839: ActionDefinition[] = [
    StartNationalizationAction.define((action) => new HydratedStartNationalization(action)),
    DecideNationalizationAction.define((action) => new HydratedDecideNationalization(action))
]

/** Each director in turn nationalizes their company or keeps it (§14.3.4). */
export const nationalizingHandler: StateHandler1839 = {
    isValidAction: (action: HydratedAction, context) =>
        action instanceof HydratedDecideNationalization && action.isValid(context.gameState),
    validActionsForPlayer: (playerId, context) =>
        nationalizationDecision(context.gameState)?.playerId === playerId
            ? ['DecideNationalization']
            : [],
    enter(context) {
        const decision = nationalizationDecision(context.gameState)
        assertExists(decision, 'A director decides on nationalization')
        context.gameState.activePlayerIds = [decision.playerId]
    },
    onAction: (_action, context) =>
        context.gameState.nationalizing ? NationalizingState : 'OperatingSet'
}

import { ActionSource, assert, assertExists, type HydratedAction } from '@tabletop/common'
import * as Type from 'typebox'
import type { ActionDefinition } from '../actions/actionDefinition.js'
import { titleAction } from '../actions/titleAction.js'
import { controllingOwner, getCompany, privateOwner } from '../finance/finance.js'
import type { EighteenXXStateHandler } from '../game/eighteenXXTitleRules.js'
import { stepAction, type StepAction } from '../game/stepAction.js'
import { nextOperatingCompany } from '../operating/operatingSet.js'
import {
    continuePhaseChange,
    preparePhaseChange,
    type PhaseOccurrence,
    type PhaseRules
} from '../phases/phaseChange.js'
import type { PhaseTable } from '../phases/phaseTable.js'
import { releaseTrains, trainsOwnedBy } from '../trains/train.js'
import type { TrainDepot } from '../trains/trainDepot.js'
import type { TrainMarker, TrainMarkerState } from '../trains/trainMarker.js'
import { trainsOverLimit, type TrainRules } from '../trains/trainPurchase.js'
import { closePrivate } from './privateCompany.js'

/**
 * A private exchanged for a train: 1880's Rocket of China (§VI), which its owner may trade for
 * the train on sale in one of their companies' turns and must trade for the second 4-train as the
 * first is bought; and 1880 Romania's Electroputere (§II.3.1), traded for a 3+3-train as the
 * first is bought or exported. The names below are the Rocket's, the first of them.
 */

const Id = Type.String({ minLength: 1 })

/** The private's owner choosing which company takes the train of a forced exchange. */
export const ExchangingRocketState = 'ExchangingRocket'

export const TrainPrivateFields = {
    /** The private's owner, choosing where the train of a forced exchange goes. */
    rocketExchanger: Type.Optional(Id)
}
export type TrainPrivateRecords = Type.Static<Type.TObject<typeof TrainPrivateFields>>
export type TrainPrivateState = TrainMarkerState & TrainPrivateRecords

export interface TrainPrivateRules<S extends TrainPrivateState> {
    privateId: string
    /** The phase whose start forces the exchange for its train, kept back for it. */
    forcedPhaseId: string
    depot: TrainDepot
    phases: PhaseTable
    majorIds: readonly string[]
    trainRules: Pick<TrainRules, 'trainLimit' | 'countsForLimit' | 'trainGroups'>
    trainMarker: Pick<TrainMarker<S>, 'trainOnSale' | 'afterLastOfKind'>
    phaseRules: () => Pick<PhaseRules, 'activePlayers' | 'decisionState'>
    /**
     * The operating steps in which the owner may exchange it for the train on sale for the
     * company whose turn it is, as the Rocket of China's; none where only the forced exchange
     * happens.
     */
    voluntarySteps: readonly string[]
    /**
     * How a forced exchange makes room: 1880's goes to a company with room if any, else to one
     * that gives up a train; Romania's goes to any company, which then discards down to its limit.
     */
    forcedRoom: 'prefer-room' | 'discard-after'
}

const ExchangeRocketAction = titleAction('ExchangeRocket', {
    companyId: Id,
    /** A train the company gives up to make room, in the forced exchange only. */
    discardTrainId: Type.Optional(Id),
    metadata: Type.Optional(
        Type.Object(
            { trainId: Id, definitionId: Id, toPhaseId: Type.Optional(Id) },
            { additionalProperties: false }
        )
    )
})
export const ExchangeRocket = ExchangeRocketAction.schema
export type ExchangeRocket = Type.Static<typeof ExchangeRocket>
export const isExchangeRocket = ExchangeRocketAction.is

export const TrainPrivatePhaseChanges = Type.Object(
    { rocketExchanger: Type.Optional(Id), rocketTrainRemoved: Type.Optional(Id) },
    { additionalProperties: false }
)
export type TrainPrivatePhaseChanges = Type.Static<typeof TrainPrivatePhaseChanges>

export interface TrainPrivate<S extends TrainPrivateState> {
    /** The majors a player directs. */
    directedMajors(state: S, playerId: string): string[]
    /** The company whose turn the owner may exchange the private in now. */
    exchangeCompany(state: S, playerId: string): string | undefined
    /** The majors a forced exchange may give the train to, and whether one must make room. */
    forcedCompanies(state: S): { companyIds: string[]; makesRoom: boolean }
    /** The trains kept back from a removal for the forced exchange. */
    keptBack(state: S, definitionId: string): number
    /** The forced exchange's start, as the phase it belongs to begins. */
    applyPhaseChange(state: S, event: PhaseOccurrence): TrainPrivatePhaseChanges
    /** The forced exchange's machine state. */
    ExchangingHandler: EighteenXXStateHandler<S>
    /** A voluntary exchange in an operating step, offered beside the step's own actions. */
    exchangeStep: StepAction<S>
    /** A voluntary exchange may start a phase; play then changes phase before going on. */
    changesPhaseAfterExchange(handler: EighteenXXStateHandler<S>): EighteenXXStateHandler<S>
    actions: ActionDefinition[]
}

export function trainPrivate<S extends TrainPrivateState>(
    rules: TrainPrivateRules<S>
): TrainPrivate<S> {
    const { privateId, depot, phases } = rules
    const exchangeTrainId = phases.phase(rules.forcedPhaseId).startedBy[0]
    assertExists(exchangeTrainId, 'The forced phase is started by a train')

    function privatePlayer(state: S): string | undefined {
        if (getCompany(state, privateId).closed) return undefined
        const owner = privateOwner(state, privateId)
        return owner?.kind === 'player' ? owner.playerId : undefined
    }

    function directedMajors(state: S, playerId: string): string[] {
        return rules.majorIds.filter((companyId) => {
            const company = getCompany(state, companyId)
            return (
                company.started &&
                !company.closed &&
                controllingOwner(state, companyId)?.playerId === playerId
            )
        })
    }

    function hasRoom(state: S, companyId: string): boolean {
        return (
            trainsOwnedBy(state, { kind: 'company', companyId }).length <
            rules.trainRules.trainLimit(state, companyId)
        )
    }

    function exchangeCompany(state: S, playerId: string): string | undefined {
        if (privatePlayer(state) !== playerId || !rules.voluntarySteps.includes(state.machineState))
            return undefined
        if (state.machineState === 'RunningTrains' && state.routeStep?.result) return undefined
        const companyId = nextOperatingCompany(state)
        if (!companyId || !rules.majorIds.includes(companyId)) return undefined
        if (controllingOwner(state, companyId)?.playerId !== playerId) return undefined
        return hasRoom(state, companyId) ? companyId : undefined
    }

    function forcedCompanies(state: S): { companyIds: string[]; makesRoom: boolean } {
        const playerId = state.rocketExchanger
        if (!playerId) return { companyIds: [], makesRoom: false }
        const companies = directedMajors(state, playerId)
        if (rules.forcedRoom === 'discard-after') return { companyIds: companies, makesRoom: false }
        const roomy = companies.filter((companyId) => hasRoom(state, companyId))
        return roomy.length
            ? { companyIds: roomy, makesRoom: false }
            : { companyIds: companies, makesRoom: true }
    }

    function keptBack(state: S, definitionId: string): number {
        return definitionId === exchangeTrainId && !getCompany(state, privateId).closed ? 1 : 0
    }

    /**
     * The owner exchanges the private for the train on sale, free, for one of their companies:
     * in its turn, or forced as the phase begins. The train marker stays; the last train of a
     * kind brings a stock round, the turn resuming where it was.
     */
    class HydratedExchangeRocket extends ExchangeRocketAction.Base {
        declare playerId: string
        declare companyId: string
        declare discardTrainId?: string
        declare metadata?: ExchangeRocket['metadata']
        private forced(state: S): boolean {
            return state.machineState === ExchangingRocketState
        }
        isValid(state: S): boolean {
            if (this.source !== ActionSource.User) return false
            if (!this.forced(state))
                return (
                    !this.discardTrainId && exchangeCompany(state, this.playerId) === this.companyId
                )
            if (state.rocketExchanger !== this.playerId) return false
            const { companyIds, makesRoom } = forcedCompanies(state)
            if (!companyIds.includes(this.companyId)) return false
            if (!makesRoom) return !this.discardTrainId
            return trainsOwnedBy(state, { kind: 'company', companyId: this.companyId }).some(
                (train) => train.id === this.discardTrainId
            )
        }
        apply(state: S): void {
            assert(this.isValid(state), 'The private cannot be exchanged so')
            const forced = this.forced(state)
            if (this.discardTrainId)
                releaseTrains(state.trainInventory, [this.discardTrainId], 'removed')
            const definitionId = rules.trainMarker.trainOnSale(state)
            const train = depot.nextTrain(state.trainInventory, definitionId)
            assertExists(train, 'The bank has a train on sale')
            const last = depot.remaining(state.trainInventory, definitionId) === 1
            const toPhaseId = phases.phaseAfterPurchase(state.phaseId, definitionId)
            depot.purchase(state.trainInventory, train.id, definitionId, {
                kind: 'company',
                companyId: this.companyId
            })
            closePrivate(state, privateId)
            delete state.rocketExchanger
            const change = state.phaseChange
            // A company now over its limit discards down to it with the phase's other discards.
            if (
                forced &&
                change &&
                !change.discardCompanyIds.includes(this.companyId) &&
                trainsOverLimit(state, rules.trainRules, this.companyId).length
            )
                change.discardCompanyIds = [...change.discardCompanyIds, this.companyId]
            const operating = nextOperatingCompany(state)
            if (!forced)
                preparePhaseChange(state, train.id, definitionId, toPhaseId, {
                    machineState: state.machineState,
                    companyId: this.companyId
                })
            // Taking the last of a kind is as its purchase: a stock round.
            if (last && operating)
                rules.trainMarker.afterLastOfKind(
                    state,
                    definitionId,
                    operating,
                    forced
                        ? (state.phaseChange?.continuation.machineState ?? 'BuyingTrains')
                        : state.machineState
                )
            this.metadata = {
                trainId: train.id,
                definitionId,
                ...(toPhaseId !== state.phaseId ? { toPhaseId } : {})
            }
        }
    }

    const exchangeStep: StepAction<S> = stepAction(
        ExchangeRocketAction.type,
        (action: HydratedAction): action is HydratedExchangeRocket =>
            action instanceof HydratedExchangeRocket,
        (state, playerId) => !!exchangeCompany(state, playerId)
    )

    function changesPhaseAfterExchange(
        handler: EighteenXXStateHandler<S>
    ): EighteenXXStateHandler<S> {
        return {
            isValidAction: (action, context) => handler.isValidAction(action, context),
            validActionsForPlayer: (playerId, context) =>
                handler.validActionsForPlayer(playerId, context),
            enter: (context) => handler.enter(context),
            onAction(action, context) {
                const next = handler.onAction(action, context)
                return action instanceof HydratedExchangeRocket && context.gameState.phaseChange
                    ? 'AdvancingPhase'
                    : next
            }
        }
    }

    /**
     * As the forced phase begins, the owner chooses which of their companies takes the train; an
     * owner with no company loses it, and it leaves the game.
     */
    function applyPhaseChange(state: S, event: PhaseOccurrence): TrainPrivatePhaseChanges {
        if (event.toPhaseId !== rules.forcedPhaseId || getCompany(state, privateId).closed)
            return {}
        const playerId = privatePlayer(state)
        if (playerId && directedMajors(state, playerId).length) {
            state.rocketExchanger = playerId
            return { rocketExchanger: playerId }
        }
        const train = depot.export(state.trainInventory, rules.trainMarker.trainOnSale(state))
        closePrivate(state, privateId)
        return { rocketTrainRemoved: train.id }
    }

    const ExchangingHandler: EighteenXXStateHandler<S> = {
        isValidAction: (action, context) =>
            action instanceof HydratedExchangeRocket && action.isValid(context.gameState),
        validActionsForPlayer: (playerId, context) =>
            context.gameState.rocketExchanger === playerId ? [ExchangeRocketAction.type] : [],
        enter(context) {
            const playerId = context.gameState.rocketExchanger
            if (playerId) context.gameState.activePlayerIds = [playerId]
        },
        onAction: (_action, context) => continuePhaseChange(context.gameState, rules.phaseRules())
    }

    return {
        directedMajors,
        exchangeCompany,
        forcedCompanies,
        keptBack,
        applyPhaseChange,
        ExchangingHandler,
        exchangeStep,
        changesPhaseAfterExchange,
        actions: [ExchangeRocketAction.define((action) => new HydratedExchangeRocket(action))]
    }
}

/** The forced exchange's decision state while its owner chooses. */
export function trainPrivateDecision(state: TrainPrivateRecords): string | undefined {
    return state.rocketExchanger ? ExchangingRocketState : undefined
}

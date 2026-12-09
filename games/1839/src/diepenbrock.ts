import {
    StepActionsHandler,
    controllingOwner,
    stepAction,
    titleAction,
    trainsOwnedBy,
    type ActionDefinition,
    type EveryStateActions,
    type StepAction,
    type TrainState
} from '@tabletop/18xx'
import { ActionSource, assert, assertExists, type HydratedAction } from '@tabletop/common'
import * as Type from 'typebox'
import { isPublicCompany } from './companies.js'
import { companyOrder1839 } from './order.js'
import {
    AnsweringTrainState,
    NationalizingState,
    type HydratedState1839,
    type StateHandler1839
} from './state.js'
import { DiepenbrockTrain1839, TrainLimit1839 } from './trains.js'

const Id = Type.String({ minLength: 1 })

/** The player holding Diepenbrock's train, still to be given to a company (§14.2.3.2.2). */
export function diepenbrockTrainOwner(state: TrainState): string | undefined {
    const train = state.trainInventory.trains.find(({ id }) => id === DiepenbrockTrain1839.id)
    return train?.status === 'owned' && train.owner.kind === 'player'
        ? train.owner.playerId
        : undefined
}

function assignTrain(state: TrainState, companyId: string): void {
    state.trainInventory.trains = state.trainInventory.trains.map((train) =>
        train.id === DiepenbrockTrain1839.id && train.status === 'owned'
            ? { ...train, owner: { kind: 'company', companyId } }
            : train
    )
}

/**
 * The company takes the train. Given while companies nationalize, a company that had no train
 * now qualifies (§14.3.4.1): it decides in operating order, or next where its place has passed.
 * A company of the giver's own was in the queue already, as its director could give it there.
 */
function receiveTrain(state: HydratedState1839, companyId: string, giverId: string): void {
    const qualifies =
        !!state.nationalizing &&
        !trainsOwnedBy(state, { kind: 'company', companyId }).length &&
        controllingOwner(state, companyId)?.playerId !== giverId &&
        !state.nationalizing.includes(companyId)
    assignTrain(state, companyId)
    if (!qualifies || !state.nationalizing) return
    const [deciding, ...waiting] = state.nationalizing
    const order = companyOrder1839(state)
    const at = (id: string) => order.indexOf(id)
    const passed = at(companyId) < at(deciding)
    const before = passed ? 0 : waiting.findIndex((id) => at(id) > at(companyId))
    const index = before < 0 ? waiting.length : before
    state.nationalizing = [deciding, ...waiting.slice(0, index), companyId, ...waiting.slice(index)]
}

/**
 * Whether the company owns a train, its director's Diepenbrock train given to it on the spot
 * where it owns none (§14.3.4.1).
 */
export function giveDiepenbrockTrainTo(state: HydratedState1839, companyId: string): boolean {
    if (trainsOwnedBy(state, { kind: 'company', companyId }).length) return true
    const director = controllingOwner(state, companyId)?.playerId
    if (!director || diepenbrockTrainOwner(state) !== director) return false
    assignTrain(state, companyId)
    return true
}

/** The floated companies with room for the train (§14.2.3.2.2, §8.3.5). */
export function trainGiftCompanyIds(state: HydratedState1839, playerId: string): string[] {
    if (diepenbrockTrainOwner(state) !== playerId || state.trainGift) return []
    return state.companies.flatMap((company) =>
        isPublicCompany(company.id) &&
        company.floated &&
        !company.closed &&
        controllingOwner(state, company.id) &&
        trainsOwnedBy(state, { kind: 'company', companyId: company.id }).length < TrainLimit1839
            ? [company.id]
            : []
    )
}

const GiveTrainAction = titleAction('GiveTrain', {
    companyId: Id,
    metadata: Type.Optional(
        Type.Object(
            { trainId: Id, definitionId: Id, answeringPlayerId: Type.Optional(Id) },
            { additionalProperties: false }
        )
    )
})
export const GiveTrain = GiveTrainAction.schema
export type GiveTrain = Type.Static<typeof GiveTrain>
export const isGiveTrain = GiveTrainAction.is

/** States whose player may stop to give Diepenbrock's train away. */
const GivingStates: readonly string[] = [
    'StockRound',
    'LayingTrack',
    'PlacingStation',
    'RunningTrains',
    'DistributingEarnings',
    'BuyingTrains',
    NationalizingState
]

/**
 * The owner may give the train away at any time, on another's turn too, nationalization included
 * so that a company may qualify (§14.2.3.2.2, §14.3.4.1), though not while money is being raised,
 * nor in another decision play stops for.
 */
const OffTurnGiving = Type.Object({
    outOfTurn: Type.Literal(true),
    sequenced: Type.Literal(true)
})
const GiveTrainOutOfTurnAction = titleAction('GiveTrainOutOfTurn', {
    ...OffTurnGiving.properties,
    companyId: Id,
    metadata: GiveTrain.properties.metadata
})
export const GiveTrainOutOfTurn = GiveTrainOutOfTurnAction.schema
export type GiveTrainOutOfTurn = Type.Static<typeof GiveTrainOutOfTurn>
export const isGiveTrainOutOfTurn = GiveTrainOutOfTurnAction.is

/** Whether the player may give the train in this state, on their turn or not. */
function mayGive(state: HydratedState1839, playerId: string, onTurn: boolean): boolean {
    return (
        GivingStates.includes(state.machineState) &&
        state.activePlayerIds.length > 0 &&
        state.activePlayerIds.includes(playerId) === onTurn &&
        trainGiftCompanyIds(state, playerId).length > 0
    )
}

/** The train goes to the owner's own company, or is offered to its director. */
function offerTrain(
    state: HydratedState1839,
    playerId: string,
    companyId: string
): NonNullable<GiveTrain['metadata']> {
    const director = controllingOwner(state, companyId)
    assertExists(director, 'A floated company has a director')
    const { id: trainId, definitionId } = DiepenbrockTrain1839
    if (director.playerId === playerId) {
        receiveTrain(state, companyId, playerId)
        return { trainId, definitionId }
    }
    state.trainGift = {
        trainId,
        companyId,
        playerId,
        answeringPlayerId: director.playerId,
        resume: {
            machineState: state.machineState,
            activePlayerIds: [...state.activePlayerIds]
        }
    }
    return { trainId, definitionId, answeringPlayerId: director.playerId }
}

export class HydratedGiveTrain extends GiveTrainAction.Base implements GiveTrain {
    declare type: 'GiveTrain'
    declare playerId: string
    declare companyId: string
    declare metadata?: GiveTrain['metadata']
    isValid(state: HydratedState1839): boolean {
        return (
            this.source === ActionSource.User &&
            mayGive(state, this.playerId, true) &&
            trainGiftCompanyIds(state, this.playerId).includes(this.companyId)
        )
    }
    apply(state: HydratedState1839): void {
        assert(this.isValid(state), 'Only its owner gives Diepenbrock’s train to a company')
        this.metadata = offerTrain(state, this.playerId, this.companyId)
    }
}

export class HydratedGiveTrainOutOfTurn
    extends GiveTrainOutOfTurnAction.Base
    implements GiveTrainOutOfTurn
{
    declare type: 'GiveTrainOutOfTurn'
    declare playerId: string
    declare outOfTurn: true
    declare sequenced: true
    declare companyId: string
    declare metadata?: GiveTrainOutOfTurn['metadata']
    isValid(state: HydratedState1839): boolean {
        return (
            this.source === ActionSource.User &&
            mayGive(state, this.playerId, false) &&
            trainGiftCompanyIds(state, this.playerId).includes(this.companyId)
        )
    }
    apply(state: HydratedState1839): void {
        assert(this.isValid(state), 'Only its owner gives Diepenbrock’s train to a company')
        this.metadata = offerTrain(state, this.playerId, this.companyId)
    }
}

/** The owner giving the train on another's turn, play waiting on the director's answer. */
export const TrainGiftEveryState: EveryStateActions<HydratedState1839> = {
    owns: (action) => action instanceof HydratedGiveTrainOutOfTurn,
    isValid: (action, state) =>
        action instanceof HydratedGiveTrainOutOfTurn && action.isValid(state),
    types: (state, playerId) => (mayGive(state, playerId, false) ? ['GiveTrainOutOfTurn'] : []),
    next: (_action, state, machineState) => (state.trainGift ? AnsweringTrainState : machineState)
}

const AnswerTrainAction = titleAction('AnswerTrain', {
    accept: Type.Boolean(),
    metadata: Type.Optional(
        Type.Object(
            { companyId: Id, giverPlayerId: Id, definitionId: Id, machineState: Id },
            { additionalProperties: false }
        )
    )
})
export const AnswerTrain = AnswerTrainAction.schema
export type AnswerTrain = Type.Static<typeof AnswerTrain>
export const isAnswerTrain = AnswerTrainAction.is

export class HydratedAnswerTrain extends AnswerTrainAction.Base implements AnswerTrain {
    declare type: 'AnswerTrain'
    declare playerId: string
    declare accept: boolean
    declare metadata?: AnswerTrain['metadata']
    isValid(state: HydratedState1839): boolean {
        return (
            this.source === ActionSource.User &&
            state.trainGift?.answeringPlayerId === this.playerId
        )
    }
    apply(state: HydratedState1839): void {
        assert(this.isValid(state), 'Only the company’s director answers the gift')
        const gift = state.trainGift
        assertExists(gift, 'A gift awaits its answer')
        if (this.accept) receiveTrain(state, gift.companyId, gift.playerId)
        state.activePlayerIds = [...gift.resume.activePlayerIds]
        delete state.trainGift
        this.metadata = {
            companyId: gift.companyId,
            giverPlayerId: gift.playerId,
            definitionId: DiepenbrockTrain1839.definitionId,
            machineState: gift.resume.machineState
        }
    }
}

export const DiepenbrockActions1839: ActionDefinition[] = [
    GiveTrainAction.define((action) => new HydratedGiveTrain(action)),
    GiveTrainOutOfTurnAction.define((action) => new HydratedGiveTrainOutOfTurn(action)),
    AnswerTrainAction.define((action) => new HydratedAnswerTrain(action))
]

function isHydratedGiveTrain(action: HydratedAction): action is HydratedGiveTrain {
    return action instanceof HydratedGiveTrain
}

const giveTrain: StepAction<HydratedState1839> = stepAction(
    'GiveTrain',
    isHydratedGiveTrain,
    (state, playerId) => mayGive(state, playerId, true)
)

/** Offers the gift of Diepenbrock's train to its owner when they act. */
export function givesTrain(handler: StateHandler1839): StateHandler1839 {
    const steps = new StepActionsHandler<HydratedState1839>(handler, [giveTrain])
    return {
        isValidAction: (action, context) => steps.isValidAction(action, context),
        validActionsForPlayer: (playerId, context) =>
            steps.validActionsForPlayer(playerId, context),
        enter: (context) => steps.enter(context),
        onAction: (action, context) =>
            action instanceof HydratedGiveTrain && context.gameState.trainGift
                ? AnsweringTrainState
                : steps.onAction(action, context)
    }
}

/** The director of the company offered the train takes it or declines. */
export const answeringTrainHandler: StateHandler1839 = {
    isValidAction: (action, context) =>
        action instanceof HydratedAnswerTrain && action.isValid(context.gameState),
    validActionsForPlayer: (playerId, context) =>
        context.gameState.trainGift?.answeringPlayerId === playerId ? ['AnswerTrain'] : [],
    enter(context) {
        const gift = context.gameState.trainGift
        assertExists(gift, 'A gift awaits its answer')
        context.gameState.activePlayerIds = [gift.answeringPlayerId]
    },
    onAction(action) {
        assert(action instanceof HydratedAnswerTrain, 'A gift is answered')
        assertExists(action.metadata, 'An answer records where play resumes')
        return action.metadata.machineState
    }
}

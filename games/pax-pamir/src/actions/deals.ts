import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import {
    GameAction,
    HydratableAction,
    assert,
    assertExists,
    remove,
    type MachineContext
} from '@tabletop/common'
import { ActionType } from '../definition/actions.js'
import type { HydratedPaxGameState } from '../model/gameState.js'
import { isActing, spendAction } from '../model/limits.js'
import { RupeeReason } from '../model/effects.js'
import {
    askProblem,
    counterOfferProblem,
    offered,
    sameSubject,
    standingOffer
} from '../model/deals.js'
import { Ask, AskKind, TaskKind } from '../model/tasks.js'
import type { Affairs } from '../model/affairs.js'
import { EffectsMetadata, PlayerAction, affairsOf, assertNoProblem } from './shared.js'

function withdrawOffer(state: HydratedPaxGameState, ask: Ask) {
    state.turn.offers = state.turn.offers.filter((offer) => !sameSubject(offer, ask))
}

// Carries out what two players have agreed on.
function strikeDeal(state: HydratedPaxGameState, affairs: Affairs, askerId: string, ask: Ask) {
    withdrawOffer(state, ask)
    if (ask.kind !== AskKind.Card) {
        state.turn.agreed.push(ask)
        return
    }
    remove(state.getPlayerState(ask.playerId).hand, ask.cardId)
    state.getPlayerState(askerId).hand.push(ask.cardId)
    affairs.giveRupees(askerId, -ask.rupees, RupeeReason.Bargain)
    affairs.giveRupees(ask.playerId, ask.rupees, RupeeReason.Bargain)
    spendAction(state)
}

export type AskPlayer = Type.Static<typeof AskPlayer>
export const AskPlayer = Type.Evaluate(
    Type.Intersect([
        PlayerAction,
        Type.Object({
            type: Type.Literal(ActionType.AskPlayer),
            playerId: Type.String(),
            ask: Ask,
            // Only of a request that accepts what the other player offered to settle for.
            metadata: Type.Optional(EffectsMetadata)
        })
    ])
)

const AskPlayerValidator = Compile(AskPlayer)

export function isAskPlayer(action?: GameAction): action is AskPlayer {
    return action?.type === ActionType.AskPlayer
}

export class HydratedAskPlayer extends HydratableAction<typeof AskPlayer> implements AskPlayer {
    declare type: ActionType.AskPlayer
    declare playerId: string
    declare ask: Ask
    declare metadata?: EffectsMetadata

    constructor(data: AskPlayer) {
        super(data, AskPlayerValidator)
    }

    apply(state: HydratedPaxGameState, context?: MachineContext) {
        assertNoProblem(askProblem(state, this.playerId, this.ask))
        const standing = standingOffer(state, this.ask)
        if (standing && offered(standing) === offered(this.ask)) {
            const affairs = affairsOf(state, context)
            strikeDeal(state, affairs, this.playerId, this.ask)
            this.metadata = { effects: affairs.settle() }
            return
        }
        state.tasks.push({ kind: TaskKind.Answer, playerId: this.ask.playerId, ask: this.ask })
    }
}

// Turns down what a player offered to settle for, after refusing less.
export type DeclineOffer = Type.Static<typeof DeclineOffer>
export const DeclineOffer = Type.Evaluate(
    Type.Intersect([
        PlayerAction,
        Type.Object({
            type: Type.Literal(ActionType.DeclineOffer),
            playerId: Type.String(),
            ask: Ask
        })
    ])
)

const DeclineOfferValidator = Compile(DeclineOffer)

export function isDeclineOffer(action?: GameAction): action is DeclineOffer {
    return action?.type === ActionType.DeclineOffer
}

export class HydratedDeclineOffer
    extends HydratableAction<typeof DeclineOffer>
    implements DeclineOffer
{
    declare type: ActionType.DeclineOffer
    declare playerId: string
    declare ask: Ask

    constructor(data: DeclineOffer) {
        super(data, DeclineOfferValidator)
    }

    apply(state: HydratedPaxGameState) {
        assert(isActing(state, this.playerId), 'It is not your turn to act')
        const standing = standingOffer(state, this.ask)
        assert(
            standing && offered(standing) === offered(this.ask),
            'They have made you no such offer'
        )
        withdrawOffer(state, this.ask)
    }
}

export type AnswerPlayerMetadata = Type.Static<typeof AnswerPlayerMetadata>
export const AnswerPlayerMetadata = Type.Object({
    askerId: Type.String(),
    ask: Ask,
    effects: EffectsMetadata.properties.effects
})

export type AnswerPlayer = Type.Static<typeof AnswerPlayer>
export const AnswerPlayer = Type.Evaluate(
    Type.Intersect([
        PlayerAction,
        Type.Object({
            type: Type.Literal(ActionType.AnswerPlayer),
            playerId: Type.String(),
            agreed: Type.Boolean(),
            // What the player offers to settle for instead, in a refusal.
            asking: Type.Optional(Type.Integer({ minimum: 0 })),
            metadata: Type.Optional(AnswerPlayerMetadata)
        })
    ])
)

const AnswerPlayerValidator = Compile(AnswerPlayer)

export function isAnswerPlayer(action?: GameAction): action is AnswerPlayer {
    return action?.type === ActionType.AnswerPlayer
}

export class HydratedAnswerPlayer
    extends HydratableAction<typeof AnswerPlayer>
    implements AnswerPlayer
{
    declare type: ActionType.AnswerPlayer
    declare playerId: string
    declare agreed: boolean
    declare asking?: number
    declare metadata?: AnswerPlayerMetadata

    constructor(data: AnswerPlayer) {
        super(data, AnswerPlayerValidator)
    }

    apply(state: HydratedPaxGameState, context?: MachineContext) {
        const [task] = state.tasks
        assert(
            task?.kind === TaskKind.Answer && task.playerId === this.playerId,
            'Nobody has asked you anything'
        )
        const { ask } = task
        const affairs = affairsOf(state, context)
        affairs.done(task)
        const askerId = state.turnPlayerId()
        assertExists(askerId, 'Only the player taking a turn can ask')
        if (this.agreed) {
            assert(this.asking === undefined, 'Agree, or name another price')
            strikeDeal(state, affairs, askerId, ask)
        } else {
            state.turn.refused.push(ask)
            if (this.asking !== undefined) this.offer(state, ask, this.asking)
        }
        this.metadata = { askerId, ask, effects: affairs.settle() }
    }
    private offer(state: HydratedPaxGameState, ask: Ask, rupees: number) {
        assertNoProblem(counterOfferProblem(state, ask, rupees))
        if (ask.kind === AskKind.Intel) return
        withdrawOffer(state, ask)
        state.turn.offers.push({ ...ask, rupees })
    }
}

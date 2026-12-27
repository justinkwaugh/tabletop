import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import { GameAction, HydratableAction, MachineContext, Visibility } from '@tabletop/common'
import { HydratedOathGameState } from '../model/gameState.js'
import { ActionType } from '../definition/actions.js'
import { MachineState } from '../definition/states.js'
import {
    EndDieAdjusted,
    OpenDeal,
    PowerQuestionKind,
    QuestionAnswer,
    ShroudedWoodPick,
    ShroudedWoodStay,
    WarbandGain
} from '../model/question.js'
import { Region } from '../model/oathEnums.js'
import { HospitalPlaced } from '../model/campaign.js'
import { RelicToDeckBottom } from '../model/powerOutcome.js'
import { PileDeposit } from '../model/hidden.js'
import { PowerMoveToll } from '../model/powerMoveToll.js'
import { currentQuestion, resumeStateAfterQuestions } from '../util/questions.js'
import { applyAnswer, reasonCannotAnswer } from '../util/questionAnswers.js'
import { commitHiddenOutputs } from '../util/hiddenInputs.js'
import { discardWitnesses } from '../util/knowledge.js'
import { BurnedFavorRecord } from '../model/burnedFavor.js'
import { applyRecordingBurnedFavor } from '../util/burn.js'

/**
 * R-5.5.4-H1 — the attack held for the defender's reroll, as the answer that rolled it left it: the
 * swords and defense before any later reroll or sacrifice, and the warbands its skulls took then (read as
 * a Campaign's battle record reads them).
 */
export type HeldAttackRoll = Type.Static<typeof HeldAttackRoll>
export const HeldAttackRoll = Type.Object({
    attackerPlayerId: Type.String(),
    swords: Type.Number(),
    defense: Type.Number(),
    skullsKilled: Type.Number()
})

export type AnswerQuestionMetadata = Type.Static<typeof AnswerQuestionMetadata>
export const AnswerQuestionMetadata = Type.Object({
    ...BurnedFavorRecord.properties,
    cardId: Type.String(),
    kind: Type.Enum(PowerQuestionKind),
    summary: Type.String(),
    // Carried on the action: the handler reads it after apply() has emptied the queue.
    resumeMachineState: Type.Enum(MachineState),
    last: Type.Boolean(),
    // Family Heirloom
    relicToDeckBottom: Type.Optional(RelicToDeckBottom),
    // Inquisitor, R-10.5
    discardedCardIds: Type.Optional(
        Visibility.protect(Type.Array(Type.String()), { policy: Visibility.Policy.Actor })
    ),
    discardPileRegion: Type.Optional(Type.Enum(Region)),
    /** Bracken — the discards went under that pile. */
    discardToBottom: Type.Optional(Type.Boolean()),
    /** Cracked Horn — the discards went under the world deck. */
    discardToWorldDeck: Type.Optional(Type.Boolean()),
    /** Land Warden — from revision 33: the discards went under this many cards of that pile. */
    discardBeneath: Type.Optional(Type.Number()),
    /** R-7.4 — False Prophet's play, from revision 32: the cards whose Search modifiers applied to it. */
    modifiers: Type.Optional(Type.Array(Type.String())),
    /** R-7.1.4 — False Prophet's play, from revision 32: each toll paid. */
    tollsPaid: Type.Optional(Type.Array(Type.String())),
    /** R-7.1.4 — False Prophet's play, from revision 32: the tolls it could not pay (the usual pile). */
    tollsUnpaid: Type.Optional(Type.Array(Type.String())),
    pileDeposits: Type.Optional(Type.Array(PileDeposit, { maxItems: 8 })),
    // Skeleton Key
    relicTakenFromSlotId: Type.Optional(Type.String()),
    /** R-11.7 */
    woodPick: Type.Optional(ShroudedWoodPick),
    /** R-11.7-H2 */
    woodStay: Type.Optional(ShroudedWoodStay),
    // Toll Roads on a power's move
    tollMove: Type.Optional(PowerMoveToll),
    /** R-5.5.8 — a banish's answer: its burn, the "if you're victorious" plans and the end. */
    triggered: Type.Optional(Type.Array(Type.String())),
    /** Hospital — the warbands placed on its site when this answer ended the Campaign. */
    hospitalPlaced: Type.Optional(HospitalPlaced),
    // Dragonskin Drum on a power's move
    warbandGain: Type.Optional(WarbandGain),
    /** R-2.11-H1 — a binding exchange, or the answer that landed a Relic Thief take. */
    titleMoment: Type.Optional(Type.Boolean()),
    /** R-5.5.4-H1 — the held attack, when this answer's settling rolled it. */
    heldAttack: Type.Optional(HeldAttackRoll),
    /**
     * R-5.5.5 — Jinx: the attacker's warbands the skulls held for the answers killed, when this answer's
     * settling killed them (read as a Campaign's battle record reads its own).
     */
    skullsKilled: Type.Optional(Type.Number()),
    /** R-7.6.3-H1 — the Tribunal deal this accept opened, public with its promises. */
    openedDeal: Type.Optional(OpenDeal),
    /** R-7.6.3-H1 — the deal a claim asked about, as it stood when answered: kept closes it. */
    answeredDeal: Type.Optional(OpenDeal),
    /** Squalid District — the end die as rolled and as the answer left it, and what it decided. */
    endDie: Type.Optional(EndDieAdjusted)
})

export type AnswerQuestion = Type.Static<typeof AnswerQuestion>
export const AnswerQuestion = Type.Evaluate(
    Type.Intersect([
        Type.Omit(GameAction, ['playerId']),
        Type.Object({
            type: Type.Literal(ActionType.AnswerQuestion),
            playerId: Type.String(),
            answer: QuestionAnswer,
            metadata: Type.Optional(AnswerQuestionMetadata)
        })
    ])
)

export const AnswerQuestionValidator = Compile(AnswerQuestion)

export function isAnswerQuestion(action?: GameAction): action is AnswerQuestion {
    return action?.type === ActionType.AnswerQuestion
}

export class HydratedAnswerQuestion
    extends HydratableAction<typeof AnswerQuestion>
    implements AnswerQuestion
{
    declare type: ActionType.AnswerQuestion
    declare playerId: string
    declare answer: QuestionAnswer
    declare metadata?: AnswerQuestionMetadata

    constructor(data: AnswerQuestion) {
        super(data, AnswerQuestionValidator)
    }

    apply(state: HydratedOathGameState, _context?: MachineContext) {
        applyRecordingBurnedFavor(
            state,
            () => this.applyRules(state),
            () => this.metadata
        )
    }

    private applyRules(state: HydratedOathGameState) {
        const witnesses = discardWitnesses(state)
        const question = currentQuestion(state)
        const reason = HydratedAnswerQuestion.reasonCannotAnswer(state, this.playerId, this.answer)
        if (reason || !question) {
            throw Error(`Cannot answer: ${reason ?? 'no question is open'}`)
        }
        const resume = resumeStateAfterQuestions(state)
        const outcome = applyAnswer(state, this.playerId, this.answer)
        // R-X.3 — an answer that moves a card into the vault, rolls, or makes an offer's promises
        // public in the deal it opens (R-7.6.3-H1) cannot be undone.
        this.revealsInfo =
            outcome.openedDeal !== undefined ||
            outcome.relicToDeckBottom !== undefined ||
            outcome.relicTakenFromSlotId !== undefined ||
            outcome.rolled === true ||
            outcome.disclosed === true ||
            (outcome.discardedCardIds?.length ?? 0) > 0 ||
            (outcome.pileDeposits?.length ?? 0) > 0
        this.metadata = {
            cardId: question.cardId,
            kind: question.kind,
            summary: outcome.summary,
            // A banish's answer ends the Campaign, which decides where the turn resumes.
            resumeMachineState: outcome.resumeMachineState ?? resume,
            last: false,
            relicToDeckBottom: outcome.relicToDeckBottom,
            discardedCardIds: outcome.discardedCardIds,
            discardPileRegion: outcome.discardPileRegion,
            discardToBottom: outcome.discardToBottom,
            discardToWorldDeck: outcome.discardToWorldDeck,
            discardBeneath: outcome.discardBeneath,
            modifiers: outcome.modifiers,
            tollsPaid: outcome.tollsPaid,
            tollsUnpaid: outcome.tollsUnpaid,
            pileDeposits: outcome.pileDeposits,
            relicTakenFromSlotId: outcome.relicTakenFromSlotId,
            woodPick: outcome.woodPick,
            woodStay: outcome.woodStay,
            tollMove: outcome.tollMove,
            triggered: outcome.triggered,
            hospitalPlaced: outcome.hospitalPlaced,
            warbandGain: outcome.warbandGain,
            titleMoment: outcome.titleMoment,
            openedDeal: outcome.openedDeal,
            answeredDeal: outcome.answeredDeal,
            endDie: outcome.endDie
        }
        commitHiddenOutputs(this, state, witnesses)
    }

    static reasonCannotAnswer(
        state: HydratedOathGameState,
        playerId: string,
        answer: QuestionAnswer
    ): string | undefined {
        return reasonCannotAnswer(state, playerId, answer)
    }

    static canAnswer(state: HydratedOathGameState, playerId: string): boolean {
        return currentQuestion(state)?.askedPlayerId === playerId
    }
}

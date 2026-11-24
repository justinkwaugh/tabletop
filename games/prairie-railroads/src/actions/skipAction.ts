import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import {
    GameAction,
    HydratableAction,
    MachineContext,
    assert,
    assertExists
} from '@tabletop/common'
import { ActionType } from '../definition/actions.js'
import type { HydratedPrairieGameState } from '../model/gameState.js'
import { CardKind } from '../model/cards.js'
import { CardInPlay } from '../model/turn.js'

export enum SkipReason {
    // A Construct Track after growth, with every railroad unable to build.
    NoRailroadCanBuild = 'NoRailroadCanBuild',
    // A personal Offer Stock, with no treasury share anywhere and no share of the player's own.
    NothingToOffer = 'NothingToOffer',
    // A drawn Offer Stock, with no treasury share anywhere.
    NoUnsoldShare = 'NoUnsoldShare'
}

const STILL_TO_DO: Record<SkipReason, string> = {
    [SkipReason.NoRailroadCanBuild]: 'A railroad can still build',
    [SkipReason.NothingToOffer]: 'A share can still be offered',
    [SkipReason.NoUnsoldShare]: 'A share can still be offered'
}

export type SkipActionMetadata = Type.Static<typeof SkipActionMetadata>
export const SkipActionMetadata = Type.Object({
    card: CardInPlay
})

export type SkipAction = Type.Static<typeof SkipAction>
export const SkipAction = Type.Evaluate(
    Type.Intersect([
        Type.Omit(GameAction, ['playerId']),
        Type.Object({
            type: Type.Literal(ActionType.SkipAction),
            playerId: Type.String(),
            metadata: Type.Optional(SkipActionMetadata),
            reason: Type.Enum(SkipReason)
        })
    ])
)

export const SkipActionValidator = Compile(SkipAction)

export function isSkipAction(action?: GameAction): action is SkipAction {
    return action?.type === ActionType.SkipAction
}

// The game uses up a card that has nothing to do, recording why; the turn then ends.
export class HydratedSkipAction extends HydratableAction<typeof SkipAction> implements SkipAction {
    declare type: ActionType.SkipAction
    declare playerId: string
    declare metadata?: SkipActionMetadata
    declare reason: SkipReason

    constructor(data: SkipAction) {
        super(data, SkipActionValidator)
    }

    apply(state: HydratedPrairieGameState, _context?: MachineContext) {
        const card = state.cardInPlay
        assertExists(card, 'No card is in play')
        assert(HydratedSkipAction.holds(state, this.reason), STILL_TO_DO[this.reason])
        this.metadata = { card: { ...card } }
    }

    static holds(state: HydratedPrairieGameState, reason: SkipReason): boolean {
        const card = state.cardInPlay
        if (card === undefined) {
            return false
        }
        switch (reason) {
            case SkipReason.NoRailroadCanBuild:
                return (
                    card.kind === CardKind.ConstructTrack &&
                    state.buildableRailroads(card.drawn).length === 0
                )
            case SkipReason.NothingToOffer:
                return (
                    card.kind === CardKind.OfferStock &&
                    !card.drawn &&
                    state.shareOffers(state.turnPlayerId()).length === 0
                )
            case SkipReason.NoUnsoldShare:
                return (
                    card.kind === CardKind.OfferStock &&
                    card.drawn &&
                    state.unsoldOffers().length === 0
                )
        }
    }
}

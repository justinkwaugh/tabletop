import { assert, GameAction, HydratableAction } from '@tabletop/common'
import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import { CardIdSchema } from '../components/cards.js'
import { Pig } from '../components/ranking.js'
import { ActionType } from '../definition/actions.js'
import type { HydratedDoppelkopfGameState } from '../model/gameState.js'

export type PlayCardResult = Type.Static<typeof PlayCardResult>
export const PlayCardResult = Type.Object({
    // Present when the card completed a trick.
    trickWinnerId: Type.Optional(Type.String()),
    // Present when that trick settled a Hochzeit's sides; without a partner, it is now a solo.
    hochzeit: Type.Optional(Type.Object({ partnerId: Type.Optional(Type.String()) })),
    // Present when the card declared Schweine or Hyperschweine.
    pig: Type.Optional(Type.Enum(Pig))
})

export type PlayCard = Type.Static<typeof PlayCard>
export const PlayCard = Type.Evaluate(
    Type.Intersect([
        Type.Omit(GameAction, ['playerId']),
        Type.Object({
            type: Type.Literal(ActionType.PlayCard),
            playerId: Type.String(),
            cardId: CardIdSchema,
            // Declares whatever Schweine or Hyperschweine the card may.
            declares: Type.Optional(Type.Literal(true)),
            metadata: Type.Optional(PlayCardResult)
        })
    ])
)

export const PlayCardValidator = Compile(PlayCard)

export function isPlayCard(action?: GameAction): action is PlayCard {
    return action?.type === ActionType.PlayCard
}

export class HydratedPlayCard extends HydratableAction<typeof PlayCard> implements PlayCard {
    declare type: ActionType.PlayCard
    declare playerId: string
    declare cardId: string
    declare declares?: true
    declare metadata?: PlayCardResult

    constructor(data: PlayCard) {
        super(data, PlayCardValidator)
    }

    apply(state: HydratedDoppelkopfGameState) {
        const wasSettled = state.hochzeitSettled() !== undefined
        const pig = this.declares ? state.declarablePig(this.playerId, this.cardId) : undefined
        assert(!this.declares || pig !== undefined, `${this.cardId} declares nothing`)
        const trickWinnerId = state.playCard(this.playerId, this.cardId, pig)
        const settled = wasSettled ? undefined : state.hochzeitSettled()
        this.metadata = {
            ...(pig === undefined ? {} : { pig }),
            ...(trickWinnerId === undefined ? {} : { trickWinnerId }),
            ...(settled === undefined
                ? {}
                : {
                      hochzeit:
                          settled.partnerId === undefined ? {} : { partnerId: settled.partnerId }
                  })
        }
    }
}

import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import { GameAction, HydratableAction } from '@tabletop/common'
import { ActionType } from '../definition/actions.js'
import type { HydratedZarkCityGameState } from '../model/gameState.js'
import { FactionId } from '../model/board.js'
import { Space } from '@tabletop/card-territory'
import { CardId, isAce } from '../model/cards.js'
import { isTurnFaction } from './acting.js'

export type FlyMetadata = Type.Static<typeof FlyMetadata>
// The card flown.
export const FlyMetadata = Type.Object({ cardId: CardId })

// The turn's option to spend an ace to fly a card the player occupies, with every pyramid on
// it, to an empty space beside another card. The cards must stay joined, a corner enough.
export type Fly = Type.Static<typeof Fly>
export const Fly = Type.Evaluate(
    Type.Intersect([
        Type.Omit(GameAction, ['playerId']),
        Type.Object({
            type: Type.Literal(ActionType.Fly),
            playerId: Type.String(),
            factionId: FactionId,
            aceId: CardId,
            from: Space,
            to: Space,
            metadata: Type.Optional(FlyMetadata)
        })
    ])
)

export const FlyValidator = Compile(Fly)

export function isFly(action?: GameAction): action is Fly {
    return action?.type === ActionType.Fly
}

export class HydratedFly extends HydratableAction<typeof Fly> implements Fly {
    declare type: ActionType.Fly
    declare playerId: string
    declare factionId: number
    declare aceId: number
    declare from: Space
    declare to: Space
    declare metadata?: FlyMetadata

    constructor(data: Fly) {
        super(data, FlyValidator)
    }

    isValid(state: HydratedZarkCityGameState): boolean {
        if (!isTurnFaction(state, this.playerId, this.factionId)) return false
        const faction = state.faction(this.factionId)
        if (!isAce(this.aceId) || !faction.holds(this.aceId)) return false
        if (!state.board.territoryAt(this.from) || !state.board.occupies(this.factionId, this.from))
            return false
        return state.board.canFly(this.from, this.to)
    }

    apply(state: HydratedZarkCityGameState) {
        if (!this.isValid(state)) throw Error('Invalid Fly action')
        state.faction(this.factionId).takeFromHand([this.aceId])
        state.discard.push(this.aceId)
        const territory = state.board.requireTerritory(this.from)
        for (const piece of state.board.pyramidsAt(this.from)) {
            piece.x = this.to.x
            piece.y = this.to.y
        }
        territory.x = this.to.x
        territory.y = this.to.y
        this.metadata = { cardId: territory.cardId }
    }
}

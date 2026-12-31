import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import { GameAction, HydratableAction } from '@tabletop/common'
import { ActionType } from '../definition/actions.js'
import type { HydratedZarkCityGameState } from '../model/gameState.js'
import { Coordinate, isSpace, neighbours } from '@tabletop/card-territory'
import { CardId, isNumberCard } from '../model/cards.js'
import { isTurnPlayer } from './acting.js'

// The turn's option to add a number card from the hand beside a card the player occupies.
export type Build = Type.Static<typeof Build>
export const Build = Type.Evaluate(
    Type.Intersect([
        Type.Omit(GameAction, ['playerId']),
        Type.Object({
            type: Type.Literal(ActionType.Build),
            playerId: Type.String(),
            cardId: CardId,
            x: Coordinate,
            y: Coordinate
        })
    ])
)

export const BuildValidator = Compile(Build)

export function isBuild(action?: GameAction): action is Build {
    return action?.type === ActionType.Build
}

export class HydratedBuild extends HydratableAction<typeof Build> implements Build {
    declare type: ActionType.Build
    declare playerId: string
    declare cardId: number
    declare x: number
    declare y: number

    constructor(data: Build) {
        super(data, BuildValidator)
    }

    isValid(state: HydratedZarkCityGameState): boolean {
        if (!isTurnPlayer(state, this.playerId)) return false
        const space = { x: this.x, y: this.y }
        if (!isSpace(space) || state.board.territoryAt(space)) return false
        if (!isNumberCard(this.cardId) || !state.factionOf(this.playerId).holds(this.cardId))
            return false
        return neighbours(space).some((neighbour) =>
            state.board.occupies(state.factionOf(this.playerId).id, neighbour)
        )
    }

    apply(state: HydratedZarkCityGameState) {
        if (!this.isValid(state)) throw Error('Invalid Build action')
        state.factionOf(this.playerId).takeFromHand([this.cardId])
        state.board.addTerritory({ x: this.x, y: this.y, cardId: this.cardId })
    }
}

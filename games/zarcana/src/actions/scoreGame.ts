import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import { GameAction, HydratableAction } from '@tabletop/common'
import { Coordinate } from '@tabletop/card-territory'
import { ActionType } from '../definition/actions.js'
import { FactionId, isFaceDown } from '../model/board.js'
import { CardId } from '../model/cards.js'
import { EndReason, type HydratedZarcanaGameState } from '../model/gameState.js'

export type TurnedUp = Type.Static<typeof TurnedUp>
export const TurnedUp = Type.Object({ x: Coordinate, y: Coordinate, cardId: CardId })

export type ScoreGameMetadata = Type.Static<typeof ScoreGameMetadata>
export const ScoreGameMetadata = Type.Object({
    // The face-down cards on top of their spaces, turned up to be scored.
    turnedUp: Type.Array(TurnedUp),
    scores: Type.Array(Type.Object({ factionId: FactionId, score: Type.Integer() }))
})

// The game's end: face-down cards are turned up and every colour scores the territories it
// alone occupies.
export type ScoreGame = Type.Static<typeof ScoreGame>
export const ScoreGame = Type.Evaluate(
    Type.Intersect([
        GameAction,
        Type.Object({
            type: Type.Literal(ActionType.ScoreGame),
            revealsInfo: Type.Literal(true),
            metadata: Type.Optional(ScoreGameMetadata)
        })
    ])
)

export const ScoreGameValidator = Compile(ScoreGame)

export function isScoreGame(action?: GameAction): action is ScoreGame {
    return action?.type === ActionType.ScoreGame
}

export class HydratedScoreGame extends HydratableAction<typeof ScoreGame> implements ScoreGame {
    declare type: ActionType.ScoreGame
    declare revealsInfo: true
    declare metadata?: ScoreGameMetadata

    constructor(data: ScoreGame) {
        super(data, ScoreGameValidator)
    }

    apply(state: HydratedZarcanaGameState) {
        const turnedUp: TurnedUp[] = []
        for (const territory of state.board.territories) {
            const top = territory.layers.at(-1)
            if (top === undefined || !isFaceDown(top)) continue
            const cardId = state.revealLayer(top)
            territory.layers[territory.layers.length - 1] = cardId
            turnedUp.push({ x: territory.x, y: territory.y, cardId })
        }
        const scores = state.factions.map((faction) => ({
            factionId: faction.id,
            score: state.scoreOf(faction.id)
        }))
        state.finish(EndReason.Called)
        this.metadata = { turnedUp, scores }
    }
}

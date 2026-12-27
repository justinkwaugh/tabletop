import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import { HydratableAction, assertExists, GameAction, GameResult } from '@tabletop/common'
import { ActionType } from '../definition/actions.js'
import type { HydratedRoadsAndBoatsGameState } from '../model/gameState.js'

import { TurnReport, openProduction } from '../model/turn.js'
import { wealthOf, Wealth } from '../model/wealth.js'
import { Laid, RowScore, layBrick, wonderScores } from '../model/wonder.js'

export type StartTurn = Type.Static<typeof StartTurn>
export const StartTurn = Type.Evaluate(
    Type.Intersect([
        GameAction,
        Type.Object({
            type: Type.Literal(ActionType.StartTurn),
            metadata: Type.Optional(TurnReport)
        })
    ])
)

const StartTurnValidator = Compile(StartTurn)

export function isStartTurn(action?: GameAction): action is StartTurn {
    return action?.type === ActionType.StartTurn
}

export class HydratedStartTurn extends HydratableAction<typeof StartTurn> implements StartTurn {
    declare type: ActionType.StartTurn
    declare metadata?: TurnReport

    constructor(data: StartTurn) {
        super(data, StartTurnValidator)
    }

    apply(state: HydratedRoadsAndBoatsGameState) {
        this.metadata = openProduction(state)
    }
}

export type EndTurnDetails = Type.Static<typeof EndTurnDetails>
export const EndTurnDetails = Type.Object({ turn: Type.Integer(), laid: Laid })

export type EndTurn = Type.Static<typeof EndTurn>
export const EndTurn = Type.Evaluate(
    Type.Intersect([
        GameAction,
        Type.Object({
            type: Type.Literal(ActionType.EndTurn),
            metadata: Type.Optional(EndTurnDetails)
        })
    ])
)

const EndTurnValidator = Compile(EndTurn)

export function isEndTurn(action?: GameAction): action is EndTurn {
    return action?.type === ActionType.EndTurn
}

export class HydratedEndTurn extends HydratableAction<typeof EndTurn> implements EndTurn {
    declare type: ActionType.EndTurn
    declare metadata?: EndTurnDetails

    constructor(data: EndTurn) {
        super(data, EndTurnValidator)
    }

    apply(state: HydratedRoadsAndBoatsGameState) {
        this.metadata = { turn: state.turn, laid: layBrick(state, null) }
    }
}

export type FinishDetails = Type.Static<typeof FinishDetails>
export const FinishDetails = Type.Object({
    rows: Type.Array(RowScore),
    wealth: Type.Array(
        Type.Evaluate(Type.Intersect([Type.Object({ playerId: Type.String() }), Wealth]))
    )
})

export type FinishGame = Type.Static<typeof FinishGame>
export const FinishGame = Type.Evaluate(
    Type.Intersect([
        GameAction,
        Type.Object({
            type: Type.Literal(ActionType.FinishGame),
            metadata: Type.Optional(FinishDetails)
        })
    ])
)

const FinishGameValidator = Compile(FinishGame)

export function isFinishGame(action?: GameAction): action is FinishGame {
    return action?.type === ActionType.FinishGame
}

export class HydratedFinishGame extends HydratableAction<typeof FinishGame> implements FinishGame {
    declare type: ActionType.FinishGame
    declare metadata?: FinishDetails

    constructor(data: FinishGame) {
        super(data, FinishGameValidator)
    }

    apply(state: HydratedRoadsAndBoatsGameState) {
        const wealth = state.inOrder().map(({ playerId }) => ({
            playerId,
            ...wealthOf(state, playerId)
        }))
        const most = Math.max(...wealth.map(({ total }) => total))
        const tied = wealth.filter(({ total }) => total === most).map(({ playerId }) => playerId)
        // A tie goes to whoever stands nearest the temple (rulebook, Breaking ties).
        const winnerId = state.temple.find((playerId) => tied.includes(playerId))
        assertExists(winnerId, 'Somebody wins')
        state.winningPlayerIds = [winnerId]
        state.result = GameResult.Win
        this.metadata = { rows: wonderScores(state), wealth }
    }
}

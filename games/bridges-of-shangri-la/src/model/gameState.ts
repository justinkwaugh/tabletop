import {
    GameResult,
    GameState,
    HydratableGameState,
    HydratedTurnManager,
    PrngState
} from '@tabletop/common'
import { BridgesPlayerState, HydratedBridgesPlayerState } from './playerState.js'
import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import { Discipline } from '../definition/discipline.js'
import { MachineState } from '../definition/states.js'
import { Tiebreak } from '../definition/tiebreak.js'
import { BridgesGameBoard, HydratedBridgesGameBoard } from '../components/gameBoard.js'

export type BridgesGameState = Type.Static<typeof BridgesGameState>
export const BridgesGameState = Type.Evaluate(
    Type.Intersect([
        Type.Omit(GameState, ['players', 'machineState']),
        Type.Object({
            players: Type.Array(BridgesPlayerState),
            machineState: Type.Enum(MachineState),
            board: BridgesGameBoard,
            stones: Type.Number(),
            standardDeployment: Type.Optional(Type.Boolean()),
            tiebreak: Type.Optional(Type.Enum(Tiebreak))
        })
    ])
)

export const BridgesGameStateValidator = Compile(BridgesGameState)

export class HydratedBridgesGameState
    extends HydratableGameState<typeof BridgesGameState, HydratedBridgesPlayerState>
    implements BridgesGameState
{
    declare id: string
    declare gameId: string
    declare prng: PrngState
    declare activePlayerIds: string[]
    declare actionCount: number
    declare actionChecksum: number
    declare players: HydratedBridgesPlayerState[]
    declare turnManager: HydratedTurnManager
    declare machineState: MachineState
    declare result?: GameResult
    declare winningPlayerIds: string[]
    declare board: HydratedBridgesGameBoard
    declare stones: number
    declare standardDeployment?: boolean
    declare tiebreak?: Tiebreak

    constructor(data: BridgesGameState) {
        super(data, BridgesGameStateValidator)
        this.players = data.players.map((player) => new HydratedBridgesPlayerState(player))
        this.board = new HydratedBridgesGameBoard(data.board)
    }

    hasStones() {
        return this.stones > 0
    }

    isDeploying(playerId: string) {
        return (
            !this.standardDeployment &&
            this.turnManager.turnCount(playerId) < Object.values(Discipline).length
        )
    }

    deploymentPlacements(): number {
        return this.standardDeployment ? 0 : this.players.length * Object.values(Discipline).length
    }

    score() {
        for (const playerState of this.players) {
            playerState.score = this.board.numMastersForPlayer(playerState.playerId)
        }
    }
}

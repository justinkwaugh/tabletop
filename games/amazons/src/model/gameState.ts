import {
    assert,
    assertExists,
    Color,
    GameResult,
    GameState,
    HydratableGameState,
    HydratedTurnManager,
    PrngState
} from '@tabletop/common'
import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import { AmazonsPlayerState, HydratedAmazonsPlayerState } from './playerState.js'
import { MachineState } from '../definition/states.js'
import {
    AmazonId,
    amazonColor,
    AmazonsBoard,
    HydratedAmazonsBoard,
    otherColor,
    type AmazonColor
} from './board.js'
import { EndReason } from './ending.js'

export type AmazonsGameState = Type.Static<typeof AmazonsGameState>
export const AmazonsGameState = Type.Evaluate(
    Type.Intersect([
        Type.Omit(GameState, ['players', 'machineState']),
        Type.Object({
            players: Type.Array(AmazonsPlayerState, { minItems: 2, maxItems: 2 }),
            machineState: Type.Enum(MachineState),
            board: AmazonsBoard,
            // The amazon that moved this turn and has still to shoot.
            shooterId: Type.Optional(AmazonId)
        })
    ])
)

export const AmazonsGameStateValidator = Compile(AmazonsGameState)

export class HydratedAmazonsGameState
    extends HydratableGameState<typeof AmazonsGameState, HydratedAmazonsPlayerState>
    implements AmazonsGameState
{
    declare id: string
    declare gameId: string
    declare prng: PrngState
    declare activePlayerIds: string[]
    declare actionCount: number
    declare actionChecksum: number
    declare players: HydratedAmazonsPlayerState[]
    declare turnManager: HydratedTurnManager
    declare machineState: MachineState
    declare result?: GameResult
    declare winningPlayerIds: string[]
    declare board: HydratedAmazonsBoard
    declare shooterId?: AmazonId

    constructor(data: AmazonsGameState) {
        super(data, AmazonsGameStateValidator)
        this.players = data.players.map((player) => new HydratedAmazonsPlayerState(player))
        this.board = new HydratedAmazonsBoard(data.board)
    }

    colorOf(playerId: string): AmazonColor {
        const player = this.players.find((candidate) => candidate.playerId === playerId)
        assertExists(player, `No player ${playerId}`)
        return player.color
    }

    opponentOf(playerId: string): string {
        const opponent = this.players.find((candidate) => candidate.playerId !== playerId)
        assertExists(opponent, `No opponent for ${playerId}`)
        return opponent.playerId
    }

    owns(playerId: string, amazonId: AmazonId): boolean {
        return amazonColor(amazonId) === this.colorOf(playerId)
    }

    canMove(playerId: string): boolean {
        return this.board.canMove(this.colorOf(playerId))
    }

    // The pie rule: Black may take over White's opening turn, before Black's first move. Only
    // the second seat's first turn begins with one arrow down: a swap passes the turn back to
    // the first seat, then White, with the arrow still alone.
    swapIsOpen(): boolean {
        return (
            this.machineState === MachineState.MovingAmazon &&
            this.board.arrows.length === 1 &&
            this.shooterId === undefined &&
            this.turnManager.currentTurn()?.playerId === this.turnManager.turnOrder[1]
        )
    }

    swapColors() {
        for (const player of this.players) {
            player.color = otherColor(player.color)
        }
    }

    // With no first shot, White's opening turn is a move alone.
    isShotless(playerId: string): boolean {
        return this.colorOf(playerId) === Color.White && this.board.arrows.length === 0
    }

    moveAmazon(playerId: string, amazonId: AmazonId, to: number) {
        assert(this.owns(playerId, amazonId), `Amazon ${amazonId} is not ${playerId}'s`)
        assert(this.board.isEmpty(to), `${to} is not an empty square`)
        const from = this.board.moveAmazon(amazonId, to)
        this.shooterId = amazonId
        return from
    }

    // The opening move under no first shot ends the turn without an arrow.
    skipShot() {
        this.shooterId = undefined
    }

    shootArrow(to: number) {
        assertExists(this.shooterId, 'An arrow is shot by the amazon that just moved')
        assert(this.board.isEmpty(to), `${to} is not an empty square`)
        const from = this.board.amazon(this.shooterId).square
        const arrow = this.board.shoot(from, to)
        const shooterId = this.shooterId
        this.shooterId = undefined
        return { shooterId, arrow }
    }

    // Asked as the rules ask it after the last turn: whether the side due to move next could
    // not, and otherwise the board was sealed. The loser can be stuck either way: a sealing
    // turn can leave its own side no room.
    endReason(): EndReason {
        assert(this.result === GameResult.Win, 'The game has ended with a winner')
        const moverId = this.turnManager.lastPlayer()
        assertExists(moverId, 'The game ended on a turn')
        if (!this.canMove(this.opponentOf(moverId))) return EndReason.Blocked
        assert(this.board.territory().sealed, 'A game called on territory is sealed')
        return EndReason.Sealed
    }
}

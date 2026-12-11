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
            shooterId: Type.Optional(AmazonId),
            // Whether Black took over White's opening turn, which closes the pie rule.
            swapped: Type.Boolean()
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
    declare swapped: boolean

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

    playerWith(color: AmazonColor): string {
        const player = this.players.find((candidate) => candidate.color === color)
        assertExists(player, `No player plays ${color}`)
        return player.playerId
    }

    opponentOf(playerId: string): string {
        return this.playerWith(otherColor(this.colorOf(playerId)))
    }

    owns(playerId: string, amazonId: AmazonId): boolean {
        return amazonColor(amazonId) === this.colorOf(playerId)
    }

    canMove(playerId: string): boolean {
        return this.board.canMove(this.colorOf(playerId))
    }

    // The pie rule: Black may take over White's opening turn, before Black's first move.
    swapIsOpen(): boolean {
        return (
            !this.swapped &&
            this.machineState === MachineState.MovingAmazon &&
            this.board.arrows.length === 1 &&
            this.shooterId === undefined
        )
    }

    swapColors() {
        this.swapped = true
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
        return { shooterId, from, arrow }
    }

    endReason(): EndReason {
        assert(this.result === GameResult.Win, 'The game has ended with a winner')
        const [winnerId] = this.winningPlayerIds
        assertExists(winnerId, 'The game has a winner')
        if (!this.canMove(this.opponentOf(winnerId))) return EndReason.Blocked
        assert(this.board.territory().sealed, 'A game called on territory is sealed')
        return EndReason.Sealed
    }
}

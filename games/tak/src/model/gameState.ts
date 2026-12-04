import {
    assertExists,
    Color,
    GameResult,
    GameState,
    HydratableGameState,
    HydratedTurnManager,
    type OffsetCoordinates,
    PrngState
} from '@tabletop/common'
import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import { TakPlayerState, HydratedTakPlayerState } from './playerState.js'
import { MachineState } from '../definition/states.js'
import { TakBoard, HydratedTakBoard, PlacedAs, type StackMove } from './board.js'
import { PieceKind, type PieceColor } from './pieces.js'

// How the game ended: a road, or a count of flat stones once the board filled or a player placed
// their last piece. A tie on flats is a draw.
export enum EndedBy {
    Road = 'road',
    Flats = 'flats'
}

export type TakGameState = Type.Static<typeof TakGameState>
export const TakGameState = Type.Evaluate(
    Type.Intersect([
        Type.Omit(GameState, ['players', 'machineState']),
        Type.Object({
            players: Type.Array(TakPlayerState),
            machineState: Type.Enum(MachineState),
            board: TakBoard,
            endedBy: Type.Optional(Type.Enum(EndedBy))
        })
    ])
)

export const TakGameStateValidator = Compile(TakGameState)

export function otherColor(color: PieceColor): PieceColor {
    return color === Color.White ? Color.Black : Color.White
}

export function asPieceColor(color: Color): PieceColor {
    if (color === Color.White || color === Color.Black) return color
    throw Error(`Tak has no ${color} pieces`)
}

export class HydratedTakGameState
    extends HydratableGameState<typeof TakGameState, HydratedTakPlayerState>
    implements TakGameState
{
    declare id: string
    declare gameId: string
    declare prng: PrngState
    declare activePlayerIds: string[]
    declare actionCount: number
    declare actionChecksum: number
    declare players: HydratedTakPlayerState[]
    declare turnManager: HydratedTurnManager
    declare machineState: MachineState
    declare result?: GameResult
    declare winningPlayerIds: string[]
    declare board: HydratedTakBoard
    declare endedBy?: EndedBy

    constructor(data: TakGameState) {
        super(data, TakGameStateValidator)
        this.players = data.players.map((player) => new HydratedTakPlayerState(player))
        this.board = new HydratedTakBoard(data.board)
    }

    opponentOf(playerId: string): string {
        const opponent = this.players.find((player) => player.playerId !== playerId)
        assertExists(opponent, `No opponent for ${playerId}`)
        return opponent.playerId
    }

    colorOf(playerId: string): PieceColor {
        return asPieceColor(this.getPlayerState(playerId).color)
    }

    playerWith(color: PieceColor): string {
        const player = this.players.find((candidate) => candidate.color === color)
        assertExists(player, `No player has ${color}`)
        return player.playerId
    }

    // Rules, Setting Up: on each player's first turn they place one of the opponent's stones, flat.
    // Pieces never leave the board, so the opening is over once two pieces are down.
    isOpening(): boolean {
        return this.board.piecesOnBoard() < 2
    }

    // The colour of the piece a player's placement puts down.
    placedColor(playerId: string): PieceColor {
        const own = this.colorOf(playerId)
        return this.isOpening() ? otherColor(own) : own
    }

    canPlace(playerId: string, as: PlacedAs): boolean {
        if (this.isOpening() && as !== PlacedAs.Flat) return false
        const kind = as === PlacedAs.Capstone ? PieceKind.Capstone : PieceKind.Stone
        return this.board.nextPieceId(this.placedColor(playerId), kind) !== undefined
    }

    place(playerId: string, coords: OffsetCoordinates, as: PlacedAs): number {
        const kind = as === PlacedAs.Capstone ? PieceKind.Capstone : PieceKind.Stone
        const id = this.board.nextPieceId(this.placedColor(playerId), kind)
        assertExists(id, 'A piece left to place')
        this.board.place(coords, id, as === PlacedAs.Wall)
        return id
    }

    canMoveStack(playerId: string, from: OffsetCoordinates, move: StackMove): boolean {
        return (
            !this.isOpening() &&
            this.board.ownerAt(from) === this.colorOf(playerId) &&
            this.board.isLegalMove(from, move)
        )
    }

    movableStacks(playerId: string): OffsetCoordinates[] {
        if (this.isOpening()) return []
        return this.board
            .stacksOf(this.colorOf(playerId))
            .filter((from) => this.board.hasMoveFrom(from))
    }

    // Rules, Other Ways to Win: the game ends when either player has placed their last piece.
    isOutOfPieces(): boolean {
        return this.players.some(
            (player) => this.board.reserveCount(asPieceColor(player.color)) === 0
        )
    }

    // Komi goes to the second player, who plays Black.
    flatScore(color: PieceColor, komi: number): number {
        return this.board.flatCount(color) + (color === Color.Black ? komi : 0)
    }

    // Decides the game after a move, if it is over. A road wins; when one move makes roads for
    // both colours, the mover wins. Otherwise a full board or an empty reserve ends it on flats.
    settleAfter(moverId: string, komi: number): boolean {
        const mover = this.colorOf(moverId)
        const other = otherColor(mover)
        const roadColor = [mover, other].find((color) => this.board.hasRoad(color))
        if (roadColor !== undefined) {
            this.endedBy = EndedBy.Road
            this.winningPlayerIds = [this.playerWith(roadColor)]
            return true
        }
        if (!this.board.isFull() && !this.isOutOfPieces()) return false
        this.endedBy = EndedBy.Flats
        const white = this.flatScore(Color.White, komi)
        const black = this.flatScore(Color.Black, komi)
        this.winningPlayerIds =
            white === black
                ? this.players.map((player) => player.playerId)
                : [this.playerWith(white > black ? Color.White : Color.Black)]
        return true
    }

    // The rulebook's multi-game score: the board's area plus the winner's unplayed pieces.
    takScore(playerId: string): number {
        return this.board.size * this.board.size + this.board.reserveCount(this.colorOf(playerId))
    }

    // "Tak": the colour has a placement or a move that would make its road.
    threatensRoad(color: PieceColor): boolean {
        return this.threatenedRoads(color).next().done !== true
    }

    // The spaces of each road a placement or a move of the colour's would make, one at a time.
    *threatenedRoads(color: PieceColor): Generator<OffsetCoordinates[]> {
        const player = this.playerWith(color)
        if (this.isOpening()) return
        const placed =
            this.board.nextPieceId(color, PieceKind.Stone) ??
            this.board.nextPieceId(color, PieceKind.Capstone)
        if (placed !== undefined) {
            for (const coords of this.board.emptySpaces()) {
                const trial = this.board.copy()
                trial.place(coords, placed, false)
                const road = trial.roadOf(color)
                if (road !== undefined) yield road
            }
        }
        for (const from of this.board.stacksOf(this.colorOf(player))) {
            for (const move of this.board.movesFrom(from)) {
                const trial = this.board.copy()
                trial.moveStack(from, move)
                const road = trial.roadOf(color)
                if (road !== undefined) yield road
            }
        }
    }
}

import {
    assert,
    assertExists,
    GameResult,
    GameState,
    HydratableGameState,
    HydratedTurnManager,
    PrngState
} from '@tabletop/common'
import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import { KingsValleyPlayerState, HydratedKingsValleyPlayerState } from './playerState.js'
import { MachineState } from '../definition/states.js'
import {
    HydratedKingsValleyBoard,
    KingsValleyBoard,
    otherSide,
    type PieceId,
    type PillarId,
    type Slide
} from './board.js'
import type { Cell, Side } from './layouts.js'
import { EndReason, type GameEnding } from './ending.js'

export type KingsValleyGameState = Type.Static<typeof KingsValleyGameState>
export const KingsValleyGameState = Type.Evaluate(
    Type.Intersect([
        Type.Omit(GameState, ['players', 'machineState']),
        Type.Object({
            players: Type.Array(KingsValleyPlayerState, { minItems: 2, maxItems: 2 }),
            machineState: Type.Enum(MachineState),
            board: KingsValleyBoard
        })
    ])
)

export const KingsValleyGameStateValidator = Compile(KingsValleyGameState)

export class HydratedKingsValleyGameState
    extends HydratableGameState<typeof KingsValleyGameState, HydratedKingsValleyPlayerState>
    implements KingsValleyGameState
{
    declare id: string
    declare gameId: string
    declare prng: PrngState
    declare activePlayerIds: string[]
    declare actionCount: number
    declare actionChecksum: number
    declare players: HydratedKingsValleyPlayerState[]
    declare turnManager: HydratedTurnManager
    declare machineState: MachineState
    declare result?: GameResult
    declare winningPlayerIds: string[]
    declare board: HydratedKingsValleyBoard

    constructor(data: KingsValleyGameState) {
        super(data, KingsValleyGameStateValidator)
        this.players = data.players.map((player) => new HydratedKingsValleyPlayerState(player))
        this.board = new HydratedKingsValleyBoard(data.board)
    }

    sideOf(playerId: string): Side {
        return this.player(playerId).color
    }

    playerWith(side: Side): string {
        const player = this.players.find((candidate) => candidate.color === side)
        assertExists(player, `No player plays ${side}`)
        return player.playerId
    }

    opponentOf(playerId: string): string {
        return this.playerWith(otherSide(this.sideOf(playerId)))
    }

    owns(playerId: string, id: PieceId): boolean {
        return this.board.sideOf(id) === this.sideOf(playerId)
    }

    // Moves played so far, by both players.
    movesPlayed(): number {
        return Object.values(this.turnManager.turnCounts).reduce((sum, count) => sum + count, 0)
    }

    // The first player's first move must be a soldier.
    kingMayMove(playerId: string): boolean {
        return this.movesPlayed() > 0 || playerId !== this.turnManager.turnOrder[0]
    }

    mayMove(playerId: string, id: PieceId): boolean {
        return this.owns(playerId, id) && (!this.board.isKing(id) || this.kingMayMove(playerId))
    }

    // The slides each of a player's pieces may make now, by piece.
    movesFor(playerId: string): Map<PieceId, Slide[]> {
        const moves = new Map<PieceId, Slide[]>()
        for (const piece of this.board.piecesOf(this.sideOf(playerId))) {
            if (!this.mayMove(playerId, piece.id)) continue
            const slides = this.board.slides(piece.id)
            if (slides.length > 0) moves.set(piece.id, slides)
        }
        return moves
    }

    move(playerId: string, id: PieceId, to: Cell): Cell {
        assert(this.mayMove(playerId, id), `${playerId} may not move piece ${id}`)
        return this.board.move(id, to)
    }

    // Moon tokens left to a player: none outside the Moon Labyrinth.
    moonsOf(playerId: string): number {
        return this.player(playerId).moons ?? 0
    }

    // In the Moon Labyrinth, a player may spend a moon token to push a pillar stone instead of
    // moving a piece.
    pushesFor(playerId: string): Map<PillarId, Cell[]> {
        const pushes = new Map<PillarId, Cell[]>()
        if (this.moonsOf(playerId) === 0) return pushes
        for (const pillar of this.board.pillars) {
            const cells = this.board.pushes(pillar.id)
            if (cells.length > 0) pushes.set(pillar.id, cells)
        }
        return pushes
    }

    push(playerId: string, id: PillarId, to: Cell): Cell {
        const player = this.player(playerId)
        assertExists(player.moons, 'Only the Moon Labyrinth has pillars to push')
        assert(player.moons > 0, `${playerId} has no moon token to spend`)
        player.moons -= 1
        return this.board.push(id, to)
    }

    private player(playerId: string) {
        const player = this.players.find((candidate) => candidate.playerId === playerId)
        assertExists(player, `No player ${playerId}`)
        return player
    }

    // How the game ended, read from the final position.
    endReason(): EndReason {
        assert(this.result === GameResult.Win, 'The game has ended with a winner')
        const [winnerId] = this.winningPlayerIds
        assertExists(winnerId, 'The game has a winner')
        if (this.board.kingInValley(this.sideOf(winnerId))) return EndReason.Valley
        const loser = this.board.kingOf(this.sideOf(this.opponentOf(winnerId)))
        assert(
            !this.board.canMove(loser.id),
            "A game not won in the valley ends with the loser's king trapped"
        )
        return EndReason.Trapped
    }

    // After a move or push: the mover wins with their king in the valley; otherwise the player to move
    // next loses if their king cannot move, as their turn begins.
    endingAfterMove(moverId: string): GameEnding | undefined {
        if (this.board.kingInValley(this.sideOf(moverId))) {
            return { reason: EndReason.Valley, winnerId: moverId }
        }
        const nextId = this.opponentOf(moverId)
        if (!this.board.canMove(this.board.kingOf(this.sideOf(nextId)).id)) {
            return { reason: EndReason.Trapped, winnerId: moverId }
        }
        return undefined
    }
}

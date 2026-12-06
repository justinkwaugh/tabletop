import {
    assertExists,
    GameResult,
    GameState,
    HydratableGameState,
    HydratedTurnManager,
    PrngState,
    type AxialCoordinates
} from '@tabletop/common'
import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import { VoloPlayerState, HydratedVoloPlayerState } from './playerState.js'
import { MachineState } from '../definition/states.js'
import { VoloBoard, HydratedVoloBoard } from './board.js'
import { BIRDS_PER_COLOR, BirdColor } from './birds.js'

export enum EndReason {
    // The mover's birds became one flock.
    Flock = 'Flock',
    // Clearing regions left the mover's opponent with one flock.
    OpponentFlock = 'OpponentFlock',
    // Both players passed in a row.
    Passes = 'Passes'
}

export type VoloGameState = Type.Static<typeof VoloGameState>
export const VoloGameState = Type.Evaluate(
    Type.Intersect([
        Type.Omit(GameState, ['players', 'machineState']),
        Type.Object({
            players: Type.Array(VoloPlayerState, { minItems: 2, maxItems: 2 }),
            machineState: Type.Enum(MachineState),
            board: VoloBoard,
            // Whether the turn before the current one was a pass, forced or chosen.
            passedLastTurn: Type.Boolean(),
            endReason: Type.Optional(Type.Enum(EndReason))
        })
    ])
)

export const VoloGameStateValidator = Compile(VoloGameState)

export class HydratedVoloGameState
    extends HydratableGameState<typeof VoloGameState, HydratedVoloPlayerState>
    implements VoloGameState
{
    declare id: string
    declare gameId: string
    declare prng: PrngState
    declare activePlayerIds: string[]
    declare actionCount: number
    declare actionChecksum: number
    declare players: HydratedVoloPlayerState[]
    declare turnManager: HydratedTurnManager
    declare machineState: MachineState
    declare result?: GameResult
    declare winningPlayerIds: string[]
    declare board: HydratedVoloBoard
    declare passedLastTurn: boolean
    declare endReason?: EndReason

    constructor(data: VoloGameState) {
        super(data, VoloGameStateValidator)
        this.players = data.players.map((player) => new HydratedVoloPlayerState(player))
        this.board = new HydratedVoloBoard(data.board)
    }

    opponentOf(playerId: string): string {
        const opponent = this.players.find((player) => player.playerId !== playerId)
        assertExists(opponent, `No opponent for ${playerId}`)
        return opponent.playerId
    }

    birdsOf(playerId: string): BirdColor {
        return this.getPlayerState(playerId).birds
    }

    playerOf(color: BirdColor): string {
        const player = this.players.find((candidate) => candidate.birds === color)
        assertExists(player, `No player has the ${color} birds`)
        return player.playerId
    }

    // Birds a player has not yet added to the sky (or got back from a cleared region).
    supplyOf(playerId: string): number {
        return BIRDS_PER_COLOR - this.board.countOf(this.birdsOf(playerId))
    }

    placementsFor(playerId: string): AxialCoordinates[] {
        return this.supplyOf(playerId) > 0 ? this.board.placements(this.birdsOf(playerId)) : []
    }

    hasFlight(playerId: string): boolean {
        return this.board.hasFlight(this.birdsOf(playerId))
    }

    // Whether the player has any legal action at all; a player without one passes.
    canAct(playerId: string): boolean {
        return this.placementsFor(playerId).length > 0 || this.hasFlight(playerId)
    }

    // A player may choose to pass when they have no flight and every point they could add a bird
    // to lies in a region of their own, one the opponent has no open path to.
    canPass(playerId: string): boolean {
        const placements = this.placementsFor(playerId)
        if (placements.length === 0 || this.hasFlight(playerId)) return false
        const own = this.board.ownRegionPoints(this.birdsOf(playerId))
        return placements.every((point) =>
            own.some((coords) => coords.q === point.q && coords.r === point.r)
        )
    }

    // The opponent's regions after a player's move, as bird numbers; two or more must be cleared.
    opponentRegions(playerId: string): number[][] {
        return this.board.regionsOf(this.birdsOf(this.opponentOf(playerId)))
    }

    // The same regions with every point each covers, for showing them.
    opponentRegionAreas(playerId: string): { points: AxialCoordinates[]; birds: number[] }[] {
        return this.board.regionAreasOf(this.birdsOf(this.opponentOf(playerId)))
    }

    hasOneFlock(playerId: string): boolean {
        return this.board.isOneFlock(this.birdsOf(playerId))
    }

    declareWinner(playerId: string, reason: EndReason) {
        this.winningPlayerIds = [playerId]
        this.endReason = reason
    }

    // A draw: the platform records it with both players as winners.
    declareDraw() {
        this.winningPlayerIds = this.players.map((player) => player.playerId)
        this.endReason = EndReason.Passes
    }
}

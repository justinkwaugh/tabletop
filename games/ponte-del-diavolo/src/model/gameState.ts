import {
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
import { PontePlayerState, HydratedPontePlayerState } from './playerState.js'
import { MachineState } from '../definition/states.js'
import { HydratedPonteBoard, PonteBoard } from './board.js'
import { DARK, LIGHT, type TileColor } from './tile.js'

export type PonteGameState = Type.Static<typeof PonteGameState>
export const PonteGameState = Type.Evaluate(
    Type.Intersect([
        Type.Omit(GameState, ['players', 'machineState']),
        Type.Object({
            players: Type.Array(PontePlayerState),
            machineState: Type.Enum(MachineState),
            board: PonteBoard,
            // Whether the second player took light after the opening, which closes the swap.
            swapped: Type.Boolean(),
            // Whether light has passed, leaving dark one last turn.
            lightPassed: Type.Boolean()
        })
    ])
)

export const PonteGameStateValidator = Compile(PonteGameState)

// What decides the game, in order: points, then islands, then bridges.
export type Standing = { points: number; islands: number; bridges: number }

export class HydratedPonteGameState
    extends HydratableGameState<typeof PonteGameState, HydratedPontePlayerState>
    implements PonteGameState
{
    declare id: string
    declare gameId: string
    declare prng: PrngState
    declare activePlayerIds: string[]
    declare actionCount: number
    declare actionChecksum: number
    declare players: HydratedPontePlayerState[]
    declare turnManager: HydratedTurnManager
    declare machineState: MachineState
    declare result?: GameResult
    declare winningPlayerIds: string[]
    declare board: HydratedPonteBoard
    declare swapped: boolean
    declare lightPassed: boolean

    constructor(data: PonteGameState) {
        super(data, PonteGameStateValidator)
        this.players = data.players.map((player) => new HydratedPontePlayerState(player))
        this.board = new HydratedPonteBoard(data.board)
    }

    colorOf(playerId: string): TileColor {
        const player = this.players.find((candidate) => candidate.playerId === playerId)
        assertExists(player, `No player ${playerId}`)
        return player.color === Color.White ? LIGHT : DARK
    }

    playerOf(color: TileColor): string {
        const player = this.players.find((candidate) => this.colorOf(candidate.playerId) === color)
        assertExists(player, `No player plays ${color}`)
        return player.playerId
    }

    otherPlayer(playerId: string): string {
        const other = this.players.find((player) => player.playerId !== playerId)
        assertExists(other, 'Ponte del Diavolo needs two players')
        return other.playerId
    }

    // The swap answers the opening's two light tiles, before anything else is played.
    swapIsOpen(): boolean {
        return (
            !this.swapped &&
            this.board.tiles.length === 2 &&
            this.board.bridges.length === 0 &&
            this.machineState === MachineState.Building
        )
    }

    swapColors() {
        this.swapped = true
        for (const player of this.players) {
            player.color = player.color === Color.White ? Color.Red : Color.White
        }
    }

    // Whether the player can place two tiles, which is all that keeps them from passing.
    canPlaceTwo(playerId: string): boolean {
        return this.board.layout.canPlaceTwo(this.colorOf(playerId))
    }

    // Whether the player has any move at all: two tiles or a bridge.
    canMove(playerId: string): boolean {
        const color = this.colorOf(playerId)
        return this.board.layout.canPlaceTwo(color) || this.board.layout.canBuildBridge(color)
    }

    standing(playerId: string): Standing {
        const color = this.colorOf(playerId)
        const layout = this.board.layout
        return {
            points: layout.score(color),
            islands: layout.islandCount(color),
            bridges: layout.bridgeCount(color)
        }
    }

    // The players who lead on points, then islands, then bridges: one winner, or both on a draw.
    leaders(): string[] {
        const standings = this.players.map((player) => ({
            playerId: player.playerId,
            standing: this.standing(player.playerId)
        }))
        const [a, b] = standings
        assertExists(b, 'Ponte del Diavolo needs two players')
        const order = (['points', 'islands', 'bridges'] as const)
            .map((key) => a.standing[key] - b.standing[key])
            .find((difference) => difference !== 0)
        if (order === undefined) return [a.playerId, b.playerId]
        return [order > 0 ? a.playerId : b.playerId]
    }
}

import {
    ActionSource,
    defaultGameConfig,
    GameEngine,
    PlayerStatus,
    type GameAction
} from '@tabletop/common'
import { Definition } from '../definition.js'
import { PonteRuntime } from '../runtime.js'
import { PonteInfo } from '../info.js'
import type { FirstPlayer } from '../config.js'
import type { BoardSize } from '../../model/boardSize.js'
import { emptyBoard } from '../../model/board.js'
import { MachineState } from '../states.js'
import { ActionType } from '../actions.js'
import { HydratedPonteGameState, type PonteGameState } from '../../model/gameState.js'

export const engine = new GameEngine(PonteRuntime)

export const MASTER_SEED = '0123456789abcdef0123456789abcdef'

export type PonteConfig = { pieRule?: boolean; firstPlayer?: FirstPlayer }

// A just-started game moved onto an empty board of the given size, as a game begun on the 8 × 8
// or 12 × 12 board, before only 10 × 10 was offered, would be.
export function onBoard(state: PonteGameState, size: BoardSize): PonteGameState {
    return { ...state, board: emptyBoard(size) }
}

// `userIds` gives seats a user; the game's creator is the user `ownerId`.
export function createGame(
    config: PonteConfig = {},
    playerIds: string[] = ['light', 'dark'],
    owner: { ownerId: string; userIds: Record<string, string> } = { ownerId: 'owner', userIds: {} }
) {
    return PonteRuntime.initializer.initializeGame(
        {
            id: 'ponte-test',
            typeId: 'ponte-del-diavolo',
            ownerId: owner.ownerId,
            seed: 5,
            config: { ...defaultGameConfig(PonteInfo.configurator?.options ?? []), ...config },
            players: playerIds.map((id) => ({
                id,
                name: id,
                userId: owner.userIds[id],
                isHuman: true,
                status: PlayerStatus.Joined
            }))
        },
        Definition
    )
}

export type PonteGame = ReturnType<typeof createGame>

let counter = 0
export function actionBase(game: PonteGame, playerId: string) {
    counter += 1
    return { id: `a${counter}`, gameId: game.id, source: ActionSource.User, playerId }
}

export function execute(game: PonteGame, state: PonteGameState, action: GameAction) {
    return engine.executeCanonicalAction({ game, state, action }).updatedState
}

// Every action the player to act may take.
export function legalActions(game: PonteGame, state: PonteGameState): GameAction[] {
    const hydrated = new HydratedPonteGameState(state)
    const [playerId] = state.activePlayerIds
    const color = hydrated.colorOf(playerId)
    const board = hydrated.board
    const base = () => actionBase(game, playerId)
    if (state.machineState === MachineState.PlacingSecondTile) {
        return board
            .placements(color)
            .map((square) => ({ ...base(), type: ActionType.PlaceTile, square }))
    }
    const tiles = board
        .firstPlacements(color)
        .map((square) => ({ ...base(), type: ActionType.PlaceTile, square }))
    const bridges = board
        .bridgeOptions(color)
        .map(([from, to]) => ({ ...base(), type: ActionType.BuildBridge, from, to }))
    const pass = tiles.length === 0 ? [{ ...base(), type: ActionType.Pass }] : []
    const swap =
        game.config.pieRule === true && hydrated.swapIsOpen()
            ? [{ ...base(), type: ActionType.SwapColors }]
            : []
    return [...tiles, ...bridges, ...pass, ...swap]
}

// Plays legal actions chosen by a seeded generator until the game ends. Tiles are chosen as
// often as bridges, so boards fill as well as link up.
export function playToEnd(game: PonteGame, state: PonteGameState, seed: number): PonteGameState {
    let value = seed + 1
    const choose = <T>(options: T[]): T => {
        value = (value * 1103515245 + 12345) % 2147483648
        return options[value % options.length]
    }
    let steps = 0
    while (state.machineState !== MachineState.EndOfGame) {
        const actions = legalActions(game, state)
        if (actions.length === 0) throw Error(`No legal action after ${steps} steps`)
        const kinds = [...new Set(actions.map((action) => action.type))]
        const kind = choose(kinds)
        state = execute(game, state, choose(actions.filter((action) => action.type === kind)))
        steps += 1
        if (steps > 1000) throw Error('The playout did not end')
    }
    return state
}

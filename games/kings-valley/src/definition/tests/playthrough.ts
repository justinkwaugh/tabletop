import {
    ActionSource,
    defaultGameConfig,
    GameEngine,
    PlayerStatus,
    type GameAction
} from '@tabletop/common'
import { Definition } from '../definition.js'
import { KingsValleyRuntime } from '../runtime.js'
import { KingsValleyInfo } from '../info.js'
import type { FirstPlayer } from '../config.js'
import type { Layout } from '../../model/layouts.js'
import type { Setup } from '../../model/setups.js'
import { MachineState } from '../states.js'
import { ActionType } from '../actions.js'
import { isMovePiece } from '../../actions/movePiece.js'
import { HydratedKingsValleyGameState, type KingsValleyGameState } from '../../model/gameState.js'

export const engine = new GameEngine(KingsValleyRuntime)

export const MASTER_SEED = '0123456789abcdef0123456789abcdef'

export type KingsValleyConfig = { board?: Layout; setup?: Setup; firstPlayer?: FirstPlayer }

// `userIds` gives seats a user; the game's creator is the user `ownerId`.
export function createGame(
    config: KingsValleyConfig = {},
    playerIds: string[] = ['light', 'dark'],
    owner: { ownerId: string; userIds: Record<string, string> } = { ownerId: 'owner', userIds: {} }
) {
    return KingsValleyRuntime.initializer.initializeGame(
        {
            id: 'kings-valley-test',
            typeId: 'kings-valley',
            ownerId: owner.ownerId,
            seed: 5,
            config: {
                ...defaultGameConfig(KingsValleyInfo.configurator?.options ?? []),
                ...config
            },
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

export type KingsValleyGame = ReturnType<typeof createGame>

let counter = 0
export function actionBase(game: KingsValleyGame, playerId: string) {
    counter += 1
    return { id: `a${counter}`, gameId: game.id, source: ActionSource.User, playerId }
}

export function execute(game: KingsValleyGame, state: KingsValleyGameState, action: GameAction) {
    return engine.executeCanonicalAction({ game, state, action }).updatedState
}

// Every move the player to act may make.
export function legalActions(game: KingsValleyGame, state: KingsValleyGameState): GameAction[] {
    const hydrated = new HydratedKingsValleyGameState(state)
    const [playerId] = state.activePlayerIds
    const moves = [...hydrated.movesFor(playerId)].flatMap(([pieceId, slides]) =>
        slides.map((slide) => ({
            ...actionBase(game, playerId),
            type: ActionType.MovePiece,
            pieceId,
            to: slide.to
        }))
    )
    const pushes = [...hydrated.pushesFor(playerId)].flatMap(([pillarId, cells]) =>
        cells.map((to) => ({
            ...actionBase(game, playerId),
            type: ActionType.PushPillar,
            pillarId,
            to
        }))
    )
    return [...moves, ...pushes]
}

// Plays moves chosen by a seeded generator until the game ends, taking the valley when it can.
export function playToEnd(
    game: KingsValleyGame,
    state: KingsValleyGameState,
    seed: number
): KingsValleyGameState {
    let value = seed + 1
    const choose = <T>(options: T[]): T => {
        value = (value * 1103515245 + 12345) % 2147483648
        return options[value % options.length]
    }
    let steps = 0
    while (state.machineState !== MachineState.EndOfGame) {
        const actions = legalActions(game, state)
        if (actions.length === 0) throw Error(`No legal move after ${steps} moves`)
        const valley = new HydratedKingsValleyGameState(state).board.geometry.valley
        const winning = actions.find((action) => isMovePiece(action) && action.to === valley)
        state = execute(game, state, winning ?? choose(actions))
        steps += 1
        if (steps > 2000) throw Error('The playout did not end')
    }
    return state
}

import {
    ActionSource,
    defaultGameConfig,
    GameEngine,
    PlayerStatus,
    type GameAction
} from '@tabletop/common'
import { Definition } from '../definition.js'
import { StreetcarRuntime } from '../runtime.js'
import { StreetcarInfo } from '../info.js'
import type { FirstPlayer } from '../config.js'
import type { LinePenalty } from '../../model/penalty.js'
import { MachineState } from '../states.js'
import { ActionType } from '../actions.js'
import { HydratedStreetcarGameState, type StreetcarGameState } from '../../model/gameState.js'

export const engine = new GameEngine(StreetcarRuntime)

export const MASTER_SEED = '0123456789abcdef0123456789abcdef'

export type StreetcarConfig = { penalty?: LinePenalty; firstPlayer?: FirstPlayer }

// `userIds` gives seats a user; the game's creator is the user `ownerId`.
export function createGame(
    config: StreetcarConfig = {},
    playerIds: string[] = ['red', 'purple'],
    owner: { ownerId: string; userIds: Record<string, string> } = { ownerId: 'owner', userIds: {} }
) {
    return StreetcarRuntime.initializer.initializeGame(
        {
            id: 'streetcar-test',
            typeId: 'streetcar-suburb',
            ownerId: owner.ownerId,
            seed: 5,
            config: { ...defaultGameConfig(StreetcarInfo.configurator?.options ?? []), ...config },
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

export type StreetcarGame = ReturnType<typeof createGame>

let counter = 0
export function actionBase(game: StreetcarGame, playerId: string) {
    counter += 1
    return { id: `a${counter}`, gameId: game.id, source: ActionSource.User, playerId }
}

export function execute(game: StreetcarGame, state: StreetcarGameState, action: GameAction) {
    return engine.executeCanonicalAction({ game, state, action }).updatedState
}

// Every action the player to act may take.
export function legalActions(game: StreetcarGame, state: StreetcarGameState): GameAction[] {
    const hydrated = new HydratedStreetcarGameState(state)
    const [playerId] = state.activePlayerIds
    const base = () => actionBase(game, playerId)
    const lines = hydrated
        .drawableEdges(playerId)
        .map((edge) => ({ ...base(), type: ActionType.DrawLine, edge }))
    const houses = hydrated.mayRemove()
        ? hydrated.board
              .removableHouses()
              .map((house) => ({ ...base(), type: ActionType.RemoveHouse, cell: house.cell }))
        : []
    return [...lines, ...houses]
}

// Plays legal actions chosen by a seeded generator until the game ends, drawing lines and taking
// houses equally often.
export function playToEnd(
    game: StreetcarGame,
    state: StreetcarGameState,
    seed: number
): StreetcarGameState {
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
        if (steps > 500) throw Error('The playout did not end')
    }
    return state
}

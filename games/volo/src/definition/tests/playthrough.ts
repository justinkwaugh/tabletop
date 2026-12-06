import {
    ActionSource,
    defaultGameConfig,
    GameEngine,
    PlayerStatus,
    type GameAction
} from '@tabletop/common'
import { Definition } from '../definition.js'
import { VoloRuntime } from '../runtime.js'
import { VoloInfo } from '../info.js'
import type { FirstPlayer } from '../config.js'
import { MachineState } from '../states.js'
import { ActionType } from '../actions.js'
import { HydratedVoloGameState, type VoloGameState } from '../../model/gameState.js'

export const engine = new GameEngine(VoloRuntime)

// A fixed master seed, so the draw for seats is the same on every run.
export const MASTER_SEED = '0123456789abcdef0123456789abcdef'

export function createGame(
    playerIds: string[] = ['alice', 'bob'],
    options: {
        firstPlayer?: FirstPlayer
        ownerId?: string
        userIds?: Record<string, string>
    } = {}
) {
    return VoloRuntime.initializer.initializeGame(
        {
            id: 'volo-test',
            typeId: 'volo',
            ownerId: options.ownerId ?? 'owner',
            seed: 5,
            config: {
                ...defaultGameConfig(VoloInfo.configurator?.options ?? []),
                ...(options.firstPlayer === undefined ? {} : { firstPlayer: options.firstPlayer })
            },
            players: playerIds.map((id) => ({
                id,
                name: id,
                userId: options.userIds?.[id],
                isHuman: true,
                status: PlayerStatus.Joined
            }))
        },
        Definition
    )
}

export type VoloGame = ReturnType<typeof createGame>

let counter = 0
export function actionBase(game: VoloGame, playerId: string) {
    counter += 1
    return { id: `a${counter}`, gameId: game.id, source: ActionSource.User, playerId }
}

export function execute(game: VoloGame, state: VoloGameState, action: GameAction) {
    return engine.executeCanonicalAction({ game, state, action }).updatedState
}

// Every action the player to act may take.
export function legalActions(game: VoloGame, state: VoloGameState): GameAction[] {
    const hydrated = new HydratedVoloGameState(state)
    const [playerId] = state.activePlayerIds
    if (state.machineState === MachineState.ClearingRegions) {
        return hydrated.opponentRegions(playerId).map((region) => {
            const bird = hydrated.board.birds.find((candidate) => candidate.id === region[0])
            if (bird === undefined) throw Error('A region holds birds')
            return {
                ...actionBase(game, playerId),
                type: ActionType.KeepRegion,
                coords: bird.coords
            }
        })
    }
    const adds = hydrated.placementsFor(playerId).map((coords) => ({
        ...actionBase(game, playerId),
        type: ActionType.AddBird,
        coords
    }))
    const flights = [...hydrated.board.flightsOf(hydrated.birdsOf(playerId))].map((flight) => ({
        ...actionBase(game, playerId),
        type: ActionType.Fly,
        ...flight
    }))
    const pass = hydrated.canPass(playerId)
        ? [{ ...actionBase(game, playerId), type: ActionType.Pass }]
        : []
    return [...adds, ...flights, ...pass]
}

// Plays legal actions chosen by a seeded generator until the game ends. Flights are preferred
// once in a while so games end by joining flocks rather than by filling the sky.
export function playToEnd(game: VoloGame, state: VoloGameState, seed: number): VoloGameState {
    let value = seed + 1
    const random = () => {
        value = (value * 1103515245 + 12345) % 2147483648
        return value / 2147483648
    }
    const choose = <T>(options: T[]): T => options[Math.floor(random() * options.length)]
    let steps = 0
    while (state.machineState !== MachineState.EndOfGame) {
        const actions = legalActions(game, state)
        if (actions.length === 0) throw Error(`No legal action after ${steps} steps`)
        const flights = actions.filter((action) => action.type === ActionType.Fly)
        state = execute(
            game,
            state,
            flights.length > 0 && random() < 0.5 ? choose(flights) : choose(actions)
        )
        steps += 1
        if (steps >= 3000) throw Error('The playout did not end')
    }
    return state
}

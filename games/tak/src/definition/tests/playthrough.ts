import {
    ActionSource,
    defaultGameConfig,
    GameEngine,
    PlayerStatus,
    type GameAction
} from '@tabletop/common'
import { Definition } from '../definition.js'
import { TakRuntime } from '../runtime.js'
import { TakInfo } from '../info.js'
import type { FirstPlayer } from '../config.js'
import { MachineState } from '../states.js'
import { ActionType } from '../actions.js'
import { HydratedTakGameState, type TakGameState } from '../../model/gameState.js'
import { PlacedAs } from '../../model/board.js'

export const engine = new GameEngine(TakRuntime)

export const MASTER_SEED = '0123456789abcdef0123456789abcdef'

export type TakConfig = { size?: string; komi?: string; whitePlayer?: FirstPlayer }

// `userIds` gives seats a user; the game's creator is the user `ownerId`.
export function createGame(
    config: TakConfig = {},
    playerIds: string[] = ['white', 'black'],
    owner: { ownerId: string; userIds: Record<string, string> } = { ownerId: 'owner', userIds: {} }
) {
    return TakRuntime.initializer.initializeGame(
        {
            id: 'tak-test',
            typeId: 'tak',
            ownerId: owner.ownerId,
            seed: 5,
            config: { ...defaultGameConfig(TakInfo.configurator?.options ?? []), ...config },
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

export type TakGame = ReturnType<typeof createGame>

let counter = 0
export function actionBase(game: TakGame, playerId: string) {
    counter += 1
    return { id: `a${counter}`, gameId: game.id, source: ActionSource.User, playerId }
}

export function execute(game: TakGame, state: TakGameState, action: GameAction) {
    return engine.executeCanonicalAction({ game, state, action }).updatedState
}

// Every action the player to act may take.
export function legalActions(game: TakGame, state: TakGameState): GameAction[] {
    const hydrated = new HydratedTakGameState(state)
    const [playerId] = state.activePlayerIds
    const placements = Object.values(PlacedAs)
        .filter((as) => hydrated.canPlace(playerId, as))
        .flatMap((as) =>
            hydrated.board.emptySpaces().map((coords) => ({
                ...actionBase(game, playerId),
                type: ActionType.PlacePiece,
                coords,
                as
            }))
        )
    const moves = hydrated.movableStacks(playerId).flatMap((from) =>
        [...hydrated.board.movesFrom(from)].map((move) => ({
            ...actionBase(game, playerId),
            type: ActionType.MoveStack,
            from,
            direction: move.direction,
            drops: move.drops
        }))
    )
    return [...placements, ...moves]
}

// Plays legal actions chosen by a seeded generator until the game ends. A quarter of the turns move
// a stack and the rest place, so stacks grow while the board still fills and games reach both
// endings.
function placementsOrAll(actions: GameAction[]): GameAction[] {
    const placements = actions.filter((action) => action.type === ActionType.PlacePiece)
    return placements.length > 0 ? placements : actions
}

export function playToEnd(game: TakGame, state: TakGameState, seed: number): TakGameState {
    let value = seed + 1
    const next = () => {
        value = (value * 1103515245 + 12345) % 2147483648
        // The low bits of this generator repeat every few steps; the high ones do not.
        return Math.floor(value / 65536)
    }
    const choose = <T>(options: T[]): T => options[next() % options.length]
    let steps = 0
    while (state.machineState !== MachineState.EndOfGame) {
        const actions = legalActions(game, state)
        if (actions.length === 0) throw Error(`No legal action after ${steps} steps`)
        const moves = actions.filter((action) => action.type === ActionType.MoveStack)
        const pool = moves.length > 0 && next() % 4 === 0 ? moves : placementsOrAll(actions)
        state = execute(game, state, choose(pool))
        steps += 1
        if (steps >= 2000) throw Error('The playout did not end')
    }
    return state
}

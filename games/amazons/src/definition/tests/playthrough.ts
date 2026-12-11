import {
    ActionSource,
    defaultGameConfig,
    GameEngine,
    PlayerStatus,
    type GameAction
} from '@tabletop/common'
import { Definition } from '../definition.js'
import { AmazonsRuntime } from '../runtime.js'
import { AmazonsInfo } from '../info.js'
import { Opening, type WhitePlayer } from '../config.js'
import type { Setup } from '../../model/setups.js'
import { MachineState } from '../states.js'
import { ActionType } from '../actions.js'
import { HydratedAmazonsGameState, type AmazonsGameState } from '../../model/gameState.js'
import { MOST_ARROWS } from '../../model/board.js'

export const engine = new GameEngine(AmazonsRuntime)

export const MASTER_SEED = '0123456789abcdef0123456789abcdef'

export type AmazonsConfig = {
    setup?: Setup
    opening?: Opening
    whitePlayer?: WhitePlayer
    endWhenSealed?: boolean
}

// `userIds` gives seats a user; the game's creator is the user `ownerId`.
export function createGame(
    config: AmazonsConfig = {},
    playerIds: string[] = ['white', 'black'],
    owner: { ownerId: string; userIds: Record<string, string> } = { ownerId: 'owner', userIds: {} }
) {
    return AmazonsRuntime.initializer.initializeGame(
        {
            id: 'amazons-test',
            typeId: 'amazons',
            ownerId: owner.ownerId,
            seed: 5,
            config: { ...defaultGameConfig(AmazonsInfo.configurator?.options ?? []), ...config },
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

export type AmazonsGame = ReturnType<typeof createGame>

let counter = 0
export function actionBase(game: AmazonsGame, playerId: string) {
    counter += 1
    return { id: `a${counter}`, gameId: game.id, source: ActionSource.User, playerId }
}

export function execute(game: AmazonsGame, state: AmazonsGameState, action: GameAction) {
    return engine.executeCanonicalAction({ game, state, action }).updatedState
}

// Every action the player to act may take.
export function legalActions(game: AmazonsGame, state: AmazonsGameState): GameAction[] {
    const hydrated = new HydratedAmazonsGameState(state)
    const [playerId] = state.activePlayerIds
    const base = () => actionBase(game, playerId)
    if (state.machineState === MachineState.ShootingArrow) {
        const shooterId = hydrated.shooterId
        if (shooterId === undefined) throw Error('No amazon to shoot')
        return hydrated.board
            .reachFrom(hydrated.board.amazon(shooterId).square)
            .map((to) => ({ ...base(), type: ActionType.ShootArrow, to }))
    }
    const moves: GameAction[] = hydrated.board
        .amazonsOf(hydrated.colorOf(playerId))
        .flatMap((amazon) =>
            hydrated.board.reachFrom(amazon.square).map((to) => ({
                ...base(),
                type: ActionType.MoveAmazon,
                amazonId: amazon.id,
                to
            }))
        )
    return game.config.opening === Opening.PieRule && hydrated.swapIsOpen()
        ? [...moves, { ...base(), type: ActionType.SwapColors }]
        : moves
}

// Plays legal actions chosen by a seeded generator until the game ends.
export function playToEnd(
    game: AmazonsGame,
    state: AmazonsGameState,
    seed: number
): AmazonsGameState {
    let value = seed + 1
    const choose = <T>(options: T[]): T => {
        value = (value * 1103515245 + 12345) % 2147483648
        return options[value % options.length]
    }
    let steps = 0
    while (state.machineState !== MachineState.EndOfGame) {
        const actions = legalActions(game, state)
        if (actions.length === 0) throw Error(`No legal action after ${steps} steps`)
        state = execute(game, state, choose(actions))
        steps += 1
        // A move and a shot for every square, and a swap.
        if (steps > 2 * MOST_ARROWS + 2) throw Error('The playout did not end')
    }
    return state
}

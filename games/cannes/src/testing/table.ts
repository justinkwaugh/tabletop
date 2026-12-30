import {
    ActionSource,
    assertExists,
    defaultGameConfig,
    type Game,
    type GameAction,
    type GameConfig,
    GameEngine,
    PlayerStatus,
    type StartingPositionAssignment
} from '@tabletop/common'
import type { ActionType } from '../definition/actions.js'
import { Definition } from '../definition/definition.js'
import { CannesInfo } from '../definition/info.js'
import { CannesRuntime } from '../definition/runtime.js'
import { type CannesProjectedState, HydratedCannesGameState } from '../model/gameState.js'

export const engine = new GameEngine(CannesRuntime)

export function createGame(
    playerIds: readonly string[],
    { config, seed = 5 }: { config?: GameConfig; seed?: number } = {}
) {
    return CannesRuntime.initializer.initializeGame(
        {
            id: 'cannes-test',
            typeId: 'cannes',
            ownerId: 'owner',
            seed,
            config: { ...defaultGameConfig(CannesInfo.configurator?.options ?? []), ...config },
            players: playerIds.map((id) => ({
                id,
                name: id,
                isHuman: true,
                status: PlayerStatus.Joined
            }))
        },
        Definition
    )
}

export class Table {
    readonly game: Game
    // Set up by hand, with no actions behind it.
    arranged = false
    state: CannesProjectedState
    readonly actions: GameAction[] = []

    constructor(
        playerIds: readonly string[] = ['ann', 'bob', 'cas', 'dee'],
        options: {
            config?: GameConfig
            seed?: number
            startingPositions?: StartingPositionAssignment
        } = {}
    ) {
        const created = createGame(playerIds, options)
        const { startedGame, initialState } = engine.startGame(created, {
            masterSeed: (created.seed ?? 0).toString(16).padStart(32, '0'),
            ...(options.startingPositions && { startingPositions: options.startingPositions })
        })
        this.game = startedGame
        this.state = initialState
    }

    get hydrated(): HydratedCannesGameState {
        return new HydratedCannesGameState(structuredClone(this.state))
    }

    get actor(): string {
        const [playerId] = this.state.activePlayerIds
        assertExists(playerId, 'Somebody must act')
        return playerId
    }

    arrange(change: (state: CannesProjectedState) => void): this {
        const state = structuredClone(this.state)
        change(state)
        this.state = state
        this.arranged = true
        return this
    }

    act(type: ActionType, fields: object = {}, playerId = this.actor): this {
        const { updatedState, processedActions } = this.execute(type, fields, playerId)
        this.state = updatedState
        this.actions.push(...processedActions)
        return this
    }

    accepts(type: ActionType, fields: object = {}, playerId = this.actor): boolean {
        try {
            this.execute(type, fields, playerId)
            return true
        } catch {
            return false
        }
    }

    private execute(type: ActionType, fields: object, playerId: string) {
        const action = {
            id: `action-${this.state.actionCount}`,
            gameId: this.game.id,
            source: ActionSource.User,
            playerId,
            type,
            ...fields
        }
        return engine.executeCanonicalAction({ game: this.game, state: this.state, action })
    }
}

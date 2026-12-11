import {
    ActionSource,
    GameEngine,
    PlayerStatus,
    assertExists,
    type Game,
    type GameAction
} from '@tabletop/common'
import type { ActionType } from '../definition/actions.js'
import { Definition } from '../definition/definition.js'
import { UrRuntime } from '../definition/runtime.js'
import { HydratedUrGameState, type UrGameState } from '../model/gameState.js'

export const engine = new GameEngine(UrRuntime)
export const masterSeed = '0123456789abcdef0123456789abcdef'

export const SEATS = ['Ninsun', 'Gudea', 'Enheduanna', 'Ishbi', 'Kubaba', 'Lugal'] as const

export function createGame(count: number, seed = 11): Game {
    return UrRuntime.initializer.initializeGame(
        {
            id: 'ur-test',
            typeId: Definition.info.id,
            ownerId: 'owner',
            seed,
            config: {},
            players: SEATS.slice(0, count).map((name) => ({
                id: name.toLowerCase(),
                name,
                isHuman: true,
                status: PlayerStatus.Joined
            }))
        },
        Definition
    )
}

type ActionFields = Record<string, unknown> & { type: ActionType }

export class Table {
    readonly game: Game
    state: UrGameState
    processed: GameAction[] = []

    constructor(count: number, seed = 11) {
        this.game = createGame(count, seed)
        this.state = engine.startGame(this.game, { masterSeed }).initialState
    }

    get hydrated(): HydratedUrGameState {
        return new HydratedUrGameState(structuredClone(this.state))
    }

    get active(): string {
        const [playerId] = this.state.activePlayerIds
        assertExists(playerId, `Nobody is active in ${this.state.machineState}`)
        return playerId
    }

    seat(index: number): string {
        const playerId = this.state.turnManager.turnOrder[index]
        assertExists(playerId, 'No such seat')
        return playerId
    }

    money(playerId: string): number {
        return this.hydrated.money(playerId)
    }

    lastAction(): GameAction {
        const action = this.processed.at(-1)
        assertExists(action, 'No action has been processed')
        return action
    }

    act(playerId: string, fields: ActionFields): GameAction[] {
        const action = {
            id: `a${this.state.actionCount}`,
            gameId: this.state.gameId,
            source: ActionSource.User,
            playerId,
            ...fields
        }
        const result = engine.executeCanonicalAction({ game: this.game, state: this.state, action })
        this.state = result.updatedState
        this.processed.push(...result.processedActions)
        return result.processedActions
    }

    edit(change: (state: HydratedUrGameState) => void) {
        const hydrated = this.hydrated
        change(hydrated)
        this.state = hydrated.dehydrate()
    }
}

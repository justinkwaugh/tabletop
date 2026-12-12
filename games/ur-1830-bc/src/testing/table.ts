import {
    ActionSource,
    GameEngine,
    PlayerStatus,
    assert,
    assertExists,
    type Prng,
    type Game,
    type GameAction
} from '@tabletop/common'
import type { MachineState } from '../definition/states.js'
import { botAction } from './bot.js'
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

type ActionFields = Record<string, unknown> & { type: string }

export class Table {
    readonly game: Game
    state: UrGameState
    processed: GameAction[] = []

    // `order` seats the players as a tournament assigns them, first seat first.
    constructor(count: number, seed = 11, order?: string[]) {
        this.game = createGame(count, seed)
        this.state = engine.startGame(this.game, {
            masterSeed,
            ...(order ? { startingPositions: { playerIds: order } } : {})
        }).initialState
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

    // The active player's bot move, sent as that player.
    playBot(random: Prng): GameAction[] {
        const {
            id: _id,
            gameId: _game,
            source: _source,
            ...fields
        } = botAction(this.hydrated, this.active, random)
        return this.act(this.active, fields)
    }

    playBotUntil(machineState: MachineState, random: Prng, steps = 400): this {
        for (let step = 0; step < steps && this.state.machineState !== machineState; step++) {
            this.playBot(random)
        }
        assert(this.state.machineState === machineState, `The bots never reached ${machineState}`)
        return this
    }

    edit(change: (state: HydratedUrGameState) => void) {
        const hydrated = this.hydrated
        change(hydrated)
        this.state = hydrated.dehydrate()
    }
}

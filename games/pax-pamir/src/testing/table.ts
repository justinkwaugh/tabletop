import {
    ActionSource,
    GameEngine,
    PlayerStatus,
    assert,
    assertExists,
    type Game,
    type GameAction,
    type GameConfig,
    type Prng
} from '@tabletop/common'
import { Definition } from '../definition/definition.js'
import { PaxRuntime } from '../definition/runtime.js'
import type { MachineState } from '../definition/states.js'
import { HydratedPaxGameState, type PaxGameState } from '../model/gameState.js'
import { rulesOf } from '../definition/gameConfig.js'
import { botAction } from './bot.js'

export const engine = new GameEngine(PaxRuntime)
export const masterSeed = '0123456789abcdef0123456789abcdef'

export const SEATS = ['Flo', 'Mel', 'Vera', 'Alice', 'Earl', 'Tommy'] as const

export function createGame(count: number, seed = 11, config: GameConfig = {}): Game {
    return PaxRuntime.initializer.initializeGame(
        {
            id: 'pax-pamir-test',
            typeId: Definition.info.id,
            ownerId: 'owner',
            seed,
            config,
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
    readonly startedGame: Game
    state: PaxGameState
    processed: GameAction[] = []

    // Another deal gives another deck and other Loyalty cards.
    constructor(
        count: number,
        seed = 11,
        seatedPlayerIds?: string[],
        config: GameConfig = {},
        deal = 0
    ) {
        this.game = createGame(count, seed, config)
        const { startedGame, initialState } = engine.startGame(this.game, {
            masterSeed: deal === 0 ? masterSeed : deal.toString(16).padStart(32, '0'),
            ...(seatedPlayerIds ? { startingPositions: { playerIds: seatedPlayerIds } } : {})
        })
        this.startedGame = startedGame
        this.state = initialState
    }

    get hydrated(): HydratedPaxGameState {
        return new HydratedPaxGameState(structuredClone(this.state))
    }

    get active(): string {
        const [playerId] = this.state.activePlayerIds
        assertExists(playerId, `Nobody is active in ${this.state.machineState}`)
        return playerId
    }

    seat(index: number): string {
        const player = this.state.players[index]
        assertExists(player, 'No such seat')
        return player.playerId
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

    playBot(random: Prng): GameAction[] {
        const {
            id: _id,
            gameId: _game,
            source: _source,
            ...fields
        } = botAction(this.hydrated, this.active, random, rulesOf(this.game.config))
        return this.act(this.active, fields)
    }

    playBotUntil(machineState: MachineState, random: Prng, steps = 400): this {
        for (let step = 0; step < steps && this.state.machineState !== machineState; step++) {
            this.playBot(random)
        }
        assert(this.state.machineState === machineState, `The bots never reached ${machineState}`)
        return this
    }

    edit(change: (state: HydratedPaxGameState) => void) {
        const hydrated = this.hydrated
        change(hydrated)
        this.state = hydrated.dehydrate()
    }
}

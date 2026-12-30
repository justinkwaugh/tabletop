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
import type { ActionType } from '../definition/actions.js'
import { Definition } from '../definition/definition.js'
import { HorselessRuntime } from '../definition/runtime.js'
import type { MachineState } from '../definition/states.js'
import { HydratedHorselessGameState, type HorselessProjectedState } from '../model/gameState.js'
import { simultaneousGroupId } from '../model/groups.js'
import type { HydratedHorselessPlayerState } from '../model/playerState.js'
import { botMove } from './bot.js'

export const engine = new GameEngine(HorselessRuntime)
export const masterSeed = '0123456789abcdef0123456789abcdef'
export const SEATS = ['ann', 'ben', 'cleo', 'dirk', 'eva'] as const

type TableOptions = {
    seed?: number
    config?: GameConfig
    order?: readonly string[]
    hotseat?: boolean
    // How often bots try a build before they settle on one.
    tries?: number
}

export function createGame(count: number, { seed = 11, config = {}, hotseat }: TableOptions = {}) {
    return HorselessRuntime.initializer.initializeGame(
        {
            id: 'horseless-test',
            typeId: Definition.info.id,
            ownerId: 'owner',
            seed,
            config,
            hotseat: hotseat ?? false,
            players: SEATS.slice(0, count).map((id) => ({
                id,
                name: id,
                isHuman: true,
                status: PlayerStatus.Joined
            }))
        },
        Definition
    )
}

export type Move = { type: ActionType } & Record<string, unknown>

export class Table {
    readonly game: Game
    state: HorselessProjectedState
    processed: GameAction[] = []
    private readonly tries: number

    constructor(count: number, options: TableOptions = {}) {
        const { seed = 11, order = SEATS.slice(0, count) } = options
        this.tries = options.tries ?? 1
        this.game = { ...createGame(count, options), protectedInformation: true }
        this.state = engine.startGame(this.game, {
            masterSeed: seed.toString(16).padStart(32, '0'),
            startingPositions: { playerIds: [...order] }
        }).initialState
    }

    get hydrated(): HydratedHorselessGameState {
        return new HydratedHorselessGameState(structuredClone(this.state))
    }

    player(playerId: string): HydratedHorselessPlayerState {
        return this.hydrated.getPlayerState(playerId)
    }

    get active(): string {
        const [playerId] = this.state.activePlayerIds
        assertExists(playerId, `Nobody is active in ${this.state.machineState}`)
        return playerId
    }

    last<T extends GameAction>(is: (action?: GameAction) => action is T): T {
        const action = this.processed.findLast((candidate) => is(candidate))
        assert(is(action), 'No such action has been processed')
        return action
    }

    act(playerId: string, move: Move): GameAction[] {
        const group = simultaneousGroupId(this.hydrated, move.type)
        const action = {
            id: `a${this.state.actionCount}`,
            gameId: this.state.gameId,
            source: ActionSource.User,
            playerId,
            ...(group ? { simultaneousGroupId: group } : {}),
            ...move
        }
        const result = engine.executeCanonicalAction({ game: this.game, state: this.state, action })
        this.state = result.updatedState
        this.processed.push(...result.processedActions)
        return result.processedActions
    }

    playBot(random: Prng, playerId = this.active): GameAction[] {
        return this.act(playerId, botMove(this.hydrated, playerId, random, this.tries))
    }

    playBotUntil(done: (table: Table) => boolean, random: Prng, steps = 3000): this {
        for (let step = 0; step < steps; step++) {
            if (done(this)) return this
            this.playBot(random)
        }
        throw Error(`The bots never got there: year ${this.state.year}`)
    }

    playBotTo(machineState: MachineState, random: Prng): this {
        return this.playBotUntil(({ state }) => state.machineState === machineState, random)
    }

    edit(change: (state: HydratedHorselessGameState) => void) {
        const hydrated = this.hydrated
        change(hydrated)
        this.state = hydrated.dehydrate()
    }
}

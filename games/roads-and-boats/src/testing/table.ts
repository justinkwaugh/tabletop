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
import { ActionType } from '../definition/actions.js'
import { Definition } from '../definition/definition.js'
import type { MachineState } from '../definition/states.js'
import {
    HydratedRoadsAndBoatsGameState,
    type RoadsAndBoatsProjectedState
} from '../model/gameState.js'
import { simultaneousGroupId } from '../model/groups.js'
import type { HydratedRoadsAndBoatsPlayerState } from '../model/playerState.js'
import { botMove } from './bot.js'

export const engine = new GameEngine(Definition.runtime)
export const masterSeed = '0123456789abcdef0123456789abcdef'
export const SEATS = ['ann', 'ben', 'cleo', 'dirk', 'emma', 'finn'] as const

export function createGame(
    count: number,
    seed = 11,
    config: GameConfig = {},
    hotseat = false
): Game {
    return Definition.runtime.initializer.initializeGame(
        {
            id: 'roads-and-boats-test',
            typeId: Definition.info.id,
            ownerId: 'owner',
            hotseat,
            seed,
            config,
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
    state: RoadsAndBoatsProjectedState
    processed: GameAction[] = []

    constructor(
        count: number,
        seed = 11,
        config: GameConfig = {},
        order: readonly string[] = SEATS.slice(0, count),
        hotseat = false
    ) {
        this.game = {
            ...createGame(count, seed, config, hotseat),
            protectedInformation: true
        }
        this.state = engine.startGame(this.game, {
            masterSeed: seed.toString(16).padStart(32, '0'),
            ...(count > 1 ? { startingPositions: { playerIds: [...order] } } : {})
        }).initialState
    }

    get hydrated(): HydratedRoadsAndBoatsGameState {
        return new HydratedRoadsAndBoatsGameState(structuredClone(this.state))
    }

    player(playerId: string): HydratedRoadsAndBoatsPlayerState {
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
        return this.act(playerId, botMove(this.hydrated, playerId, random))
    }

    playBotUntil(done: (table: Table) => boolean, random: Prng, steps = 3000): this {
        for (let step = 0; step < steps; step++) {
            if (done(this)) return this
            this.playBot(random)
        }
        throw Error(`The bots never got there: turn ${this.state.turn}, ${this.state.machineState}`)
    }

    playBotTo(machineState: MachineState, random: Prng): this {
        return this.playBotUntil((table) => table.state.machineState === machineState, random)
    }

    edit(change: (state: HydratedRoadsAndBoatsGameState) => void) {
        const hydrated = this.hydrated
        change(hydrated)
        this.state = hydrated.dehydrate()
    }
}

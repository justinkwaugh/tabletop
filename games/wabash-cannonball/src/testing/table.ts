import { GameEngine, PlayerStatus, type Game } from '@tabletop/common'
import { Definition } from '../definition/definition.js'
import { WabashRuntime } from '../definition/runtime.js'
import { HydratedWabashGameState, type WabashGameState } from '../model/gameState.js'

export const engine = new GameEngine(WabashRuntime)
export const masterSeed = '0123456789abcdef0123456789abcdef'

export const SEATS = ['Dana', 'Rhys', 'Ann', 'Tovah', 'Imre', 'Bea'] as const

export function createGame(count: number, seed = 11): Game {
    return WabashRuntime.initializer.initializeGame(
        {
            id: 'wabash-test',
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

export class Table {
    readonly game: Game
    state: WabashGameState

    constructor(count: number, seed = 11) {
        this.game = createGame(count, seed)
        this.state = engine.startGame(this.game, { masterSeed }).initialState
    }

    get hydrated(): HydratedWabashGameState {
        return new HydratedWabashGameState(structuredClone(this.state))
    }
}

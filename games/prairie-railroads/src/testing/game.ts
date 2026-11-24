import { GameEngine, PlayerStatus } from '@tabletop/common'
import { Definition } from '../definition/definition.js'
import { PrairieRuntime } from '../definition/runtime.js'
import type { PrairieGameState } from '../model/gameState.js'

export const SEATS = ['Dana', 'Rhys', 'Ann', 'Tovah', 'Imre']

export const MASTER_SEED = '0123456789abcdef0123456789abcdef'

export function createGame(count: number) {
    return PrairieRuntime.initializer.initializeGame(
        {
            id: 'prairie-test',
            typeId: Definition.info.id,
            ownerId: 'owner',
            seed: 11,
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

export function startState(count: number, masterSeed = MASTER_SEED): PrairieGameState {
    const engine = new GameEngine(PrairieRuntime)
    return engine.startGame(createGame(count), { masterSeed }).initialState
}

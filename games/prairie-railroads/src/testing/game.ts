import { GameEngine, PlayerStatus } from '@tabletop/common'
import { Definition } from '../definition/definition.js'
import { PrairieHydrator } from '../definition/hydrator.js'
import { PrairieRuntime } from '../definition/runtime.js'
import { PRAIRIE_MAP } from '../maps/maps.js'
import type { PrairieMap } from '../maps/prairieMap.js'
import {
    HydratedPrairieGameState,
    type PrairieGameState,
    type PrairieProjectedState
} from '../model/gameState.js'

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

const runtimes = new Map<PrairieMap, typeof PrairieRuntime>([[PRAIRIE_MAP, PrairieRuntime]])

// The game's runtime with every state on another board, so a spec that names the invented
// fixture's cities plays the same rules on the fixture. The board belongs to the hydrated state
// alone, so only the hydrator changes.
export function runtimeOn(map: PrairieMap): typeof PrairieRuntime {
    const known = runtimes.get(map)
    if (known) {
        return known
    }
    class StateOnMap extends HydratedPrairieGameState {
        override get map(): PrairieMap {
            return map
        }
    }
    class HydratorOnMap extends PrairieHydrator {
        override hydrateState(state: PrairieProjectedState): HydratedPrairieGameState {
            return new StateOnMap(state)
        }
    }
    const runtime = { ...PrairieRuntime, hydrator: new HydratorOnMap() }
    runtimes.set(map, runtime)
    return runtime
}

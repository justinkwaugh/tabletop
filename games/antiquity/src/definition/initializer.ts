import {
    BaseGameInitializer,
    HydratedRoundManager,
    HydratedTurnManager,
    Prng,
    assertExists,
    shuffle,
    type Game,
    type GameInitializer,
    type StartingPositionAssignment,
    type UninitializedGameState
} from '@tabletop/common'
import { Good, countGoods } from '../components/goods.js'
import { tileCenters } from '../components/layouts.js'
import { EXPLORATION_GOODS, STARTING_WOOD } from '../components/setup.js'
import { ROTATIONS, TILE_COPIES, TILE_PAIRS } from '../components/tiles.js'
import {
    HydratedAntiquityGameState,
    type AntiquityGameState,
    type AntiquityProjectedState,
    type BuriedGood
} from '../model/gameState.js'
import type { HexId } from '../model/hexes.js'
import { printedMap, type PlacedTile } from '../model/map.js'
import { AntiquityColors } from './colors.js'
import { MachineState } from './states.js'

export class AntiquityGameInitializer
    extends BaseGameInitializer<AntiquityProjectedState, HydratedAntiquityGameState>
    implements GameInitializer<AntiquityProjectedState, HydratedAntiquityGameState>
{
    readonly supportsStartingPositions = true

    initializeGameState(
        game: Game,
        state: UninitializedGameState,
        assignment?: StartingPositionAssignment
    ): HydratedAntiquityGameState {
        const prng = new Prng(state.prng)
        const colors = [...AntiquityColors]
        shuffle(colors, prng.random)
        const players = game.players.map((player, index) => ({
            playerId: player.id,
            color: colors[index],
            estate: {
                cityIds: [],
                buildings: [],
                graves: [],
                goods: countGoods(Array.from({ length: STARTING_WOOD }, () => Good.Wood))
            },
            gravesDue: 0
        }))
        const turnManager = HydratedTurnManager.generate(players, prng.random, assignment)
        turnManager.seriesKeeps = 'latest'
        const tiles = this.dealMap(players.length, prng)
        const counters = [...printedMap(tiles).hexes.values()]
            .filter(({ explorable }) => explorable)
            .map(({ id }) => id)
        const antiquityState: AntiquityGameState = Object.assign(state, {
            players: turnManager.turnOrder.map((playerId) => {
                const player = players.find((candidate) => candidate.playerId === playerId)
                assertExists(player, `No player ${playerId} in the order of play`)
                return player
            }),
            machineState: MachineState.PlacingCities,
            activePlayerIds: turnManager.turnOrder.slice(-1),
            turnManager,
            rounds: HydratedRoundManager.generate(),
            famine: 0,
            countryside: {
                tiles,
                cities: [],
                inns: [],
                producers: [],
                producersBuilt: 0,
                cleared: [],
                polluted: [],
                counters,
                ranges: []
            },
            buried: this.buryGoods(state, players.length, counters),
            discovered: [],
            offers: [],
            cathedralsBuilt: 0,
            pollutionWaves: 0
        })
        return new HydratedAntiquityGameState(antiquityState)
    }

    private dealMap(playerCount: number, prng: Prng): PlacedTile[] {
        const box = TILE_PAIRS.flatMap((pair) => Array.from({ length: TILE_COPIES }, () => pair))
        shuffle(box, prng.random)
        return tileCenters(playerCount).map((center, index) => ({
            tileId: box[index][prng.randInt(2)],
            rotation: ROTATIONS[prng.randInt(ROTATIONS.length)],
            center
        }))
    }

    // Lies hidden, so it is shuffled with the protected stream.
    private buryGoods(
        state: UninitializedGameState,
        playerCount: number,
        counters: readonly HexId[]
    ): BuriedGood[] {
        assertExists(state.protectedPrng, 'Hiding the counters requires protected randomness')
        const secret = new Prng(state.protectedPrng)
        const goods = Array.from({ length: playerCount }, () => [...EXPLORATION_GOODS]).flat()
        shuffle(goods, secret.random)
        return counters.map((hex, index) => ({ hex, good: goods[index] }))
    }
}

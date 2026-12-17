import {
    BaseGameInitializer,
    HydratedPhaseManager,
    HydratedRoundManager,
    HydratedTurnManager,
    Prng,
    shuffle,
    type Game,
    type GameInitializer,
    type StartingPositionAssignment,
    type UninitializedGameState
} from '@tabletop/common'
import { noGoods } from '../components/goods.js'
import { ROTATIONS, mapSizeFor, mapTilesOf, type Rotation } from '../components/map.js'
import { BANK_PER_PLAYER, CEO_SLOTS, INTRODUCTORY_BANK_PER_PLAYER } from '../components/setup.js'
import {
    HydratedFoodChainGameState,
    Phase,
    type FoodChainGameState,
    type PlacedTile
} from '../model/gameState.js'
import { HydratedFoodChainPlayerState } from '../model/playerState.js'
import { chainColorsFor } from './colors.js'
import { startingStock, tileSetsFor, tilesWantedInCity, withTilesInCity } from './contents.js'
import { Module } from '../components/modules.js'
import { rulesOf, uses } from './gameConfig.js'
import { MachineState } from './states.js'

export class FoodChainGameInitializer
    extends BaseGameInitializer<FoodChainGameState, HydratedFoodChainGameState>
    implements GameInitializer<FoodChainGameState, HydratedFoodChainGameState>
{
    readonly supportsStartingPositions = true

    initializeGameState(
        game: Game,
        state: UninitializedGameState,
        assignment?: StartingPositionAssignment
    ): HydratedFoodChainGameState {
        const prng = new Prng(state.prng)
        const rules = rulesOf(game.config)
        const playerCount = game.players.length
        const colors = chainColorsFor(playerCount)
        shuffle(colors, prng.random)
        const players = game.players.map(
            (player, index) =>
                new HydratedFoodChainPlayerState({
                    playerId: player.id,
                    color: colors[index],
                    cash: 0,
                    employees: [],
                    working: [],
                    goods: noGoods(),
                    milestones: [],
                    previousWorking: [],
                    recruits: {},
                    hired: [],
                    earned: 0
                })
        )
        const turnManager = HydratedTurnManager.generate(players, prng.random, assignment)
        const firstToPlace = turnManager.turnOrder[turnManager.turnOrder.length - 1]
        turnManager.startTurn(firstToPlace, 0)
        const phases = HydratedPhaseManager.generate()
        phases.startPhase(Phase.Setup, 0)
        const shuffled = mapTilesOf(tileSetsFor(rules, playerCount)).map((tile) => tile.id)
        shuffle(shuffled, prng.random)
        const city = mapSizeFor(playerCount)
        const tileIds = withTilesInCity(
            shuffled,
            city.columns * city.rows,
            tilesWantedInCity(rules),
            (below) => prng.randInt(below)
        )
        const tiles = this.dealMap(tileIds, playerCount, prng)
        const gameState: FoodChainGameState = Object.assign(state, {
            players,
            machineState: MachineState.FirstRestaurants,
            turnManager,
            rounds: HydratedRoundManager.generate(),
            phases,
            tiles,
            restaurants: [],
            houses: [],
            gardens: [],
            campaigns: [],
            coffeeShops: [],
            coffeeShopBuilders: [],
            offramps: [],
            pizzaRadios: [],
            parks: [],
            roads: [],
            roadworks: [],
            spareTiles: uses(rules, Module.Lobbyists) ? tileIds.slice(tiles.length) : [],
            demand: {},
            marketedBy: {},
            supply: startingStock(rules, playerCount),
            employeesMade: 0,
            bank: (rules.reserve ? BANK_PER_PLAYER : INTRODUCTORY_BANK_PER_PLAYER) * playerCount,
            bankBreaks: 0,
            bankrupt: [],
            ceoSlots: CEO_SLOTS,
            milestonesReached: [],
            milestonesClosed: [],
            firstRestaurants: { passed: [], mustPlace: false },
            activePlayerIds: [firstToPlace]
        })
        return new HydratedFoodChainGameState(gameState)
    }

    private dealMap(tileIds: readonly number[], playerCount: number, prng: Prng): PlacedTile[] {
        const size = mapSizeFor(playerCount)
        const turn = (): Rotation => ROTATIONS[prng.randInt(ROTATIONS.length)]
        return Array.from({ length: size.columns * size.rows }, (_, index) => ({
            tileId: tileIds[index],
            rotation: turn(),
            column: index % size.columns,
            row: Math.floor(index / size.columns)
        }))
    }
}

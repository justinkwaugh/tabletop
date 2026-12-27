import {
    BaseGameInitializer,
    HydratedTurnManager,
    Prng,
    assertExists,
    shuffle,
    type Game,
    type GameInitializer,
    type StartingPositionAssignment,
    type UninitializedGameState
} from '@tabletop/common'
import { Module } from '../components/modules.js'
import { CHEAP_BRICKS } from '../components/wonder.js'
import { generateMap } from '../maps/generate.js'
import { SMALLEST_AUCTION } from '../model/auction.js'
import {
    HydratedRoadsAndBoatsGameState,
    type Lot,
    type RoadsAndBoatsGameState,
    type RoadsAndBoatsProjectedState
} from '../model/gameState.js'
import { Phase } from '../model/phases.js'
import type { RoadsAndBoatsPlayerState } from '../model/playerState.js'
import { RoadsAndBoatsColors } from './colors.js'
import { mapChoiceOf, modulesOf, type MapChoice } from './gameConfig.js'
import { MachineState } from './states.js'

export class RoadsAndBoatsGameInitializer
    extends BaseGameInitializer<RoadsAndBoatsProjectedState, HydratedRoadsAndBoatsGameState>
    implements GameInitializer<RoadsAndBoatsProjectedState, HydratedRoadsAndBoatsGameState>
{
    readonly supportsStartingPositions = true

    initializeGameState(
        game: Game,
        state: UninitializedGameState,
        assignment?: StartingPositionAssignment
    ): HydratedRoadsAndBoatsGameState {
        const prng = new Prng(state.prng)
        const colors = [...RoadsAndBoatsColors]
        shuffle(colors, prng.random)
        const players = game.players.map(({ id }, index) => this.newPlayer(id, colors[index]))
        const turnManager = HydratedTurnManager.generate(players, prng.random, assignment)
        const { turnOrder } = turnManager
        const solo = players.length === 1
        const modules = modulesOf(game.config)
        const auctions = modules.includes(Module.Jumpstart) && players.length >= SMALLEST_AUCTION
        const roadsAndBoatsState: RoadsAndBoatsGameState = Object.assign(state, {
            players: turnOrder.map((playerId) => {
                const player = players.find((candidate) => candidate.playerId === playerId)
                assertExists(player, `No player ${playerId} in the order of play`)
                return player
            }),
            machineState: auctions ? MachineState.Auctioning : MachineState.ChoosingHomes,
            activePlayerIds: turnOrder.slice(0, 1),
            turnManager,
            modules,
            turn: 0,
            ...this.layMap(mapChoiceOf(game.config), players.length, prng),
            roads: [],
            powerLines: [],
            bridges: [],
            walls: [],
            buildings: [],
            ground: {},
            transporters: [],
            // The wonder of a game alone starts with four rows filled (rulebook, Playing alone).
            wonder: solo ? Array.from({ length: CHEAP_BRICKS }, () => null) : [],
            temple: turnOrder.toReversed(),
            calls: [],
            firing: [],
            fired: [],
            managed: [],
            idleManagers: [],
            bred: [],
            shows: [],
            offers: [],
            exchanges: [],
            lots: auctions ? this.emptyLots(players.length, prng) : []
        })
        return new HydratedRoadsAndBoatsGameState(roadsAndBoatsState)
    }

    private newPlayer(
        playerId: string,
        color: RoadsAndBoatsPlayerState['color']
    ): RoadsAndBoatsPlayerState {
        return {
            playerId,
            color,
            research: [],
            freshResearch: [],
            transportersMade: 0,
            offersMade: 0,
            phase: Phase.Production,
            acceptsOrder: false,
            waitingFor: [],
            skipsWonder: false,
            bricksBought: 0,
            debt: 0
        }
    }

    private layMap(
        choice: MapChoice,
        playerCount: number,
        prng: Prng
    ): Pick<RoadsAndBoatsGameState, 'map' | 'layout'> {
        const { id } = choice
        return 'scenario' in choice
            ? { map: id }
            : { map: id, layout: generateMap(playerCount, choice, prng) }
    }

    private emptyLots(playerCount: number, prng: Prng): Lot[] {
        const positions = Array.from({ length: playerCount }, (_, index) => index)
        shuffle(positions, prng.random)
        return positions.map((position) => ({
            id: `lot-${position}`,
            goods: [],
            position,
            price: 0
        }))
    }
}

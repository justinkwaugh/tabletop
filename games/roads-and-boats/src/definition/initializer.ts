import {
    BaseGameInitializer,
    HydratedTurnManager,
    Prng,
    assertExists,
    pickRandom,
    shuffle,
    type Game,
    type GameConfig,
    type GameInitializer,
    type StartingPositionAssignment,
    type UninitializedGameState
} from '@tabletop/common'
import { JUMPSTART_PLAYER_COUNTS, MODULES, Module } from '../components/modules.js'
import { CHEAP_BRICKS } from '../components/wonder.js'
import { scenariosFor } from '../maps/catalog.js'
import { generateMap } from '../maps/generate.js'
import {
    HydratedRoadsAndBoatsGameState,
    type Lot,
    type RoadsAndBoatsGameState,
    type RoadsAndBoatsProjectedState
} from '../model/gameState.js'
import { Phase } from '../model/phases.js'
import type { RoadsAndBoatsPlayerState } from '../model/playerState.js'
import { RoadsAndBoatsColors } from './colors.js'
import { mapChoiceOf, modulesOf } from './gameConfig.js'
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
        const { modules, ...map } = this.layMap(game.config, players.length, prng)
        const auctions = modules.includes(Module.Jumpstart)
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
            ...(game.hotseat && !solo ? { oneAtATime: true as const } : {}),
            turn: 0,
            ...map,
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
            begun: false,
            waitingFor: [],
            waitingOn: [],
            skipsWonder: false,
            bricksBought: 0,
            debt: 0
        }
    }

    private layMap(
        config: GameConfig,
        playerCount: number,
        prng: Prng
    ): Pick<RoadsAndBoatsGameState, 'map' | 'layout' | 'modules'> {
        const choice = mapChoiceOf(config)
        const modules = modulesOf(config).filter(
            (module) => module !== Module.Jumpstart || JUMPSTART_PLAYER_COUNTS.includes(playerCount)
        )
        if ('plan' in choice) {
            const { id, plan } = choice
            return { map: id, layout: generateMap(playerCount, plan, prng), modules }
        }
        if ('scenario' in choice) return { map: choice.scenario.id, modules }
        const drawn = pickRandom(scenariosFor(playerCount), prng.random)
        const brought = [...(drawn.requires ?? []), ...(drawn.suggests ?? [])]
        return {
            map: drawn.id,
            modules: MODULES.filter(
                (module) => modules.includes(module) || brought.includes(module)
            )
        }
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

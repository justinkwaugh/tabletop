import {
    BaseGameInitializer,
    HydratedPhaseManager,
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
import {
    BASE_GOD_IDS,
    GODS_IN_PLAY,
    GOD_IDS,
    SCHISM_GOD_IDS,
    type GodId
} from '../components/gods.js'
import {
    OUTER_TILE_IDS,
    ROTATIONS,
    START_TILE_ID,
    mapLayout,
    type Rotation
} from '../components/map.js'
import { STARTING_CATTLE } from '../components/setup.js'
import {
    HydratedZimbabweGameState,
    type PlacedTile,
    type ZimbabweGameState
} from '../model/gameState.js'
import { HydratedZimbabwePlayerState } from '../model/playerState.js'
import { ZimbabweColors } from './colors.js'
import { GodPool, godPoolOf } from './gameConfig.js'
import { MachineState } from './states.js'

export class ZimbabweGameInitializer
    extends BaseGameInitializer<ZimbabweGameState, HydratedZimbabweGameState>
    implements GameInitializer<ZimbabweGameState, HydratedZimbabweGameState>
{
    readonly supportsStartingPositions = true

    initializeGameState(
        game: Game,
        state: UninitializedGameState,
        assignment?: StartingPositionAssignment
    ): HydratedZimbabweGameState {
        const prng = new Prng(state.prng)
        const colors = [...ZimbabweColors]
        shuffle(colors, prng.random)
        const players = game.players.map(
            (player, index) =>
                new HydratedZimbabwePlayerState({
                    playerId: player.id,
                    color: colors[index],
                    cattle: STARTING_CATTLE
                })
        )
        const turnManager = HydratedTurnManager.generate(players, prng.random, assignment)
        // Every gift and every pass is a turn; only each player's latest is ever read.
        turnManager.seriesKeeps = 'latest'
        const godsInPlay = this.dealGods(godPoolOf(game.config), prng)
        const zimbabweState: ZimbabweGameState = Object.assign(state, {
            players: turnManager.turnOrder.map((playerId) => {
                const player = players.find((candidate) => candidate.playerId === playerId)
                assertExists(player, `No player ${playerId} in the turn order`)
                return player
            }),
            machineState: MachineState.FirstMonuments,
            turnManager,
            rounds: HydratedRoundManager.generate(),
            phases: HydratedPhaseManager.generate(),
            tiles: this.dealMap(game.players.length, prng),
            monuments: [],
            craftsmen: [],
            waterTiles: [],
            resourceTiles: [],
            used: {},
            technologies: [],
            specialists: [],
            godsInPlay,
            gods: [],
            // The player whose requirement marker lies on top places the first monument.
            requirementMarkers: [...turnManager.turnOrder].reverse()
        })
        return new HydratedZimbabweGameState(zimbabweState)
    }

    private dealMap(playerCount: number, prng: Prng): PlacedTile[] {
        const layout = mapLayout(playerCount)
        const tileIds = [...OUTER_TILE_IDS]
        shuffle(tileIds, prng.random)
        const turn = (): Rotation => ROTATIONS[prng.randInt(ROTATIONS.length)]
        return [
            {
                tileId: START_TILE_ID,
                rotation: turn(),
                column: layout.start.x,
                row: layout.start.y
            },
            ...layout.slots.map((slot, index) => ({
                tileId: tileIds[index],
                rotation: turn(),
                column: slot.x,
                row: slot.y
            }))
        ]
    }

    private drawGods(gods: readonly GodId[], count: number, prng: Prng): GodId[] {
        const deck = [...gods]
        shuffle(deck, prng.random)
        return deck.slice(deck.length - count)
    }

    private dealGods(pool: GodPool, prng: Prng): GodId[] {
        const half = GODS_IN_PLAY / 2
        const dealt = {
            [GodPool.Base]: () => this.drawGods(BASE_GOD_IDS, GODS_IN_PLAY, prng),
            [GodPool.Schism]: () => this.drawGods(GOD_IDS, GODS_IN_PLAY, prng),
            [GodPool.SchismSplit]: () => [
                ...this.drawGods(BASE_GOD_IDS, half, prng),
                ...this.drawGods(SCHISM_GOD_IDS, half, prng)
            ],
            [GodPool.SchismOnly]: () => this.drawGods(SCHISM_GOD_IDS, GODS_IN_PLAY, prng)
        }[pool]()
        return GOD_IDS.filter((id) => dealt.includes(id))
    }
}

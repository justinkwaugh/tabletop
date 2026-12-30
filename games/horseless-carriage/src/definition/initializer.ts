import {
    BaseGameInitializer,
    HydratedTurnManager,
    Prng,
    shuffle,
    type Game,
    type GameInitializer,
    type StartingPositionAssignment,
    type UninitializedGameState
} from '@tabletop/common'
import { SEGMENT_STARTS, startingClocks } from '../components/board.js'
import { DIMENSIONS, specsOf } from '../components/dimensions.js'
import { mainFloor } from '../model/factory.js'
import {
    Axis,
    HydratedHorselessGameState,
    type HorselessGameState,
    type HorselessProjectedState
} from '../model/gameState.js'
import { BuildStatus } from '../model/playerState.js'
import { HorselessColors } from './colors.js'
import { isIntroductory } from './gameConfig.js'
import { MachineState } from './states.js'

export class HorselessInitializer
    extends BaseGameInitializer<HorselessProjectedState, HydratedHorselessGameState>
    implements GameInitializer<HorselessProjectedState, HydratedHorselessGameState>
{
    readonly supportsStartingPositions = true

    initializeGameState(
        game: Game,
        state: UninitializedGameState,
        assignment?: StartingPositionAssignment
    ): HydratedHorselessGameState {
        const prng = new Prng(state.prng)
        const colors = [...HorselessColors]
        shuffle(colors, prng.random)
        const tracks = [...DIMENSIONS]
        shuffle(tracks, prng.random)
        const [bottom, left, ...offBoard] = tracks
        const seats = game.players.map(({ id }, index) => ({
            playerId: id,
            color: colors[index]
        }))
        const turnManager = HydratedTurnManager.generate(seats, prng.random, assignment)
        turnManager.seriesKeeps = 'latest'
        const { turnOrder } = turnManager
        const players = seats.map(({ playerId, color }) => ({
            playerId,
            color,
            factory: { floors: [mainFloor()], stations: [], indicators: [] },
            building: BuildStatus.Planning,
            research: specsOf((dimension) => (dimension === bottom || dimension === left ? 1 : 0)),
            assembly: 1,
            gantt: turnOrder.length - turnOrder.indexOf(playerId),
            wealth: 0,
            playedCards: []
        }))
        const oneAtATime = game.hotseat
        const horselessState: HorselessGameState = Object.assign(state, {
            players: players.toSorted(
                (a, b) => turnOrder.indexOf(a.playerId) - turnOrder.indexOf(b.playerId)
            ),
            machineState: MachineState.Building,
            activePlayerIds: oneAtATime ? turnOrder.slice(0, 1) : [...turnOrder],
            turnManager,
            introductory: isIntroductory(game.config),
            oneAtATime,
            year: 0,
            tracks: {
                [Axis.Bottom]: bottom,
                [Axis.Left]: left,
                obsolete: Axis.Bottom,
                offBoard
            },
            minimums: specsOf(() => 0),
            market: [],
            prices: SEGMENT_STARTS.map(() => 0),
            timecard: { clocks: startingClocks(players.length), flipped: false },
            researched: [],
            windows: [],
            cardsInPlay: []
        })
        return new HydratedHorselessGameState(horselessState)
    }
}

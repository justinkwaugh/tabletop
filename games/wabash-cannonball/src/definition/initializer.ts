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
import { DETROIT, PITTSBURGH, WHEELING } from '../components/map.js'
import { RAILROADS, RailroadId, type RailroadDefinition } from '../components/railroads.js'
import { Decision, startingCash } from '../components/rules.js'
import { HydratedWabashGameState, type WabashGameState } from '../model/gameState.js'
import { HydratedWabashPlayerState } from '../model/playerState.js'
import type { RailroadState } from '../model/railroadState.js'
import { WabashColors } from './colors.js'
import { MachineState } from './states.js'

export class WabashGameInitializer
    extends BaseGameInitializer<WabashGameState, HydratedWabashGameState>
    implements GameInitializer<WabashGameState, HydratedWabashGameState>
{
    readonly supportsStartingPositions = true

    initializeGameState(
        game: Game,
        state: UninitializedGameState,
        assignment?: StartingPositionAssignment
    ): HydratedWabashGameState {
        const prng = new Prng(state.prng)
        const colors = [...WabashColors]
        shuffle(colors, prng.random)
        const cash = startingCash(game.players.length)
        const players = game.players.map(
            (player, index) =>
                new HydratedWabashPlayerState({ playerId: player.id, color: colors[index], cash })
        )
        const turnManager = HydratedTurnManager.generate(players, prng.random, assignment)
        const wabashState: WabashGameState = Object.assign(state, {
            players: turnManager.turnOrder.map((playerId) => {
                const player = players.find((candidate) => candidate.playerId === playerId)
                assertExists(player, `No player ${playerId} in the seat order`)
                return player
            }),
            machineState: MachineState.EndOfGame,
            turnManager,
            railroads: RAILROADS.map((railroad) => this.startingRailroad(railroad)),
            decisions: {
                [Decision.Capitalization]: 0,
                [Decision.Development]: 0,
                [Decision.Expansion]: 0
            },
            industry: { [DETROIT]: 0, [WHEELING]: 0, [PITTSBURGH]: 0 },
            developed: [],
            generalDividends: 0
        })
        return new HydratedWabashGameState(wabashState)
    }

    private startingRailroad(railroad: RailroadDefinition): RailroadState {
        const opensLater = railroad.id === RailroadId.Wabash
        return {
            id: railroad.id,
            treasury: 0,
            owners: [],
            track: opensLater ? [] : [railroad.startHexId],
            income: opensLater ? 0 : railroad.startIncome
        }
    }
}

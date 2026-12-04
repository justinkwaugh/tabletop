import {
    type GameInitializer,
    type RandomFunction,
    BaseGameInitializer,
    Prng,
    type StartingPositionAssignment,
    type UninitializedGameState
} from '@tabletop/common'
import { Game, Player, HydratedTurnManager, shuffle } from '@tabletop/common'
import { BridgesGameState, HydratedBridgesGameState } from '../model/gameState.js'
import { BridgesPlayerState } from '../model/playerState.js'

import { MachineState } from './states.js'
import { Discipline, SCHOLARS_PER_DISCIPLINE } from './discipline.js'
import { usesStandardDeployment } from './gameConfig.js'
import { standardDeployments } from './standardDeployment.js'
import { Tiebreak } from './tiebreak.js'
import { startingBoard, startingPeaceMarkers } from './startingBoard.js'
import { BridgesColors } from './colors.js'

export class BridgesGameInitializer
    extends BaseGameInitializer<BridgesGameState, HydratedBridgesGameState>
    implements GameInitializer<BridgesGameState, HydratedBridgesGameState>
{
    readonly supportsStartingPositions = true

    initializeGameState(
        game: Game,
        state: UninitializedGameState,
        assignment?: StartingPositionAssignment
    ): HydratedBridgesGameState {
        const prng = new Prng(state.prng)
        const players = this.initializePlayers(game, prng.random)
        const numPlayers = game.players.length
        const turnManager = HydratedTurnManager.generate(players, prng.random, assignment)

        const board = startingBoard(numPlayers)

        const bridgesState: BridgesGameState = Object.assign(state, {
            players: players,
            turnManager: turnManager,
            machineState: MachineState.StartOfTurn,
            board,
            stones: startingPeaceMarkers(numPlayers),
            tiebreak: Tiebreak.Students
        })

        const hydratedState = new HydratedBridgesGameState(bridgesState)
        if (usesStandardDeployment(game.config)) {
            this.deploy(hydratedState, prng.random)
        }
        return hydratedState
    }

    private deploy(state: HydratedBridgesGameState, random: RandomFunction) {
        state.standardDeployment = true
        const deployments = [...standardDeployments(state.players.length)]
        shuffle(deployments, random)
        for (const [index, player] of state.players.entries()) {
            for (const discipline of Object.values(Discipline)) {
                const village = state.board.villages[deployments[index][discipline]]
                village.addMaster(discipline, player.playerId)
                player.removePiece(discipline)
            }
        }
        state.score()
    }

    private initializePlayers(game: Game, random: RandomFunction): BridgesPlayerState[] {
        const colors = structuredClone(BridgesColors)

        shuffle(colors, random)

        const players = game.players.map((player: Player, index: number) => {
            return {
                playerId: player.id,
                color: colors[index],
                pieces: {
                    [Discipline.Book]: SCHOLARS_PER_DISCIPLINE,
                    [Discipline.Mask]: SCHOLARS_PER_DISCIPLINE,
                    [Discipline.Claw]: SCHOLARS_PER_DISCIPLINE,
                    [Discipline.Eye]: SCHOLARS_PER_DISCIPLINE,
                    [Discipline.Mushroom]: SCHOLARS_PER_DISCIPLINE,
                    [Discipline.Candle]: SCHOLARS_PER_DISCIPLINE,
                    [Discipline.Moon]: SCHOLARS_PER_DISCIPLINE
                },
                score: 0
            }
        })

        return players
    }
}

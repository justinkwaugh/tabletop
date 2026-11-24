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
import { AuctionKind } from '../model/auction.js'
import { noCards } from '../model/cards.js'
import { HydratedDrawDeck } from '../model/drawDeck.js'
import {
    CURRENT_PRAIRIE_REVISION,
    HydratedPrairieGameState,
    type PrairieGameState
} from '../model/gameState.js'
import { HydratedPrairiePlayerState } from '../model/playerState.js'
import { INITIAL_OFFERING, RAILROADS } from '../model/railroads.js'
import { drawDeckCounts, personalHand, startingCash } from '../model/setup.js'
import { openShareAuction } from '../model/shareAuctionRules.js'
import { PrairieColors } from './colors.js'
import { MachineState } from './states.js'

export class PrairieGameInitializer
    extends BaseGameInitializer<PrairieGameState, HydratedPrairieGameState>
    implements GameInitializer<PrairieGameState, HydratedPrairieGameState>
{
    readonly supportsStartingPositions = true

    initializeGameState(
        game: Game,
        state: UninitializedGameState,
        assignment?: StartingPositionAssignment
    ): HydratedPrairieGameState {
        const playerCount = game.players.length
        const prng = new Prng(state.prng)
        assertExists(state.protectedPrng, 'The Draw deck is shuffled from the protected stream')
        const drawDeck = HydratedDrawDeck.fromCounts(drawDeckCounts(playerCount))
        drawDeck.shuffle(new Prng(state.protectedPrng).random)
        const colors = [...PrairieColors]
        shuffle(colors, prng.random)
        const players = game.players.map(
            (player, index) =>
                new HydratedPrairiePlayerState({
                    playerId: player.id,
                    color: colors[index],
                    cash: startingCash(playerCount),
                    hand: personalHand(playerCount)
                })
        )
        const turnManager = HydratedTurnManager.generate(players, prng.random, assignment)
        const prairieState: PrairieGameState = Object.assign(state, {
            players: turnManager.turnOrder.map((playerId) => {
                const player = players.find((candidate) => candidate.playerId === playerId)
                assertExists(player, `No player ${playerId} in the turn order`)
                return player
            }),
            machineState: MachineState.Bidding,
            turnManager,
            prairieRevision: CURRENT_PRAIRIE_REVISION,
            railroads: RAILROADS.map((railroad) => ({ id: railroad.id, treasury: 0, owners: [] })),
            track: [],
            westernBuilds: [],
            grown: [],
            drawDeck,
            used: noCards(),
            dividendsPlayed: 0
        })
        const hydrated = new HydratedPrairieGameState(prairieState)
        const [startingPlayerId] = turnManager.turnOrder
        openShareAuction(hydrated, {
            kind: AuctionKind.InitialOffering,
            railroadId: INITIAL_OFFERING[0],
            openerId: startingPlayerId
        })
        hydrated.activePlayerIds = [startingPlayerId]
        return hydrated
    }
}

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
import { ERA_DEFINITIONS, Era, type LimitedEra } from '../components/eras.js'
import { KINGDOM_IDS } from '../components/kingdoms.js'
import { NATION_IDS, NATIONS, NationId } from '../components/nations.js'
import { COLONIZATION_PRICE } from '../components/prices.js'
import { startingMoney } from '../components/setup.js'
import { HydratedUrGameState, NationStatus, type UrGameState } from '../model/gameState.js'
import { HydratedUrPlayerState } from '../model/playerState.js'
import { SEAT_COLORS_UP_TO_FIVE, SIXTH_SEAT_COLOR } from './colors.js'
import { MachineState } from './states.js'

function stackOf(era: LimitedEra): number {
    const cards = ERA_DEFINITIONS[era].cards
    assertExists(cards, 'An era before the Millennium has a stack of cards')
    return cards
}

export class UrGameInitializer
    extends BaseGameInitializer<UrGameState, HydratedUrGameState>
    implements GameInitializer<UrGameState, HydratedUrGameState>
{
    readonly supportsStartingPositions = true

    // Setting up: the money is split evenly, prices start at colonization, and the players
    // divide the independent nations, the first seat starting.
    initializeGameState(
        game: Game,
        state: UninitializedGameState,
        assignment?: StartingPositionAssignment
    ): HydratedUrGameState {
        const prng = new Prng(state.prng)
        const shuffledColors = [...SEAT_COLORS_UP_TO_FIVE]
        shuffle(shuffledColors, prng.random)
        const colors = [...shuffledColors, SIXTH_SEAT_COLOR]
        const money = startingMoney(game.players.length)
        const players = game.players.map(
            (player, index) =>
                new HydratedUrPlayerState({ playerId: player.id, color: colors[index], money })
        )
        const turnManager = HydratedTurnManager.generate(players, prng.random, assignment)
        const [firstSeatId] = turnManager.turnOrder
        assertExists(firstSeatId, 'A game needs players')
        const urState: UrGameState = Object.assign(state, {
            players: turnManager.turnOrder.map((playerId) => {
                const player = players.find((candidate) => candidate.playerId === playerId)
                assertExists(player, `No player ${playerId} in the seat order`)
                return player
            }),
            machineState: MachineState.DividingNations,
            turnManager,
            rounds: HydratedRoundManager.generate(),
            phases: HydratedPhaseManager.generate(),
            land: {},
            prices: { ...COLONIZATION_PRICE },
            kingdoms: KINGDOM_IDS.map((id) => ({ id, active: false, treasury: 0, crews: [] })),
            nations: NATION_IDS.map((id) => ({ id, status: NationStatus.Independent, offers: [] })),
            waterworks: [],
            canals: [],
            cardsLeft: {
                [Era.One]: stackOf(Era.One),
                [Era.Two]: stackOf(Era.Two),
                [Era.Three]: stackOf(Era.Three),
                [Era.Four]: stackOf(Era.Four)
            },
            era: Era.One,
            nextCrewNumber: 1,
            primogeniture: { holderId: firstSeatId },
            division: { ashurPrice: NATIONS[NationId.Ashur].price, passesInRow: 0 },
            revolutions: [],
            endReasons: []
        })
        return new HydratedUrGameState(urState)
    }
}

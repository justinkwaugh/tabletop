import { assertExists, type GameConfig } from '@tabletop/common'
import { ActionType } from '../definition/actions.js'
import type { Empire } from '../components/empires.js'
import { Mode } from '../components/modes.js'
import { newTurn, type HydratedPaxGameState } from '../model/gameState.js'
import { SpyPost } from '../model/pieces.js'
import { Table } from './table.js'

// The next player to choose takes one of the empires on their card, and is named.
export function chooseLoyalty(table: Table, side = 0): string {
    const playerId = table.active
    const empire = table.hydrated.getPlayerState(playerId).loyaltyChoices()[side]
    table.act(playerId, { type: ActionType.ChooseLoyalty, empire })
    return playerId
}

// A table with its loyalties declared and nothing on it yet, whose first player is about to act.
// The market is emptied of rupees and holds the cards named, from the free column on.
export function openTable(
    empires: readonly Empire[],
    {
        market = [
            [2, 4, 5, 11, 13, 14],
            [16, 22, 23, 24, 25, 26]
        ],
        regime = Mode.Political,
        config = {}
    }: { market?: readonly (readonly number[])[]; regime?: Mode; config?: GameConfig } = {}
): Table {
    const table = new Table(empires.length, 11, undefined, config)
    while (table.state.activePlayerIds.length > 0 && table.state.turnManager.series.length === 0) {
        chooseLoyalty(table)
    }
    table.edit((state) => {
        state.seatedPlayers().forEach((player, index) => {
            const empire = empires[index]
            assertExists(empire, 'Every seat has an empire')
            player.loyalty = empire
            player.rupees = 4
        })
        state.market = market.map((row) => row.map((cardId) => ({ cardId, rupees: 0 })))
        state.regime = regime
        state.turn = newTurn()
    })
    return table
}

export function lay(state: HydratedPaxGameState, playerId: string, ...cardIds: number[]) {
    state.getPlayerState(playerId).tableau.push(...cardIds.map((cardId) => ({ cardId, spies: [] })))
}

export function spy(
    state: HydratedPaxGameState,
    playerId: string,
    cardId: number,
    post: SpyPost = SpyPost.Card
) {
    state.tableauCard(cardId).spies.push({ playerId, post })
}

// One unit of every mode for an empire, so that only the count of the regime's mode is in question.
export function presence(
    state: HydratedPaxGameState,
    playerId: string,
    place: {
        army: Parameters<HydratedPaxGameState['armies']>[0]
        road: Parameters<HydratedPaxGameState['roads']>[0]
        spyOn: number
    }
) {
    const empire = state.getPlayerState(playerId).empire()
    state.addArmies(place.army, empire, 1)
    state.addRoads(place.road, empire, 1)
    state.addTribes(place.army, playerId, 1)
    spy(state, playerId, place.spyOn)
}

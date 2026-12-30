import type { ExplorationPopulation, GameExploration } from '@tabletop/common'
import { deckFor } from '../components/cards.js'
import { brandOf } from '../components/brands.js'
import { planners } from '../model/building.js'
import { HydratedHorselessGameState, type HorselessProjectedState } from '../model/gameState.js'
import { BuildStatus } from '../model/playerState.js'
import { MachineState } from './states.js'

/**
 * A hidden plan is unknown, so its player plans afresh. A card that lies face down becomes any that
 * its player could have played.
 */
export class HorselessExploration implements GameExploration<HorselessProjectedState> {
    createFromCanonicalState(state: HorselessProjectedState): HorselessProjectedState {
        return this.replan({ ...structuredClone(state), oneAtATime: true })
    }

    createFromProjectedState({
        state,
        random
    }: ExplorationPopulation<HorselessProjectedState>): HorselessProjectedState {
        const result = this.createFromCanonicalState(state)
        for (const card of result.cardsInPlay) card.cardId ??= this.guess(result, card, random)
        for (const player of result.players) {
            if (player.building !== BuildStatus.Submitted || player.order !== undefined) continue
            player.building = BuildStatus.Planning
        }
        return this.replan(result)
    }

    private replan(state: HorselessProjectedState): HorselessProjectedState {
        if (state.machineState === MachineState.Building) {
            state.activePlayerIds = planners(new HydratedHorselessGameState(state))
        }
        return state
    }

    private guess(
        state: HorselessProjectedState,
        { playerId }: { playerId: string },
        random: () => number
    ): string {
        const player = state.players.find((candidate) => candidate.playerId === playerId)
        if (!player) throw Error(`No player ${playerId} played a card`)
        const possible = deckFor(brandOf(player.color), state.introductory).filter(
            ({ id, year }) => year <= state.year && !player.playedCards.includes(id)
        )
        return possible[Math.floor(random() * possible.length)].id
    }
}

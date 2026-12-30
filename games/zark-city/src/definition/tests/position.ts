import type { Pyramid, Territory } from '../../model/board.js'
import { ALL_CARDS } from '../../model/cards.js'
import type { ZarkCityProjectedState } from '../../model/gameState.js'
import { MachineState } from '../states.js'
import { createGame, playerIdsFor, startGame, type ZarkCityGame } from './playthrough.js'

export type PositionSetup = {
    players?: number
    territories?: Territory[]
    pyramids?: Pyramid[]
    hands?: number[][]
    deck?: number[]
    discard?: number[]
    turn?: number
    // Whether the turn's first card is still to be drawn.
    drawn?: boolean
}

// A started game rewritten to a position: colour `turn` (0 by default) about to take its option.
export function position(setup: PositionSetup = {}): {
    game: ZarkCityGame
    state: ZarkCityProjectedState
} {
    const { game, state } = startGame(createGame({}, playerIdsFor(setup.players ?? 2)))
    const territories = setup.territories ?? []
    const used = new Set<number>([
        ...territories.map((territory) => territory.cardId),
        ...(setup.hands ?? []).flat()
    ])
    state.board = { territories, pyramids: setup.pyramids ?? [] }
    state.factions.forEach((faction, index) => {
        const hand = setup.hands?.[index] ?? []
        faction.hand = [...hand]
        faction.handCount = hand.length
        faction.bid = undefined
        faction.hasBid = undefined
        faction.starter = undefined
    })
    state.discard = [...(setup.discard ?? [])]
    const deck = setup.deck ?? ALL_CARDS.filter((cardId) => !used.has(cardId))
    state.deck = { items: [...deck], remaining: deck.length }
    const factionId = setup.turn ?? 0
    const playerId = state.factions[factionId]?.playerId ?? ''
    const drawn = setup.drawn ?? true
    state.turnManager.series = [{ type: 'turn', playerId, start: 0 }]
    state.machineState = drawn ? MachineState.ChoosingOption : MachineState.Drawing
    state.activePlayerIds = [playerId]
    return { game, state }
}

export function at(id: number, x: number, y: number): Pyramid {
    return { id, x, y }
}

import type { GameConfig } from '@tabletop/common'
import { Facing, minorCard, Suit } from '@tabletop/card-territory'
import { MachineState } from '../states.js'
import type { Pyramid, Territory } from '../../model/board.js'
import { deckCards } from '../../model/cards.js'
import type { ZarcanaProjectedState } from '../../model/gameState.js'
import { newTurn } from '../../model/turn.js'
import { createGame, playerIdsFor, startGame, type ZarcanaGame } from './playthrough.js'

export const SPOT = (suit: Suit, rank = 2) => minorCard(suit, rank)

export type PositionSetup = {
    players?: number
    config?: GameConfig
    // Each card a territory; a list stacks cards bottom first.
    territories?: { x: number; y: number; cards: number[] }[]
    pyramids?: Pyramid[]
    hands?: number[][]
    discard?: number[]
    deck?: number[]
    turn?: number
    reshuffled?: boolean
}

// A started game rewritten to a position: colour `turn` (0 by default) about to choose its option.
export function position(setup: PositionSetup = {}): {
    game: ZarcanaGame
    state: ZarcanaProjectedState
} {
    const { game, state } = startGame(
        createGame(setup.config ?? {}, playerIdsFor(setup.players ?? 2))
    )
    const territories: Territory[] = (setup.territories ?? []).map((territory) => ({
        x: territory.x,
        y: territory.y,
        layers: [...territory.cards]
    }))
    const used = new Set<number>([
        ...(setup.territories ?? []).flatMap((territory) => territory.cards),
        ...(setup.hands ?? []).flat(),
        ...(setup.discard ?? [])
    ])
    state.board = { territories, pyramids: setup.pyramids ?? [] }
    state.factions.forEach((faction, index) => {
        const hand = setup.hands?.[index] ?? []
        faction.hand = [...hand]
        faction.handCount = hand.length
        faction.bid = undefined
        faction.hasBid = undefined
    })
    state.discard = [...(setup.discard ?? [])]
    const deck = setup.deck ?? deckCards(true).filter((cardId) => !used.has(cardId))
    state.deck = { items: [...deck], remaining: deck.length }
    state.bidderIds = []
    state.mandatoryBids = false
    state.reshuffled = setup.reshuffled ?? false
    const factionId = setup.turn ?? 0
    const playerId = state.factions[factionId]?.playerId ?? ''
    state.turn = newTurn()
    state.turnManager.series = [{ type: 'turn', playerId, start: 0 }]
    state.machineState = MachineState.ChoosingOption
    state.activePlayerIds = [playerId]
    return { game, state }
}

export function pyramid(id: number, x: number, y: number, facing: Facing = Facing.Up): Pyramid {
    return { id, x, y, facing }
}

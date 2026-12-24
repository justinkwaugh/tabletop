import * as Type from 'typebox'
import { samePiece, PieceKind, SpyPlace, SpyPost } from './pieces.js'
import type { HydratedPaxGameState } from './gameState.js'
import { bandEmpire } from './influence.js'

export type TravelLeg = Type.Static<typeof TravelLeg>
export const TravelLeg = Type.Object({ from: SpyPlace, to: SpyPlace })

// Rule E5.1: the tableaus form one ring around the table, each running into the next.
export function tableauRing(state: HydratedPaxGameState): number[] {
    return state.seatedPlayers().flatMap((player) => player.tableau.map(({ cardId }) => cardId))
}

export function sameSpyPlace(a: SpyPlace, b: SpyPlace): boolean {
    return samePiece({ kind: PieceKind.Spy, ...a }, { kind: PieceKind.Spy, ...b })
}

// Moving to another place on the same card takes a step off it and a step back.
export function travelDistance(
    ring: readonly number[],
    from: number,
    to: number
): number | undefined {
    const start = ring.indexOf(from)
    const end = ring.indexOf(to)
    if (start < 0 || end < 0) return undefined
    if (from === to) return ring.length > 1 ? 2 : undefined
    const steps = Math.abs(start - end)
    return Math.min(steps, ring.length - steps)
}

export function postsFor(state: HydratedPaxGameState, playerId: string, cardId: number): SpyPost[] {
    const owner = state.ownerOf(cardId)
    if (!owner) return []
    if (owner.playerId === playerId) return [SpyPost.Card]
    const { spies } = state.tableauCard(cardId)
    const bands = [SpyPost.Patriot, SpyPost.Prize].filter(
        (post) =>
            bandEmpire(cardId, post) !== undefined &&
            !spies.some((spy) => spy.playerId === playerId && spy.post === post)
    )
    return [...bands, SpyPost.Card]
}

export type TravelDestination = { place: SpyPlace; distance: number }

export function travelDestinations(
    state: HydratedPaxGameState,
    playerId: string,
    from: SpyPlace,
    steps: number
): TravelDestination[] {
    const ring = tableauRing(state)
    return ring.flatMap((cardId) => {
        const distance = travelDistance(ring, from.cardId, cardId)
        if (distance === undefined || distance > steps) return []
        return postsFor(state, playerId, cardId)
            .map((post) => ({ place: { cardId, post }, distance }))
            .filter(({ place }) => !sameSpyPlace(place, from))
    })
}

export function moveSpy(state: HydratedPaxGameState, playerId: string, leg: TravelLeg) {
    state.removeSpy(leg.from.cardId, playerId, leg.from.post)
    state.tableauCard(leg.to.cardId).spies.push({ playerId, post: leg.to.post })
}

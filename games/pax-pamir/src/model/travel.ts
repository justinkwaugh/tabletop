import * as Type from 'typebox'
import { cardDefinition } from '../components/cards.js'
import { Capability } from '../components/khyberKnives.js'
import type { Region } from '../components/regions.js'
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

// How a player's spies can travel between the cards of all tableaus.
export type TravelRoads = {
    ring: readonly number[]
    // The region of each card, where cards of one region lie next to each other.
    regions?: ReadonlyMap<number, Region>
    // How far one star takes a spy.
    stride: number
}

export function travelRoads(state: HydratedPaxGameState, playerId: string): TravelRoads {
    const player = state.getPlayerState(playerId)
    const ring = tableauRing(state)
    return {
        ring,
        ...(player.commands(Capability.StrangeBedfellows)
            ? { regions: new Map(ring.map((cardId) => [cardId, cardDefinition(cardId).region])) }
            : {}),
        stride: player.commands(Capability.IntelligenceInfrastructure) ? 2 : 1
    }
}

function around(ring: readonly number[], start: number, end: number): number {
    const steps = Math.abs(start - end)
    return Math.min(steps, ring.length - steps)
}

// The fewest cards from one to another. Where cards of a region lie next to each other, a way that
// uses that goes along the ring to one card, over to another of its region, and so on.
function cardsBetween({ ring, regions }: TravelRoads, start: number, end: number): number {
    if (!regions) return around(ring, start, end)
    const distances = new Map([[start, 0]])
    const queue = [start]
    for (const at of queue) {
        const distance = distances.get(at) ?? 0
        if (at === end) return distance
        ring.forEach((cardId, to) => {
            const near = around(ring, at, to) === 1
            const kin = regions.get(cardId) === regions.get(ring[at])
            if ((near || kin) && !distances.has(to)) {
                distances.set(to, distance + 1)
                queue.push(to)
            }
        })
    }
    return Infinity
}

// The stars it takes a spy to go from one card to another. Moving to another place on the same card
// takes a step off it and a step back.
export function travelDistance(roads: TravelRoads, from: number, to: number): number | undefined {
    const { ring, stride } = roads
    const start = ring.indexOf(from)
    const end = ring.indexOf(to)
    if (start < 0 || end < 0) return undefined
    if (from === to) return ring.length > 1 ? Math.ceil(2 / stride) : undefined
    return Math.ceil(cardsBetween(roads, start, end) / stride)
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
    const roads = travelRoads(state, playerId)
    return roads.ring.flatMap((cardId) => {
        const distance = travelDistance(roads, from.cardId, cardId)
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

import * as Type from 'typebox'
import { CRAFTSMEN, technologyCard } from '../components/craftsmen.js'
import { ALAJIRE_REQUIREMENT, GODS, GU_TECHNOLOGY_REQUIREMENT, GodId } from '../components/gods.js'
import {
    MAX_REQUIREMENT,
    STARTING_REQUIREMENT,
    levelVictoryPoints,
    monumentVictoryPoints
} from '../components/setup.js'
import { SPECIALISTS } from '../components/specialists.js'
import type { HydratedZimbabweGameState, Monument } from './gameState.js'

export function guestVictoryPoints(monument: Monument): number {
    return (monument.guestLevels ?? []).reduce(
        (total, level) => total + levelVictoryPoints(level),
        0
    )
}

// A monument scores for its owner, less the levels Yemoja's player added, which score for them.
export function monumentPoints(
    state: HydratedZimbabweGameState,
    monument: Monument,
    playerId: string
): number {
    const guest = guestVictoryPoints(monument)
    const own = monument.playerId === playerId ? monumentVictoryPoints(monument.level) - guest : 0
    return own + (state.adores(playerId, GodId.Yemoja) ? guest : 0)
}

export function victoryPoints(state: HydratedZimbabweGameState, playerId: string): number {
    const monuments = state.monuments.reduce(
        (total, monument) => total + monumentPoints(state, monument, playerId),
        0
    )
    const craftsmen = state.craftsmen
        .filter((craftsman) => craftsman.playerId === playerId)
        .reduce((total, craftsman) => total + CRAFTSMEN[craftsman.type].victoryPoints, 0)
    return monuments + craftsmen
}

export function technologyRequirement(state: HydratedZimbabweGameState, playerId: string): number {
    const technologies = state.technologiesOf(playerId)
    if (state.adores(playerId, GodId.Gu)) return technologies.length * GU_TECHNOLOGY_REQUIREMENT
    return technologies.reduce(
        (total, technology) => total + technologyCard(technology.cardId).requirement,
        0
    )
}

// What Alajire adds to the requirement of every player but his own.
export function suffering(state: HydratedZimbabweGameState, playerId: string): number {
    const alajire = state.adoredGod(GodId.Alajire)
    return alajire && alajire.playerId !== playerId ? ALAJIRE_REQUIREMENT : 0
}

// The requirement as the cards add up, which Alajire can take past the most a marker shows.
export function countedRequirement(state: HydratedZimbabweGameState, playerId: string): number {
    const godId = state.godOf(playerId)
    const specialists = state.specialists
        .filter((specialist) => specialist.playerId === playerId)
        .reduce((total, specialist) => total + SPECIALISTS[specialist.id].requirement, 0)
    return (
        STARTING_REQUIREMENT +
        technologyRequirement(state, playerId) +
        specialists +
        (godId ? GODS[godId].requirement : 0) +
        suffering(state, playerId)
    )
}

export function victoryRequirement(state: HydratedZimbabweGameState, playerId: string): number {
    return Math.min(countedRequirement(state, playerId), MAX_REQUIREMENT)
}

// A card may be taken only if the requirement, counted in full, then stands at 40 or less.
export function requirementAllows(
    state: HydratedZimbabweGameState,
    playerId: string,
    increase: number
): boolean {
    return countedRequirement(state, playerId) + increase <= MAX_REQUIREMENT
}

// A marker that moves lands on top of any markers already at its new space.
export function moveRequirementMarker(state: HydratedZimbabweGameState, playerId: string) {
    state.requirementMarkers = [
        ...state.requirementMarkers.filter((id) => id !== playerId),
        playerId
    ]
}

// Players from the highest requirement down; of players level with each other, the one whose
// marker lies underneath comes first.
export function requirementOrder(state: HydratedZimbabweGameState): string[] {
    return [...state.requirementMarkers].sort(
        (a, b) =>
            victoryRequirement(state, b) - victoryRequirement(state, a) ||
            state.requirementMarkers.indexOf(a) - state.requirementMarkers.indexOf(b)
    )
}

export type Standing = Type.Static<typeof Standing>
export const Standing = Type.Object({
    playerId: Type.String(),
    victoryPoints: Type.Integer(),
    requirement: Type.Integer(),
    // Points past the requirement; negative while the player is short of it.
    margin: Type.Integer()
})

export function standings(state: HydratedZimbabweGameState): Standing[] {
    return state.players.map((player) => {
        const points = victoryPoints(state, player.playerId)
        const requirement = victoryRequirement(state, player.playerId)
        return {
            playerId: player.playerId,
            victoryPoints: points,
            requirement,
            margin: points - requirement
        }
    })
}

// The winner once anyone has met their requirement: whoever is furthest past it, then Xango's
// player, then the most points, then the earliest in the order of play.
export function winnerOf(state: HydratedZimbabweGameState): string | undefined {
    const finished = standings(state).filter((standing) => standing.margin >= 0)
    if (finished.length === 0) return undefined
    const xango = (playerId: string) => (state.adores(playerId, GodId.Xango) ? 1 : 0)
    const order = state.turnManager.turnOrder
    const [winner] = finished.sort(
        (a, b) =>
            b.margin - a.margin ||
            xango(b.playerId) - xango(a.playerId) ||
            b.victoryPoints - a.victoryPoints ||
            order.indexOf(a.playerId) - order.indexOf(b.playerId)
    )
    return winner.playerId
}

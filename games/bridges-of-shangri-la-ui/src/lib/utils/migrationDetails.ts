import { MigrationOutcome, type Discipline, type Migration } from '@tabletop/bridges-of-shangri-la'
import type { Rank } from '$lib/board/geometry.js'

export type MigratedScholar = { discipline: Discipline; playerId: string; rank: Rank }

export function rankOnArrival(outcome: MigrationOutcome): Rank {
    return outcome === MigrationOutcome.Joins ? 'student' : 'master'
}

export function arrivedScholars({ migrants }: Migration): MigratedScholar[] {
    return migrants
        .filter(({ outcome }) => outcome !== MigrationOutcome.Returns)
        .map(({ discipline, playerId, outcome }) => ({
            discipline,
            playerId,
            rank: rankOnArrival(outcome)
        }))
}

// Migrants that found no place, and the rivals that others displaced.
export function returnedScholars({ migrants }: Migration): MigratedScholar[] {
    return migrants.flatMap(({ discipline, playerId, outcome, displaced }): MigratedScholar[] => {
        if (outcome === MigrationOutcome.Returns) {
            return [{ discipline: discipline, playerId, rank: 'student' }]
        }
        if (!displaced) {
            return []
        }
        const rival = { discipline: discipline, playerId: displaced.playerId }
        const master: MigratedScholar = { ...rival, rank: 'master' }
        return displaced.scholars === 1 ? [master] : [master, { ...rival, rank: 'student' }]
    })
}

// What decided which village is stronger, when it was not the number of scholars.
export function tieBreak({ origin, destination, originStronger }: Migration): string | undefined {
    if (origin.scholars !== destination.scholars) {
        return undefined
    }
    if (origin.masters === destination.masters) {
        return 'tie'
    }
    return originStronger
        ? `${origin.masters} masters to ${destination.masters}`
        : `${destination.masters} masters to ${origin.masters}`
}

export function strongerVillage(migration: Migration): string {
    const village = migration.originStronger ? 'Origin stronger' : 'Destination stronger'
    const decider = tieBreak(migration)
    return decider ? `${village}, ${decider}` : village
}

export function peaceNote({ peace }: Migration, from: number): string | undefined {
    if (peace.length === 0) {
        return undefined
    }
    if (peace.length === 2) {
        return 'Both villages at peace'
    }
    return peace[0] === from ? 'Origin at peace' : 'Destination at peace'
}

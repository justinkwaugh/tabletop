import { MigrationOutcome, type Discipline, type Migration } from '@tabletop/bridges-of-shangri-la'
import type { Rank, TokenShape } from '$lib/board/geometry.js'

export type MigratedScholar = { discipline: Discipline; playerId: string; shows: TokenShape }

export function rankOnArrival(outcome: MigrationOutcome): Rank {
    return outcome === MigrationOutcome.Joins ? 'student' : 'master'
}

export function arrivedScholars({ migrants }: Migration): MigratedScholar[] {
    return migrants
        .filter(({ outcome }) => outcome !== MigrationOutcome.Returns)
        .map(({ discipline, playerId, outcome }) => ({
            discipline,
            playerId,
            shows: rankOnArrival(outcome)
        }))
}

function turnedBackStudents({ migrants }: Migration): MigratedScholar[] {
    return migrants
        .filter(({ outcome }) => outcome === MigrationOutcome.Returns)
        .map(({ discipline, playerId }) => ({ discipline, playerId, shows: 'student' }))
}

function displacedRivals({ migrants }: Migration): MigratedScholar[] {
    return migrants.flatMap(({ discipline, displaced }): MigratedScholar[] => {
        if (!displaced) {
            return []
        }
        const shows = displaced.scholars === 1 ? 'master' : 'stack'
        return [{ discipline, playerId: displaced.playerId, shows }]
    })
}

export function eliminatedScholars(migration: Migration): MigratedScholar[] {
    return migration.originStronger ? displacedRivals(migration) : turnedBackStudents(migration)
}

export function returnedScholars(migration: Migration): MigratedScholar[] {
    return migration.originStronger ? turnedBackStudents(migration) : []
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

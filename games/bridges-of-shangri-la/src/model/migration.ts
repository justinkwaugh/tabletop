import * as Type from 'typebox'
import type { HydratedBridgesGameBoard } from '../components/gameBoard.js'
import type { HydratedVillage } from '../components/village.js'
import { Discipline } from '../definition/discipline.js'

export enum MigrationOutcome {
    Settles = 'settles',
    Displaces = 'displaces',
    Joins = 'joins',
    Returns = 'returns'
}

export type Migrant = Type.Static<typeof Migrant>
export const Migrant = Type.Object({
    discipline: Type.Enum(Discipline),
    playerId: Type.String(),
    outcome: Type.Enum(MigrationOutcome),
    displaced: Type.Optional(
        Type.Object({ playerId: Type.String(), scholars: Type.Integer({ minimum: 1 }) })
    )
})

export type VillageStrength = Type.Static<typeof VillageStrength>
export const VillageStrength = Type.Object({
    scholars: Type.Integer({ minimum: 0 }),
    masters: Type.Integer({ minimum: 0 })
})

export type Migration = Type.Static<typeof Migration>
export const Migration = Type.Object({
    originStronger: Type.Boolean(),
    origin: VillageStrength,
    destination: VillageStrength,
    migrants: Type.Array(Migrant),
    peace: Type.Array(Type.Integer())
})

function strengthOf(village: HydratedVillage): VillageStrength {
    return { scholars: village.strength(), masters: village.numberOfMasters() }
}

function isOriginStronger(origin: VillageStrength, destination: VillageStrength): boolean {
    return origin.scholars === destination.scholars
        ? origin.masters > destination.masters
        : origin.scholars > destination.scholars
}

function resolveMigrant(
    discipline: Discipline,
    playerId: string,
    destination: HydratedVillage,
    originStronger: boolean
): Migrant {
    const resident = destination.spaces[discipline]
    if (resident === undefined) {
        return { discipline, playerId, outcome: MigrationOutcome.Settles }
    }
    if (!originStronger) {
        return { discipline, playerId, outcome: MigrationOutcome.Returns }
    }
    if (resident.playerId === playerId) {
        return {
            discipline,
            playerId,
            outcome: resident.student ? MigrationOutcome.Returns : MigrationOutcome.Joins
        }
    }
    return {
        discipline,
        playerId,
        outcome: MigrationOutcome.Displaces,
        displaced: { playerId: resident.playerId, scholars: resident.student ? 2 : 1 }
    }
}

export function resolveMigration(
    board: HydratedBridgesGameBoard,
    from: number,
    to: number
): Migration {
    const origin = board.villages[from]
    const destination = board.villages[to]
    const strengths = { origin: strengthOf(origin), destination: strengthOf(destination) }
    const originStronger = isOriginStronger(strengths.origin, strengths.destination)
    const migrants = Object.values(Discipline).flatMap((discipline) => {
        const space = origin.spaces[discipline]
        return space?.student
            ? [resolveMigrant(discipline, space.playerId, destination, originStronger)]
            : []
    })
    const peace = [from, to].filter((village) => board.villages[village].neighbors.length === 1)
    return { originStronger, ...strengths, migrants, peace }
}

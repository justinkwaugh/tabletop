import { GameKind, NormalRanking, Pig, rankingOf, type Contract } from '@tabletop/doppelkopf'
import type { Names } from './actionDescription.js'
import { contractText } from './contractText.js'

export const PigNames: Readonly<Record<Pig, string>> = {
    [Pig.Schweine]: 'Schweine',
    [Pig.Hyperschweine]: 'Hyperschweine'
}

// Who declared each this hand.
export type PigTable = { readonly schweine?: string; readonly hyperschweine?: string }

const Pigs = [Pig.Schweine, Pig.Hyperschweine]

export function pigsOf(table: PigTable, playerId: string): Pig[] {
    return Pigs.filter((pig) => table[pig] === playerId)
}

// Why this hand's trumps are not the usual ones: "Schweine · Anna", "Queen solo · Bert". Empty when
// they are; a ♦ solo's are.
export function trumpChanges(
    table: PigTable & { readonly contract?: Contract },
    names: Names
): string[] {
    const solo =
        rankingOf(table.contract?.kind ?? GameKind.Normal) === NormalRanking
            ? undefined
            : contractText(table.contract, names)
    const pigs = Pigs.flatMap((pig) => {
        const playerId = table[pig]
        return playerId === undefined ? [] : [`${PigNames[pig]} · ${names.name(playerId)}`]
    })
    return [...(solo === undefined ? [] : [solo]), ...pigs]
}

// How many of the trumps, from the highest, are there because they were declared.
export function liftedTrumps(table: PigTable): number {
    return Pigs.filter((pig) => table[pig] !== undefined).length
}

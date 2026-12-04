import * as Type from 'typebox'
import {
    BessId,
    BrId,
    CfrId,
    CrId,
    DrId,
    F1Id,
    F2Id,
    F3Id,
    F4Id,
    F5Id,
    F6Id,
    GwrId,
    LcrId,
    LwrId,
    MrId,
    P1Id,
    P2Id,
    P3Id,
    P4Id,
    P5Id,
    P6Id,
    P7Id,
    P8Id,
    SzId,
    TrId,
    VrlId
} from './ids.js'

/**
 * The variants of §XI, each on a board of its own: Transylvania (two players, short), Regatul
 * României, the Kingdom of Romania (two or three players, long), and Amira on the Regatul
 * României board, a third player run by the rules (two players).
 */
export const VariantRomaniaSchema = Type.Union([
    Type.Literal('transylvania'),
    Type.Literal('kingdom'),
    Type.Literal('amira')
])
export type VariantRomania = Type.Static<typeof VariantRomaniaSchema>
export const VariantIdsRomania: readonly VariantRomania[] = VariantRomaniaSchema.anyOf.map(
    (literal) => literal.const
)

/** What a game is set up with: the base game's terms or its variant's. */
export type SetupRomania = {
    variant?: VariantRomania
    /** Each player's starting capital, by player count. */
    startingCash: Readonly<Record<number, number>>
    certificateLimits: Readonly<Record<number, number>>
    privateIds: readonly string[]
    majorIds: readonly string[]
    investorIds: readonly string[]
    /** How many of each train the bank holds, where the variant changes it. */
    trains?: Readonly<Record<string, number>>
    /** Investors whose home the variant's board prints elsewhere, on a red tile of its own. */
    investorHomes?: Readonly<Record<string, string>>
}

const AllMajorIds = [GwrId, VrlId, MrId, LcrId, CrId, DrId, LwrId, SzId, CfrId, BessId, BrId, TrId]
const KingdomMajorIds = [BessId, CfrId, DrId, GwrId, LcrId, LwrId, MrId, VrlId]
const KingdomInvestorIds = [F1Id, F2Id, F3Id, F6Id]
/** The Regatul României prints Vienna and Budapest at G9, F1's home. */
const KingdomInvestorHomes = { [F1Id]: 'G9' }

const trains = (
    two: number,
    twoPlus: number,
    three: number,
    threePlus: number,
    four: number,
    fourPlus: number
) => ({
    '2': two,
    '2+2': twoPlus,
    '3': three,
    '3+3': threePlus,
    '4': four,
    '4+4': fourPlus,
    '6': 2,
    '6E': 1,
    '8': 1,
    // A restored 2-train is the back of a 2-train card (§VII.3.5.1).
    '2R': two
})

/**
 * The base game (§IV 13; the rulebook prints Ł360 for six players, the stock market board and
 * 18xx.games Ł340, followed here).
 */
export const StandardSetupRomania: SetupRomania = {
    startingCash: { 3: 600, 4: 480, 5: 400, 6: 340 },
    certificateLimits: { 3: 20, 4: 16, 5: 14, 6: 12 },
    privateIds: [P1Id, P2Id, P3Id, P4Id, P5Id, P6Id, P7Id, P8Id],
    majorIds: AllMajorIds,
    investorIds: [F1Id, F2Id, F3Id, F4Id, F5Id, F6Id]
}

/** Each variant's terms (§XI.1–XI.3), the companies those whose homes its board shows. */
export const VariantSetupsRomania: Readonly<Record<VariantRomania, SetupRomania>> = {
    transylvania: {
        variant: 'transylvania',
        startingCash: { 2: 350 },
        certificateLimits: { 2: 11 },
        privateIds: [P1Id, P3Id, P5Id, P8Id],
        majorIds: [CrId, SzId, BrId, TrId],
        investorIds: [F1Id, F4Id, F5Id],
        trains: trains(6, 3, 3, 2, 2, 2)
    },
    kingdom: {
        variant: 'kingdom',
        startingCash: { 2: 700, 3: 500 },
        certificateLimits: { 2: 22, 3: 18 },
        privateIds: [P1Id, P4Id, P5Id, P6Id, P7Id],
        majorIds: KingdomMajorIds,
        investorIds: KingdomInvestorIds,
        investorHomes: KingdomInvestorHomes,
        trains: trains(8, 4, 4, 4, 4, 4)
    },
    amira: {
        variant: 'amira',
        startingCash: { 2: 700 },
        certificateLimits: { 2: 22 },
        privateIds: [P1Id, P4Id, P5Id, P6Id, P7Id, P8Id],
        majorIds: [...KingdomMajorIds, TrId],
        investorIds: KingdomInvestorIds,
        investorHomes: KingdomInvestorHomes,
        trains: trains(8, 4, 4, 3, 3, 3)
    }
}

/** The players each board is for. */
export const VariantPlayerCountsRomania: Readonly<Record<VariantRomania, readonly number[]>> = {
    transylvania: [2],
    kingdom: [2, 3],
    amira: [2]
}

/**
 * The variant a game plays: the one chosen, where it is for this many players. A two-player game
 * set to the whole map plays the Regatul României, the variant for two or three; a game set to a
 * variant for fewer players plays the whole map.
 */
export function variantForRomania(
    chosen: string | undefined,
    playerCount: number
): VariantRomania | undefined {
    const variant = VariantIdsRomania.find((id) => id === chosen)
    if (variant && VariantPlayerCountsRomania[variant].includes(playerCount)) return variant
    return playerCount < 3 ? 'kingdom' : undefined
}

export function setupRomania(state: { variant?: VariantRomania }): SetupRomania {
    return state.variant ? VariantSetupsRomania[state.variant] : StandardSetupRomania
}

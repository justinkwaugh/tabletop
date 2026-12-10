import { PrivateCatalog, placeReference as place } from '@tabletop/18xx'
import {
    BeijnesId,
    BorsigId,
    CreditMobilierId,
    DiepenbrockId,
    HandelsvereenigingId,
    KabinetId,
    KoninklijkeFabriekId,
    LaantjeId,
    OutshoornId,
    PincoffsId,
    RoosendaalId,
    StorkId,
    VoomberghId
} from './ids.js'
import { Phases1839 } from './trains.js'

export const SharesPerCompany1839 = 10

export type Company1839 = {
    id: string
    name: string
    /** Every station marker, its two free homes included (Table 14.1). */
    stations: number
    /** Money beyond ten times its price on floating (Table 14.1). */
    extraCapital?: number
}

/** The eight Spoorwegmaatschappijen, parred on the major market (Table 14.1). */
export const Majors1839: readonly Company1839[] = [
    { id: 'AMS', name: 'Aken-Maastrichtsche Spoorweg-Maatschappij', stations: 5 },
    {
        id: 'HIJSM',
        name: 'Hollandsche IJzeren Spoorweg-Maatschappij',
        stations: 5,
        extraCapital: 100
    },
    { id: 'MSS', name: 'Maatschappij tot Exploitatie van Staatsspoorwegen', stations: 5 },
    { id: 'NBDS', name: 'Noord-Brabantsch-Duitsche Spoorweg-Maatschappij', stations: 4 },
    { id: 'NCS', name: 'Nederlandsche Centraal-Spoorweg-Maatschappij', stations: 3 },
    { id: 'NRS', name: 'Nederlandsche Rhijnspoorweg-Maatschappij', stations: 3 },
    { id: 'NWS', name: 'Nederlandsch-Westfaalsche Spoorweg-Maatschappij', stations: 5 },
    {
        id: 'ZHESM',
        name: 'Zuid-Hollandsche Electrische Spoorweg-Maatschappij',
        stations: 5,
        extraCapital: 100
    }
]

/** The eight Lokaalspoorwegen, parred on the local market (Table 14.1). */
export const Locals1839: readonly Company1839[] = Array.from({ length: 8 }, (_, index) => ({
    id: `L${index + 1}`,
    name: `Lokaalspoorwegen #${index + 1}`,
    stations: 3
}))

export const PublicCompanies1839: readonly Company1839[] = [...Majors1839, ...Locals1839]
export const PublicCompanyIds1839: readonly string[] = PublicCompanies1839.map(({ id }) => id)

export function isLocal(companyId: string): boolean {
    return Locals1839.some((company) => company.id === companyId)
}
export function isPublicCompany(companyId: string): boolean {
    return PublicCompanyIds1839.includes(companyId)
}
export function publicCompany1839(companyId: string): Company1839 | undefined {
    return PublicCompanies1839.find((company) => company.id === companyId)
}

/** Brown privates, each bringing a major dealt at setup (§14.2.3.3). */
export const BrownPrivateIds: readonly string[] = [OutshoornId, BorsigId, VoomberghId]
export const YellowPrivateIds: readonly string[] = [PincoffsId, BeijnesId]
/** The yellow and brown privates, which become a local as they close (§14.2.3). */
export const ConvertingPrivateIds: readonly string[] = [...YellowPrivateIds, ...BrownPrivateIds]
/** The green privates, which companies may buy from light green (§14.2.2). */
export const GreenPrivateIds: readonly string[] = [LaantjeId, RoosendaalId]

/** The privates that come with shares of a brown private's major, and the shares they bring (§4). */
export const PrivateMajorShares1839: Readonly<
    Record<string, { brownPrivateId: string; percent: number }>
> = {
    [OutshoornId]: { brownPrivateId: OutshoornId, percent: 30 },
    [BorsigId]: { brownPrivateId: BorsigId, percent: 30 },
    [VoomberghId]: { brownPrivateId: VoomberghId, percent: 30 },
    [BeijnesId]: { brownPrivateId: BorsigId, percent: 10 },
    [StorkId]: { brownPrivateId: VoomberghId, percent: 20 }
}

/** The major dealt to the brown private whose shares a private comes with, if it comes with any. */
export function privateMajorId1839(
    state: { readonly privateMajors: Readonly<Record<string, string>> },
    privateId: string
): string | undefined {
    const shares = PrivateMajorShares1839[privateId]
    return shares && state.privateMajors[shares.brownPrivateId]
}

/** Privates left out of small games (§4). */
export const OmittedPrivateIds: Readonly<Record<number, readonly string[]>> = {
    2: [KoninklijkeFabriekId, CreditMobilierId, HandelsvereenigingId],
    3: [CreditMobilierId, HandelsvereenigingId],
    4: []
}

/** The majors a beginners' game keeps from Albert Voombergh (§4). */
export const ExpertMajorIds1839: readonly string[] = ['AMS', 'HIJSM', 'NBDS', 'ZHESM']

export const PrivateCatalog1839 = new PrivateCatalog(
    {
        closurePhaseId: 'gray',
        privates: [
            {
                id: PincoffsId,
                name: 'Lodewijk Pincoffs',
                faceValue: 90,
                revenue: 0,
                sale: 'never',
                closure: { closurePhaseId: 'dark-yellow' },
                description:
                    'Closes in dark yellow: its owner takes 40% of a new local, parred at ƒ25, and reserves its home stations.'
            },
            {
                id: BeijnesId,
                name: 'J J Beijnes',
                faceValue: 100,
                revenue: 0,
                sale: 'never',
                closure: { closurePhaseId: 'dark-green' },
                description:
                    'Closes in dark green: its owner takes 40% of a new local, parred at ƒ25, and reserves its home stations.'
            },
            {
                id: LaantjeId,
                name: 'Het Laantje van Van der Gaag',
                faceValue: 90,
                revenue: 10,
                sale: { minimum: 1, maximum: 90 },
                blocks: { locationIds: ['H7'], until: 'company-owned' },
                description: `From light green a company may buy it from a player for ƒ1 to ƒ90. Blocks ${place('H7')} until a company buys it. The owning company may lay an additional yellow tile for ƒ20, with no terrain cost on ${place('H7')}, which closes it.`
            },
            {
                id: RoosendaalId,
                name: 'Spoorlijn Roosendaal - Vlissingen',
                faceValue: 100,
                revenue: 10,
                sale: { minimum: 1, maximum: 100 },
                description: `From light green a company may buy it from a player for ƒ1 to ƒ100. For a total of ƒ80 the owning company may lay or upgrade a tile at ${place('I16')} or ${place('K16')}, place a station there, or both, whether or not it is connected, which closes it. They count as its tile lay and its station of the round.`
            },
            {
                id: KabinetId,
                name: 'Kabinet-Rochussen',
                faceValue: 110,
                revenue: 30,
                sale: 'never',
                description:
                    'From blue its owner may move a company’s station to a legal place, free, as that company’s station of the round and with its director’s agreement. A government station takes its old place. Closes when used.'
            },
            {
                id: DiepenbrockId,
                name: 'Diepenbrock en Reigers te Ulft',
                faceValue: 130,
                revenue: 0,
                sale: 'never',
                closure: { closurePhaseId: 'dark-brown' },
                description:
                    'Becomes an R4 train in dark brown, which its owner may then give to any floated company whose director agrees.'
            },
            {
                id: CreditMobilierId,
                name: 'Crédit Mobilier',
                faceValue: 140,
                revenue: 0,
                sale: 'never',
                closure: { closurePhaseId: 'dark-brown' },
                description:
                    'In dark brown it pays its owner ƒ800 and becomes the Rotterdamsche Handelsvereeniging, which costs them ƒ100 each operating round.'
            },
            {
                id: KoninklijkeFabriekId,
                name: 'Koninklijke Fabriek van Stoom en andere Werktuigen',
                faceValue: 180,
                revenue: 0,
                sale: 'never',
                description:
                    'Pays ƒ20 more each operating round, from ƒ0; no more than ƒ40, and that from ƒ40 again, while its owner directs no company.'
            },
            {
                id: StorkId,
                name: 'Weefgoederenfabrique C.T. Stork & Co',
                faceValue: 240,
                revenue: 30,
                sale: 'never'
            },
            {
                id: OutshoornId,
                name: 'Cornelis Outshoorn',
                faceValue: 200,
                revenue: 40,
                sale: 'never',
                closure: { closurePhaseId: 'light-brown' },
                description:
                    'Its buyer pars the company at once. Closes in light brown, or after the company buys a train: its owner takes 40% of a new local, parred at ƒ25, and reserves its home stations.'
            },
            {
                id: BorsigId,
                name: 'August Borsig',
                faceValue: 210,
                revenue: 40,
                sale: 'never',
                closure: { closurePhaseId: 'light-brown' },
                description:
                    'Its buyer pars the company at once. Closes in light brown, or after the company buys a train: its owner takes 40% of a new local, parred at ƒ25, and reserves its home stations.'
            },
            {
                id: VoomberghId,
                name: 'Albert Voombergh',
                faceValue: 240,
                revenue: 60,
                sale: 'never',
                closure: { closurePhaseId: 'light-brown' },
                description:
                    'Its buyer pars the company at once. Closes in light brown, or after the company buys a train: its owner takes 40% of a new local, parred at ƒ25, and reserves its home stations.'
            },
            {
                id: HandelsvereenigingId,
                name: 'Rotterdamsche Handelsvereeniging',
                faceValue: 0,
                revenue: 0,
                sale: 'never',
                closure: 'never',
                description:
                    'Takes the place of Crédit Mobilier. Its owner pays the bank ƒ100 as each operating round starts, raising the money if need be.'
            }
        ]
    },
    Phases1839
)

export const Privates1839 = PrivateCatalog1839.privates
/** The privates sold in the private auction: all but the one Crédit Mobilier becomes. */
export const AuctionedPrivateIds: readonly string[] = Privates1839.map(({ id }) => id).filter(
    (id) => id !== HandelsvereenigingId
)

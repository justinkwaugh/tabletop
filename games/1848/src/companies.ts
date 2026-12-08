import { PrivateCatalog } from '@tabletop/18xx'
import { Phases1848 } from './trains.js'

export const BankOfEnglandId1848 = 'BOE'
export const CommonwealthId1848 = 'COM'
export const CentralAustralianId1848 = 'CAR'
export const QueenslandId1848 = 'QR'

/** Every public company, and the Bank of England, has ten 10% shares (§5.0, §5.4.2). */
export const SharesPerCompany1848 = 10

export type Major1848 = {
    id: string
    name: string
    /** The station tokens on its charter, by cost: the home is free (§7.7.2). */
    stationCosts: readonly number[]
}

/** The eight public companies and their station tokens (§5.0, §7.7.2). */
export const Majors1848: readonly Major1848[] = [
    { id: 'QR', name: 'Queensland Government Railway', stationCosts: [0, 40, 100, 100, 100] },
    { id: CommonwealthId1848, name: 'Commonwealth Railways', stationCosts: [0, 0, 100, 100, 100] },
    { id: 'FT', name: 'Federal Territory Railway', stationCosts: [0, 40, 100, 100] },
    { id: 'VR', name: 'Victorian Railway', stationCosts: [0, 40, 100] },
    { id: 'SAR', name: 'South Australian Railway', stationCosts: [0, 40, 100, 100] },
    { id: 'WA', name: 'West Australian Railway', stationCosts: [0, 40, 100, 100, 100] },
    { id: 'NSW', name: 'New South Wales Railway', stationCosts: [0, 40, 100, 100] },
    {
        id: CentralAustralianId1848,
        name: 'Central Australian Railway',
        stationCosts: [0, 40, 100, 100]
    }
]
export const MajorIds1848: readonly string[] = Majors1848.map((company) => company.id)

export function major1848(companyId: string): Major1848 | undefined {
    return Majors1848.find((company) => company.id === companyId)
}

export const MelbourneHobsonsBayId = 'P1'
export const OodnadattaId = 'P2'
export const TasmanianRailwaysId = 'P3'
export const GhanPrivateId = 'P4'
export const TransAustralianId = 'P5'
export const NorthAustralianId = 'P6'

/** The six privates (§4); all close with the first 5/5+ train. */
export const PrivateCatalog1848 = new PrivateCatalog(
    {
        closurePhaseId: '5',
        privates: [
            {
                id: MelbourneHobsonsBayId,
                name: 'Melbourne & Hobson’s Bay Railway Company',
                faceValue: 30,
                revenue: 5,
                sale: { minimum: 1, maximum: 40 },
                description: 'No special powers.'
            },
            {
                id: OodnadattaId,
                name: 'Oodnadatta Railway',
                faceValue: 70,
                revenue: 10,
                sale: { minimum: 1, maximum: 80 },
                description:
                    'Once, the owning company, or a company its owner directs, may lay a yellow tile in a desert hex without paying the £40. The power outlives the private.'
            },
            {
                id: TasmanianRailwaysId,
                name: 'Tasmanian Railways',
                faceValue: 110,
                revenue: 15,
                sale: { minimum: 1, maximum: 140 },
                description:
                    'The owning company may place the Tasmania tile on a light blue hex besides its own build. When the first 5/5+ train is bought, the tile must be placed at once.'
            },
            {
                id: GhanPrivateId,
                name: 'The Ghan',
                faceValue: 170,
                revenue: 20,
                sale: { minimum: 1, maximum: 220 },
                description:
                    'Once, the owning company, or a company its owner directs, may buy a 2E train for £100 less. The power outlives the private.'
            },
            {
                id: TransAustralianId,
                name: 'Trans-Australian Railway',
                faceValue: 170,
                revenue: 25,
                sale: 'never',
                description:
                    'The buyer receives a 10% share of the QR. Cannot be sold to a company.'
            },
            {
                id: NorthAustralianId,
                name: 'North Australian Railway',
                faceValue: 230,
                revenue: 30,
                sale: 'never',
                description:
                    'The buyer receives the CAR director’s share, the CAR starting at £100. Closes when the CAR buys a train. Cannot be sold to a company.'
            }
        ]
    },
    Phases1848
)
export const Privates1848 = PrivateCatalog1848.privates

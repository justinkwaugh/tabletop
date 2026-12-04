import { PrivateCatalog } from '@tabletop/18xx'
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
import { InvestorHomesRomania } from './map.js'
import { CommunistPhaseId, PhasesRomania } from './trains.js'

export * from './ids.js'

/**
 * The share companies in the rulebook's order (§II.3.3); each has its home station and two more,
 * the first Ł40 and the second Ł100 (§VII.3.4).
 */
export const MajorsRomania = [
    { id: GwrId, name: 'Greater Walachian Railways' },
    { id: VrlId, name: 'Vârciorova-Roman Line' },
    { id: MrId, name: 'Moldavia Railways' },
    { id: LcrId, name: 'Lemberg-Czernowitz Railways' },
    { id: CrId, name: 'Crișana Railways' },
    { id: DrId, name: 'Dobrudja Railways' },
    { id: LwrId, name: 'Lesser Walachian Railways' },
    { id: SzId, name: 'Szatmár Railways' },
    { id: CfrId, name: 'Căile Ferate Române' },
    { id: BessId, name: 'Bessarabian Railways' },
    { id: BrId, name: 'Banat Railways' },
    { id: TrId, name: 'Transylvanian Railways' }
] as const satisfies readonly { id: string; name: string }[]
export type MajorIdRomania = (typeof MajorsRomania)[number]['id']

/** Station costs: home free, then Ł40 and Ł100, doubled in phase D (§VII.3.4). */
export const StationCostsRomania: readonly number[] = [0, 40, 100]

/** The foreign investors and their home stations (§II.3.2). */
export const ForeignInvestorsRomania = [
    { id: F1Id, name: 'Austro-Hungarian Investors', home: InvestorHomesRomania[F1Id] },
    { id: F2Id, name: 'Russian Investors', home: InvestorHomesRomania[F2Id] },
    { id: F3Id, name: 'British Investors', home: InvestorHomesRomania[F3Id] },
    { id: F4Id, name: 'Serbian Investors', home: InvestorHomesRomania[F4Id] },
    { id: F5Id, name: 'French Investors', home: InvestorHomesRomania[F5Id] },
    { id: F6Id, name: 'German Investors', home: InvestorHomesRomania[F6Id] }
] as const satisfies readonly { id: string; name: string; home: string }[]

/**
 * Privates keep their powers to the end, but pay nothing from the Communist phase, B2, and do not
 * start paying again when it ends (§II.3.1; Eric Brosius, BGG 2026-11-28).
 */
const survives = { survivesWhilePlayerOwned: { revenue: 0 } } as const

export const PrivateCatalogRomania = new PrivateCatalog(
    {
        closurePhaseId: CommunistPhaseId,
        privates: [
            {
                id: P1Id,
                name: 'Banater Montanbahn',
                faceValue: 20,
                revenue: 5,
                closure: survives,
                sale: 'never',
                description:
                    'May be closed at any time for Ł20 from the bank to its owner, or Ł40 to one of their share companies.'
            },
            {
                id: P2Id,
                name: 'Consorţiu Bethel Henry Strousberg',
                faceValue: 30,
                revenue: 10,
                closure: survives,
                sale: 'never',
                description:
                    'In the yellow phase its owner’s companies may build to and across the yellow dotted border. Until the Communist phase, its owner receives Ł20 each time any company completes a connection across that border.'
            },
            {
                id: P3Id,
                name: 'Valea Jiului',
                faceValue: 40,
                revenue: 10,
                closure: survives,
                sale: 'never',
                description:
                    'Its owner’s companies pay two mountain symbols (Ł20) less to build in each mountain hex.'
            },
            {
                id: P4Id,
                name: 'The Danube and Black Sea Railway and Free Port of Küstendjie',
                faceValue: 60,
                revenue: 20,
                closure: survives,
                sale: 'never',
                description:
                    'Comes with a +10 token, laid at any time on a city or town of a Danube harbor (blue anchor), where it stays. That stop is worth Ł10 more to all its owner’s companies.'
            },
            {
                id: P5Id,
                name: 'REMAR – Reparații Material Rulant',
                faceValue: 70,
                revenue: 10,
                closure: survives,
                sale: 'never',
                description:
                    'Comes with a +1 tender, assigned for good to one of its owner’s share companies. Each run, the company may attach it to one of its trains, which may then also visit one more town.'
            },
            {
                id: P6Id,
                name: 'Malaxa Manufacturing Company',
                faceValue: 70,
                revenue: 10,
                closure: survives,
                sale: 'never',
                description:
                    'May be exchanged at any time for a building permit for two consecutive phases, given at once to one of its owner’s share companies; it then leaves play.'
            },
            {
                id: P7Id,
                name: 'Electroputere S.A.',
                faceValue: 100,
                revenue: 5,
                closure: survives,
                sale: 'never',
                description:
                    'When the first 3+3-train is bought or exported, it is exchanged for another 3+3-train, given at once to one of its owner’s share companies, which then gives up trains over its limit.'
            },
            {
                id: P8Id,
                name: 'Orient-Express',
                faceValue: 160,
                revenue: 0,
                closure: survives,
                sale: 'never',
                description:
                    'Comes with the TR’s 20% director’s certificate and its building permits for phases A, B and C; its owner sets the TR’s par at once. The TR pays one mountain symbol (Ł10) less in each mountain hex, and lays one tile a turn in the yellow phase like every company.'
            }
        ]
    },
    PhasesRomania
)
export const PrivatesRomania = PrivateCatalogRomania.privates

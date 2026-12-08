import { assert } from '@tabletop/common'
import {
    awardCertificates,
    beginOpening,
    charterStationCounts,
    createCompanyStations,
    createOrdinaryShareCertificates,
    drawFirstPlayer,
    openDescendingSale,
    privateIncomePayments,
    startCompanyAtPar,
    startingCashByPlayerCount,
    type DescendingSaleRules,
    type InitialPosition,
    type Opening,
    type OpeningSetup
} from '@tabletop/18xx'
import {
    BankOfEnglandId1848,
    CentralAustralianId1848,
    Majors1848,
    NorthAustralianId,
    PrivateCatalog1848,
    Privates1848,
    QueenslandId1848,
    TransAustralianId
} from './companies.js'
import { Map1848 } from './map.js'
import { BoeCharterPoolId1848, IpoPoolId1848, MarketPoolId1848 } from './names.js'
import { requireState1848, type HydratedState1848, type State1848 } from './state.js'
import { Charters1848 } from './stock.js'
import { Market1848, ParColumn1848, boeSpaceId1848 } from './stockMarket.js'
import { TileSet1848 } from './tiles.js'
import { TrainDepot1848 } from './trains.js'

/** The game bank; the Bank of England's £2,000 is kept apart from it (§2.4.1, §5.4.1). */
export const Bank1848 = 10_000
export const BoeCash1848 = 2_000
export const BankOfEnglandKind = 'bank'

export const StartingCash1848: Readonly<Record<number, number>> = { 3: 840, 4: 630, 5: 510, 6: 430 }
export const startingCash1848 = startingCashByPlayerCount(StartingCash1848)

export const StationCosts1848: Readonly<Record<string, readonly number[]>> = Object.fromEntries(
    Majors1848.map((company) => [company.id, company.stationCosts])
)
export const StationCounts1848 = charterStationCounts(StationCosts1848)

/** The CAR's £100 par, which the North Australian's buyer receives with its director's share. */
export const CarParSpaceId1848 = `1:${ParColumn1848}`

/** The shares a private's buyer receives with it (§4.6, §4.7). */
const AwardedShares: Readonly<Record<string, readonly string[]>> = {
    [TransAustralianId]: [`${QueenslandId1848}:share:1`],
    [NorthAustralianId]: [`${CentralAustralianId1848}:president`]
}

/** Each private may be lowered six times, £5 at a time; the M&HB to nothing (§3.1, digest §2). */
const ReductionsToFloor = 6
const Reduction = 5

export const DescendingSaleRules1848: DescendingSaleRules = {
    lots: (state) => PrivateCatalog1848.lots(state),
    floor: (lotId) =>
        Math.max(0, PrivateCatalog1848.faceValue(lotId) - ReductionsToFloor * Reduction),
    reduction: Reduction,
    award(state, award) {
        awardCertificates(state, award, [
            `${award.lotId}:charter`,
            ...(AwardedShares[award.lotId] ?? [])
        ])
        if (award.lotId === NorthAustralianId)
            startCompanyAtPar(
                requireState1848(state),
                Market1848,
                CentralAustralianId1848,
                CarParSpaceId1848
            )
    },
    income: (state) => privateIncomePayments(state, { charters: Charters1848 })
}

export function createOpening1848({
    players,
    config,
    prng,
    startingPositions
}: OpeningSetup): Opening<typeof State1848, HydratedState1848> {
    assert(players.length >= 3 && players.length <= 6, '1848 is for three to six players')
    const capital = startingCash1848({ playerCount: players.length, config })
    const ipo = { owner: { kind: 'bank' } as const, poolId: IpoPoolId1848 }
    const charter = { kind: 'bank' } as const
    const position: InitialPosition = {
        stockMarket: {
            stacks: [{ spaceId: boeSpaceId1848(0), companyIds: [BankOfEnglandId1848] }]
        },
        bank: {},
        companies: [
            ...Majors1848.map((company) => ({
                id: company.id,
                kind: 'major',
                started: false,
                floated: false,
                funded: false,
                operated: false
            })),
            { id: BankOfEnglandId1848, kind: BankOfEnglandKind, started: true },
            ...Privates1848.map((company) => ({ id: company.id, kind: 'private' }))
        ],
        cash: [
            { owner: { kind: 'bank' }, amount: Bank1848 - players.length * capital },
            ...players.map((player) => ({
                owner: { kind: 'player' as const, playerId: player.playerId },
                amount: capital
            })),
            ...Majors1848.map((company) => ({
                owner: { kind: 'company' as const, companyId: company.id },
                amount: 0
            })),
            {
                owner: { kind: 'company' as const, companyId: BankOfEnglandId1848 },
                amount: BoeCash1848
            }
        ],
        certificatePools: [
            { id: IpoPoolId1848, owner: { kind: 'bank' } },
            { id: MarketPoolId1848, owner: { kind: 'bank' } },
            { id: BoeCharterPoolId1848, owner: charter }
        ],
        certificates: [
            ...Majors1848.flatMap((company) =>
                createOrdinaryShareCertificates(
                    company.id,
                    Array.from({ length: 8 }, () => ipo),
                    ipo
                )
            ),
            ...Array.from({ length: 10 }, (_, index) => ({
                id: `${BankOfEnglandId1848}:share:${index + 1}`,
                companyId: BankOfEnglandId1848,
                kind: 'share' as const,
                shares: 1,
                owner: charter,
                poolId: BoeCharterPoolId1848
            })),
            ...Privates1848.map((company) => ({
                id: `${company.id}:charter`,
                companyId: company.id,
                kind: 'private' as const,
                owner: { kind: 'bank' as const }
            }))
        ],
        stations: Majors1848.flatMap((company) =>
            createCompanyStations(company.id, StationCounts1848[company.id])
        ),
        stationReservations: Map1848.stationReservations(),
        tileInventory: TileSet1848.createInventory(),
        trainInventory: TrainDepot1848.createInventory(),
        phaseId: '2'
    }
    const firstPlayerId = drawFirstPlayer(
        players.map((player) => player.playerId),
        prng,
        startingPositions
    )
    return {
        position,
        titleState: { receiverships: [], playerLoans: [] },
        begin(state) {
            state.descendingSale = openDescendingSale(state, DescendingSaleRules1848, firstPlayerId)
            beginOpening(state, 'DescendingSale', firstPlayerId)
        }
    }
}

import { assert, shuffle } from '@tabletop/common'
import {
    awardCertificates,
    beginDescendingSale,
    beginOpening,
    createCompanyStations,
    createOrdinaryShareCertificates,
    finiteCashOwnedBy,
    getCompany,
    requirePar,
    startingCashByPlayerCount,
    treasuryPool,
    type CertificateAllocation,
    type DescendingSaleRules,
    type InitialPosition,
    type Opening,
    type OpeningSetup
} from '@tabletop/18xx'
import {
    AuctionedPrivateIds,
    BrownPrivateIds,
    ExpertMajorIds1839,
    Majors1839,
    OmittedPrivateIds,
    PrivateCatalog1839,
    Privates1839,
    PublicCompanies1839,
    SharesPerCompany1839
} from './companies.js'
import { beginnersSetup } from './definition/gameConfig.js'
import {
    BeijnesId,
    BorsigId,
    GovernmentId1839,
    GovernmentKind,
    HandelsvereenigingId,
    StorkId,
    VoomberghId
} from './ids.js'
import { Homes1839, Map1839 } from './map.js'
import { BankPoolId1839, IpoPoolId1839 } from './names.js'
import { requireState1839, type HydratedState1839, type State1839 } from './state.js'
import { TileSet1839 } from './tiles.js'
import { SmallSupplyId1839, TrainDepot1839, Phases1839 } from './trains.js'

export const StartingCash1839: Readonly<Record<number, number>> = { 2: 700, 3: 500, 4: 420 }
export const startingCash1839 = startingCashByPlayerCount(StartingCash1839)

/** Each act lowers a price by ƒ20, no lower than nothing (§6, auction sheet). */
const Reduction = 20
const ActsPerTurn = 2

const shareId = (companyId: string, number: number) => `${companyId}:share:${number}`
const presidentId = (companyId: string) => `${companyId}:president`

/**
 * The certificates that come with a private: 30% of its company with a brown private, 10% of
 * August Borsig's with J J Beijnes, 20% of Albert Voombergh's with Stork (§4).
 */
export function privateCertificateIds(
    majors: Readonly<Record<string, string>>,
    privateId: string
): string[] {
    if (BrownPrivateIds.includes(privateId)) {
        const companyId = majors[privateId]
        return [presidentId(companyId), shareId(companyId, 1)]
    }
    if (privateId === BeijnesId) return [shareId(majors[BorsigId], 2)]
    if (privateId === StorkId)
        return [shareId(majors[VoomberghId], 2), shareId(majors[VoomberghId], 3)]
    return []
}

export const DescendingSaleRules1839: DescendingSaleRules = {
    lots: (state) =>
        PrivateCatalog1839.lots(state).filter(({ id }) => AuctionedPrivateIds.includes(id)),
    floor: () => 0,
    reduction: Reduction,
    turnActs: ActsPerTurn,
    award(stateObject, award) {
        const state = requireState1839(stateObject)
        // Shares of a major nationalized as its director left the game went with it (§9).
        const shares = privateCertificateIds(state.privateMajors, award.lotId).filter((id) => {
            const certificate = state.certificates.find((entry) => entry.id === id)
            return !!certificate && !getCompany(state, certificate.companyId).closed
        })
        awardCertificates(state, award, [`${award.lotId}:charter`, ...shares])
        if (BrownPrivateIds.includes(award.lotId))
            requirePar(state, state.privateMajors[award.lotId], award.playerId)
    },
    income: () => [],
    // Least cash first, ties in their order in the auction (§6).
    firstRoundOrder(state) {
        const order = state.turnManager.turnOrder
        const cash = (playerId: string) => finiteCashOwnedBy(state, { kind: 'player', playerId })
        return [...order].sort((a, b) => cash(a) - cash(b) || order.indexOf(a) - order.indexOf(b))
    }
}

/** Deals a major to each brown private, a beginners' game keeping the hardest from Voombergh (§4). */
function dealMajors({
    prng,
    config
}: Pick<OpeningSetup, 'prng' | 'config'>): Record<string, string> {
    const majorIds = Majors1839.map(({ id }) => id)
    const dealt = [...majorIds]
    shuffle(dealt, prng.random)
    const majors: Record<string, string> = {}
    for (const privateId of [VoomberghId, ...BrownPrivateIds.filter((id) => id !== VoomberghId)]) {
        const index =
            privateId === VoomberghId && beginnersSetup(config)
                ? dealt.findIndex((id) => !ExpertMajorIds1839.includes(id))
                : 0
        const [companyId] = dealt.splice(index, 1)
        majors[privateId] = companyId
    }
    return majors
}

export function createOpening1839({
    players,
    config,
    prng,
    startingPositions
}: OpeningSetup): Opening<typeof State1839, HydratedState1839> {
    assert(players.length >= 2 && players.length <= 4, '1839 is for two to four players')
    const capital = startingCash1839({ playerCount: players.length, config })
    const omitted = OmittedPrivateIds[players.length]
    const privates = Privates1839.filter(({ id }) => !omitted.includes(id))
    const privateMajors = dealMajors({ prng, config })
    const awarded = new Set(privates.flatMap(({ id }) => privateCertificateIds(privateMajors, id)))
    const bank = { kind: 'bank' } as const
    const allocation = (certificateId: string): CertificateAllocation =>
        awarded.has(certificateId) ? { owner: bank } : { owner: bank, poolId: IpoPoolId1839 }
    const position: InitialPosition = {
        stockMarket: { stacks: [] },
        bank: {},
        companies: [
            ...PublicCompanies1839.map(({ id }) => ({
                id,
                kind: 'major',
                started: false,
                floated: false,
                funded: false,
                operated: false
            })),
            { id: GovernmentId1839, kind: GovernmentKind },
            ...privates.map(({ id }) => ({ id, kind: 'private' }))
        ],
        cash: [
            { owner: bank, amount: 'unlimited' },
            ...players.map(({ playerId }) => ({
                owner: { kind: 'player' as const, playerId },
                amount: capital
            })),
            ...PublicCompanies1839.map(({ id }) => ({
                owner: { kind: 'company' as const, companyId: id },
                amount: 0
            }))
        ],
        certificatePools: [
            { id: IpoPoolId1839, owner: bank },
            { id: BankPoolId1839, owner: bank },
            ...PublicCompanies1839.map(({ id }) => treasuryPool(id))
        ],
        certificates: [
            ...PublicCompanies1839.flatMap(({ id }) =>
                createOrdinaryShareCertificates(
                    id,
                    Array.from({ length: SharesPerCompany1839 - 2 }, (_, index) =>
                        allocation(shareId(id, index + 1))
                    ),
                    allocation(presidentId(id))
                )
            ),
            ...privates.map(({ id }) => ({
                id: `${id}:charter`,
                companyId: id,
                kind: 'private' as const,
                owner: bank
            }))
        ],
        stations: PublicCompanies1839.flatMap(({ id, stations }) =>
            createCompanyStations(id, stations)
        ),
        stationReservations: Map1839.stationReservations(),
        hexReservations: Object.entries(Homes1839).flatMap(([companyId, locationIds]) =>
            locationIds.flatMap((locationId) =>
                Map1839.reservedLocationIds(companyId).includes(locationId)
                    ? []
                    : [{ companyId, locationId }]
            )
        ),
        tileInventory: TileSet1839.createInventory(),
        trainInventory: TrainDepot1839.createInventory(
            players.length < 4 ? SmallSupplyId1839 : undefined
        ),
        phaseId: Phases1839.firstPhaseId
    }
    return {
        position,
        titleState: {
            privateMajors,
            ranTrainIds: [],
            nationalizerIds: [],
            conversions: [],
            settledCompanyIds: []
        },
        begin(state) {
            // The number cards are dealt at random (§4); seats a table has already drawn stand.
            const dealt = players.map(({ playerId }) => playerId)
            shuffle(dealt, state.getPublicPrng().random)
            const order = [...(startingPositions?.playerIds ?? dealt)]
            state.turnManager.turnOrder = order
            beginDescendingSale(state, DescendingSaleRules1839, order[0])
            beginOpening(state, 'DescendingSale', order[0])
        }
    }
}

/** Whether a game has the Handelsvereeniging, which only four players use (§4). */
export function hasHandelsvereeniging(state: { companies: readonly { id: string }[] }): boolean {
    return state.companies.some(({ id }) => id === HandelsvereenigingId)
}

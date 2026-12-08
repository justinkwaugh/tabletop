import { assert } from '@tabletop/common'
import {
    awardCertificates,
    awardPrivate,
    beginSelectionAuction,
    closePrivate,
    createCompanyStations,
    createOrdinaryShareCertificates,
    privateIncomePayments,
    requirePar,
    seatsByCash,
    RailwayMapState,
    type InitialPosition,
    type Opening,
    type OpeningSetup,
    type SelectionAuctionRules,
    type StartingCashSetup
} from '@tabletop/18xx'
import {
    ForeignInvestorsRomania,
    MajorsRomania,
    P1Id,
    P8Id,
    PrivateCatalogRomania,
    PrivatesRomania,
    StationCostsRomania,
    TrId
} from './companies.js'
import { MapRomania } from './map.js'
import { foundFirstAmiraCompany } from './amira.js'
import { AmiraPoolIdRomania, BankPoolIdRomania, ReservePoolIdRomania } from './names.js'
import type { HydratedStateRomania, StateRomania } from './state.js'
import { ChartersRomania, CompanyRulesRomania } from './stock.js'
import { TileSetRomania } from './tiles.js'
import { TrainDepotRomania } from './trains.js'
import { GameConfigRomania } from './definition/gameConfig.js'
import { setupRomania } from './variants.js'

/** Starting capital by player count, the base game's or the variant's (§IV 13, §XI). */
export function startingCashRomania({ playerCount, config }: StartingCashSetup): number {
    const variant = GameConfigRomania.variant(config, playerCount)
    const amount = setupRomania({ variant }).startingCash[playerCount]
    assert(amount !== undefined, `1880 Romania has no game for ${playerCount} players`)
    return amount
}

/**
 * The eight privates are auctioned in number order, each started by the player after the one who
 * started the last; whoever passes is out of that auction; bids rise by Ł5 from the face value.
 * If all pass on P1, a player drawn at random receives it free; on any later private, the
 * privates already owned pay their income and its auction starts again (§V.1).
 */
export const AuctionRulesRomania: SelectionAuctionRules = {
    lots: (state) =>
        PrivateCatalogRomania.lots(state).filter(
            (lot) => !state.companies.some((company) => company.id === lot.id && company.closed)
        ),
    nominationLotIds(state) {
        return state.selectionAuction?.remainingLotIds.slice(0, 1) ?? []
    },
    passingWhileNominating: () => true,
    passesWithdraw: true,
    nominationFollowsOpener: true,
    openingBid: (_state, lotId) => PrivateCatalogRomania.faceValue(lotId),
    increment: 5,
    award(state, award) {
        awardPrivate(state, award)
        if (award.lotId !== P8Id) return
        // P8 brings the TR's 20% director's certificate; its owner sets the par at once, and P8
        // leaves play (§II.3.1; Lonny, BGG 2026-11-29).
        awardCertificates(state, { ...award, price: 0 }, [`${TrId}:president`])
        closePrivate(state, P8Id)
        requirePar(state, TrId, award.playerId)
    },
    closeUnsold() {
        assert(false, 'Every 1880 Romania private is sold')
    },
    allPassDraw: (_state, lotId) => lotId === P1Id,
    allPassIncome: (state) => privateIncomePayments(state, { charters: ChartersRomania }),
    firstStockOrder: seatsByCash
}

const bank = { kind: 'bank' } as const
const unstarted = { started: false, floated: false, funded: false, operated: false }

/**
 * Each company's shares: its director's certificate and three shares on sale, then the five
 * beneath the "100% operating capital" card, reserved until phase B (§IV 2).
 */
function majorCertificates(companyId: string) {
    const onSale = { owner: bank, poolId: BankPoolIdRomania }
    const reserved = { owner: bank, poolId: ReservePoolIdRomania }
    return createOrdinaryShareCertificates(
        companyId,
        [onSale, onSale, onSale, reserved, reserved, reserved, reserved, reserved],
        onSale
    )
}

export function createOpeningRomania({
    players,
    prng,
    config,
    startingPositions
}: OpeningSetup): Opening<typeof StateRomania, HydratedStateRomania> {
    const variant = GameConfigRomania.variant(config, players.length)
    const setup = setupRomania({ variant })
    const capital = startingCashRomania({ playerCount: players.length, config })
    // A variant plays with the companies whose homes its board shows; the rest are closed from
    // the start and hold nothing (§XI).
    const majors = MajorsRomania.filter((company) => setup.majorIds.includes(company.id))
    const investors = ForeignInvestorsRomania.filter((investor) =>
        setup.investorIds.includes(investor.id)
    )
    const removedInvestorIds = ForeignInvestorsRomania.filter(
        (investor) => !setup.investorIds.includes(investor.id)
    ).map((investor) => investor.id)
    const inGame = new Set([...setup.majorIds, ...setup.investorIds, ...setup.privateIds])
    const closed = (id: string) => (inGame.has(id) ? {} : { closed: true })
    const beginAuction = beginSelectionAuction(AuctionRulesRomania, startingPositions)
    const position: InitialPosition = {
        stockMarket: { stacks: [] },
        bank: {},
        companies: [
            ...MajorsRomania.map((company) => ({
                id: company.id,
                kind: 'major',
                ...unstarted,
                ...closed(company.id)
            })),
            ...ForeignInvestorsRomania.map((investor) => ({
                id: investor.id,
                kind: 'minor',
                ...unstarted,
                ...closed(investor.id)
            })),
            ...PrivatesRomania.map((company) => ({
                id: company.id,
                kind: 'private',
                ...closed(company.id)
            }))
        ],
        cash: [
            { owner: bank, amount: 'unlimited' },
            ...players.map((player) => ({
                owner: { kind: 'player' as const, playerId: player.playerId },
                amount: capital
            })),
            ...[...majors, ...investors].map((company) => ({
                owner: { kind: 'company' as const, companyId: company.id },
                amount: 0
            }))
        ],
        certificatePools: [
            { id: BankPoolIdRomania, owner: bank },
            { id: ReservePoolIdRomania, owner: bank },
            ...(variant === 'amira' ? [{ id: AmiraPoolIdRomania, owner: bank }] : [])
        ],
        certificates: [
            ...majors.flatMap((company) => majorCertificates(company.id)),
            ...investors.flatMap((investor) =>
                createOrdinaryShareCertificates(investor.id, [], { owner: bank })
            ),
            ...PrivatesRomania.filter((company) => inGame.has(company.id)).map((company) => ({
                id: `${company.id}:charter`,
                companyId: company.id,
                kind: 'private' as const,
                owner: bank
            }))
        ],
        stations: [
            ...majors.flatMap((company) =>
                createCompanyStations(company.id, StationCostsRomania.length)
            ),
            ...investors.flatMap((investor) => createCompanyStations(investor.id, 1))
        ],
        // The homes the game's board prints; a variant's board may print an investor's home
        // elsewhere, on a red tile of its own (§XI).
        stationReservations: [
            ...new RailwayMapState(
                MapRomania,
                TileSetRomania,
                TileSetRomania.createInventory([], variant)
            )
                .stationReservations()
                .filter(
                    (reservation) =>
                        inGame.has(reservation.companyId) &&
                        !setup.investorHomes?.[reservation.companyId]
                ),
            ...Object.entries(setup.investorHomes ?? {})
                .filter(([companyId]) => inGame.has(companyId))
                .map(([companyId, locationId]) => ({ companyId, locationId, nodeId: 'city' }))
        ],
        tileInventory: TileSetRomania.createInventory([], variant),
        trainInventory: TrainDepotRomania.createInventory(variant),
        phaseId: 'A1'
    }
    return {
        position,
        titleState: {
            ...(variant ? { variant } : {}),
            ...(removedInvestorIds.length ? { removedInvestorIds } : {}),
            parSlots: {},
            permits: {},
            fullyCapitalized: [],
            playerLoans: []
        },
        begin(state) {
            // Amira's first company is drawn as the game begins (§XI.3).
            if (variant === 'amira') foundFirstAmiraCompany(state, CompanyRulesRomania, prng)
            beginAuction(state)
        }
    }
}

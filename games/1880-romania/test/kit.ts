import type { StationPosition, TileRotation } from '@tabletop/18xx'
import { assertExists } from '@tabletop/common'
import { titleTestKit, type Table as TitleTable } from '../../../libs/18xx/test/titleTestKit.js'
import { PrivatesRomania } from '../src/companies.js'
import { InvestorsRomania } from '../src/investors.js'
import { Definition } from '../src/definition/gameDefinition.js'
import { MajorHomesRomania, MapRomania } from '../src/map.js'
import type { HydratedStateRomania, StateRomania } from '../src/state.js'
import { StationRulesRomania } from '../src/stations.js'
import { MarketRomania } from '../src/stockMarket.js'
import { PermitCompaniesRomania } from '../src/stock.js'
import { TileSetRomania } from '../src/tiles.js'
import { TrackRulesRomania } from '../src/track.js'
import { TrainRulesRomania } from '../src/trainRules.js'
import { TrainDepotRomania } from '../src/trains.js'

export type Table = TitleTable<StateRomania, HydratedStateRomania>

export const kit = titleTestKit<StateRomania, HydratedStateRomania>({
    definition: Definition,
    map: MapRomania,
    tileSet: TileSetRomania,
    market: MarketRomania,
    trackRules: TrackRulesRomania,
    stationRules: StationRulesRomania,
    trainRules: TrainRulesRomania,
    depot: TrainDepotRomania,
    privates: PrivatesRomania,
    home: (companyId) => MajorHomesRomania[companyId]
})

/** Edits the table's state in place, as a prepared position. */
export function edit(game: Table, change: (state: StateRomania) => void): void {
    const state = structuredClone(game.state)
    change(state)
    game.state = state
}

export function placeStation(
    state: StateRomania,
    stationId: string,
    position: StationPosition
): void {
    const index = state.stations.findIndex((station) => station.id === stationId)
    const station = state.stations[index]
    assertExists(station, `Unknown station ${stationId}`)
    state.stations[index] = {
        id: station.id,
        companyId: station.companyId,
        status: 'placed',
        position
    }
}

export function placeTile(
    game: Table,
    locationId: string,
    definitionId: string,
    rotation: TileRotation
): void {
    edit(game, (state) => {
        const [piece] = TileSetRomania.availablePieces(state.tileInventory, definitionId)
        state.tileInventory.placements[locationId] = {
            pieceId: piece.id,
            definitionId,
            rotation
        }
    })
}

/** The certificate's current holder: a player id, a company id, or the bank's pool. */
export function holderOf(game: Table, certificateId: string): string | undefined {
    const certificate = game.state.certificates.find((entry) => entry.id === certificateId)
    if (!certificate) return undefined
    const owner = certificate.owner
    return owner.kind === 'player'
        ? owner.playerId
        : owner.kind === 'company'
          ? owner.companyId
          : (certificate.poolId ?? 'bank')
}

export function cashOf(game: Table, owner: string): number {
    const entry = game.state.cash.find((cash) =>
        cash.owner.kind === 'player'
            ? cash.owner.playerId === owner
            : cash.owner.kind === 'company' && cash.owner.companyId === owner
    )
    return typeof entry?.amount === 'number' ? entry.amount : 0
}

/**
 * Sells every private at its face value, each to the player starting its auction; the TR's par
 * goes to the top free slot with its ABC permits.
 */
export function auctionAtFaceValue(game: Table): void {
    while (game.state.machineState === 'SelectionAuction') {
        const state = game.state
        if (state.pendingPar) {
            game.act(
                'ParCompany',
                {
                    companyId: state.pendingPar.companyId,
                    marketSpaceId: '1:3',
                    choices: { slot: '0', permits: 'ABC' }
                },
                state.pendingPar.playerId
            )
            continue
        }
        const auction = state.selectionAuction
        if (!auction) throw new Error('The auction is under way')
        if (auction.bidding) game.act('PassSelectionAuction')
        else {
            const lotId = auction.remainingLotIds[0]
            const price = PrivatesRomania.find((item) => item.id === lotId)?.faceValue ?? 0
            game.act('NominateLot', { lotId, amount: price })
        }
    }
    // P8, the last private, leaves the TR's par to be set as the auction ends.
    const pending = game.state.pendingPar
    if (pending)
        game.act(
            'ParCompany',
            {
                companyId: pending.companyId,
                marketSpaceId: '1:3',
                choices: { slot: '0', permits: 'ABC' }
            },
            pending.playerId
        )
}

/** Each player in turn takes the lowest-numbered investor left. */
export function chooseInvestors(game: Table): void {
    while (game.state.machineState === 'ChoosingInvestors')
        game.act('ChooseInvestor', {
            investorId: InvestorsRomania.unchosenInvestors(game.hydrated)[0]
        })
}

/**
 * The auction sold at face value and the investors chosen: the first share round under way, every
 * player given Ł1000 to start companies with.
 */
export function opened(count = 4, seed = 7): Table {
    const game = kit.table(count, seed)
    auctionAtFaceValue(game)
    chooseInvestors(game)
    edit(game, (state) => {
        for (const cash of state.cash) if (cash.owner.kind === 'player') cash.amount = 1000
    })
    return game
}

/** Starts a major as the player on turn, with the start's choices. */
export function startMajor(
    game: Table,
    companyId: string,
    options: {
        marketSpaceId?: string
        presidentShares?: number
        slot?: number
        permits?: string
    } = {}
): void {
    const { marketSpaceId = '1:3', presidentShares = 2, permits = 'ABC' } = options
    const slot =
        options.slot ?? PermitCompaniesRomania.freeParSlots(game.hydrated, marketSpaceId)[0]
    const price = MarketRomania.space(marketSpaceId).price * presidentShares
    game.act('StartCompany', {
        buyer: { kind: 'player', playerId: game.player },
        companyId,
        marketSpaceId,
        expectedPrice: price,
        presidentShares,
        choices: { slot: String(slot), permits }
    })
}

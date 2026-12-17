import { describe, expect, it } from 'vitest'
import {
    DescendingSaleModel,
    certificatesOwnedBy,
    controllingOwner,
    evaluateShareSale,
    finiteCashOwnedBy,
    type TrainOwner,
    sharesOwned
} from '@tabletop/18xx'
import { assertExists } from '@tabletop/common'
import { Random, botMove, playUntil } from '../test/bot.js'
import { edit, kit, opened, type Table } from '../test/kit.js'
import type { State1839 } from './state.js'
import { isConcede, isConcedeOutOfTurn, type Concede, type ConcedeOutOfTurn } from './bankruptcy.js'
import { hexPositions, isHomePair, nrsForcedHome } from './cities.js'
import { isPayFee, isSettleFee } from './companyFees.js'
import { pendingHome } from './homes.js'
import { StationRules1839 } from './stations.js'
import { PrivateCatalog1839, isLocal } from './companies.js'
import {
    BeijnesId,
    BorsigId,
    GovernmentId1839,
    CreditMobilierId,
    PincoffsId,
    StorkId,
    VoomberghId
} from './ids.js'
import { Map1839 } from './map.js'
import { Names1839 } from './names.js'
import { TileSet1839 } from './tiles.js'
import { DescendingSaleRules1839 } from './opening.js'
import {
    EndingRules1839,
    PriceReason1839,
    PrivateRules1839,
    PurpleReason1839,
    fabriekRevenue
} from './operating.js'
import { Redemption1839 } from './redemption.js'
import {
    StockRules1839,
    closedParSpaceIds1839,
    marketInPhase1839,
    shareSaleTerms1839
} from './stock.js'
import { Market1839 } from './stockMarket.js'
import { DiepenbrockTrain1839, PhaseIds1839, TrainDepot1839, type PhaseId1839 } from './trains.js'

const closings = (game: Table, phaseId: PhaseId1839) => {
    const state = game.hydrated
    state.phaseId = phaseId
    return PrivateCatalog1839.closureEffects(state).flatMap((effect) =>
        effect.kind === 'close' ? [effect.privateCompanyId] : []
    )
}
const player = (playerId: string) => ({ kind: 'player' as const, playerId })
const price = (game: Table, companyId: string) =>
    Market1839.companySpace(game.state.stockMarket, companyId).price

describe('the private auction (§6)', () => {
    it('takes two acts a turn, and a private lowered in the turn is not bought in it', () => {
        const game = kit.table(4, 1)
        const [first, second] = game.state.turnManager.turnOrder
        expect(game.player).toBe(first)
        game.act('LowerLotPrice', { lotId: PincoffsId })
        expect(game.state.descendingSale?.prices[PincoffsId]).toBe(70)
        expect(() => game.act('BuyLotAtPrice', { lotId: PincoffsId })).toThrow()
        game.act('LowerLotPrice', { lotId: PincoffsId })
        expect(game.player).toBe(second)
    })

    it('makes a player buy a private that stood at nothing as their turn began, before another', () => {
        const game = kit.table(4, 1)
        edit(game, (state) => {
            assertExists(state.descendingSale, 'The sale is under way')
            state.descendingSale.prices[PincoffsId] = 10
        })
        game.act('LowerLotPrice', { lotId: PincoffsId })
        game.act('LowerLotPrice', { lotId: CreditMobilierId })
        const model = new DescendingSaleModel(game.hydrated, DescendingSaleRules1839)
        expect(model.price(PincoffsId)).toBe(0)
        expect(model.canBuy(game.player, PincoffsId)).toBe(true)
        expect(model.canBuy(game.player, CreditMobilierId)).toBe(false)
        expect(model.canLower(game.player, CreditMobilierId)).toBe(false)
        const before = finiteCashOwnedBy(game.state, player(game.player))
        const buyer = game.player
        game.act('BuyLotAtPrice', { lotId: PincoffsId })
        expect(finiteCashOwnedBy(game.state, player(buyer))).toBe(before)
        expect(game.player).toBe(buyer)
        game.act('LowerLotPrice', { lotId: CreditMobilierId })
        expect(game.player).not.toBe(buyer)
    })

    it('gives a brown private’s buyer its company’s directorship and a share, parred at once', () => {
        const game = kit.table(4, 1)
        const buyer = game.player
        const companyId = game.state.privateMajors[VoomberghId]
        game.act('BuyLotAtPrice', { lotId: VoomberghId })
        // Conceding is open at any time beside it (§9).
        expect(game.valid()).toEqual(['ParCompany', 'Concede'])
        expect(game.player).toBe(buyer)
        expect(sharesOwned(game.state, companyId, player(buyer))).toBe(3)
    })

    it('names the major dealt to each private that comes with its shares', () => {
        const { state } = kit.table(4, 1)
        const borsig = Names1839.company(state.privateMajors[BorsigId])
        const voombergh = Names1839.company(state.privateMajors[VoomberghId])
        expect(PrivateRules1839.description(state, BorsigId)).toMatch(
            new RegExp(`^\\*\\*Comes with 30% of ${borsig}\\.\\*\\*\\n\\nIts buyer pars`)
        )
        expect(PrivateRules1839.description(state, BeijnesId)).toMatch(
            new RegExp(`^\\*\\*Comes with 10% of ${borsig}\\.\\*\\*\\n\\nCloses in dark green`)
        )
        expect(PrivateRules1839.description(state, StorkId)).toBe(
            `**Comes with 20% of ${voombergh}.**`
        )
        expect(PrivateRules1839.description(state, PincoffsId)).not.toMatch(/Comes with/)
    })
})

describe('privates closing (§14.2.3)', () => {
    it('closes each yellow, blue and brown private in its own phase', () => {
        const game = opened(4, 7)
        expect(closings(game, 'light-yellow')).toEqual([])
        expect(closings(game, 'dark-yellow')).toEqual(['LP'])
        expect(closings(game, 'dark-green')).toEqual(['LP', 'JJB'])
        expect(closings(game, 'light-brown').sort()).toEqual(['AB', 'AV', 'CO', 'JJB', 'LP'])
        expect(closings(game, 'dark-brown')).toEqual(expect.arrayContaining(['DRU', 'CM']))
        const gray = closings(game, 'gray')
        expect(gray).toEqual(expect.arrayContaining(['HLVG', 'SRV', 'KR', 'KF', 'WS']))
        expect(gray).not.toContain('RH')
    })

    it('turns to Pincoffs’s owner for a local once the turn that began dark yellow ends', () => {
        const game = playUntil(4, 1, (table) =>
            table.actions.slice(-12).some(({ type }) => type === 'StartConversions')
        )
        const begun = game.actions.findLast(({ type }) => type === 'StartConversions')
        assertExists(begun, 'Locals are taken')
        const advance = game.actions.findLastIndex(({ type }) => type === 'AdvancePhase')
        const start = game.actions.indexOf(begun)
        const taken = game.actions
            .slice(start + 1)
            .find(({ type }) => type === 'TakeLocal' || type === 'PayConversion')
        expect(taken !== undefined || game.state.machineState === 'TakingLocal').toBe(true)
        expect(advance).toBeLessThan(start)
        expect(
            game.actions.slice(advance, start).some(({ type }) => type === 'FinishOperatingTurn')
        ).toBe(advance >= 0)
    })
})

describe('sold shares (§7.2, §7.4)', { timeout: 60_000 }, () => {
    const decision = (): Table =>
        playUntil(4, 5, (table) => table.valid().includes('RedeemSoldShares'))

    it('keeps the price where the director redeems them into the treasury', () => {
        const game = decision()
        const held = Redemption1839.decision(game.hydrated)
        assertExists(held, 'A sale awaits its director')
        const { companyId, shares } = held.sale
        const company = { kind: 'company' as const, companyId }
        const before = {
            price: price(game, companyId),
            cash: finiteCashOwnedBy(game.state, company),
            treasury: sharesOwned(game.state, companyId, company)
        }
        game.act('RedeemSoldShares', { companyId })
        expect(price(game, companyId)).toBe(before.price)
        expect(finiteCashOwnedBy(game.state, company)).toBe(before.cash - shares * before.price)
        expect(sharesOwned(game.state, companyId, company)).toBe(before.treasury + shares)
    })

    it('moves the price left for each share let go', () => {
        const game = decision()
        const held = Redemption1839.decision(game.hydrated)
        assertExists(held, 'A sale awaits its director')
        const { companyId, shares } = held.sale
        const from = Market1839.companySpace(game.state.stockMarket, companyId)
        game.act('DeclineSoldShares', { companyId })
        expect(price(game, companyId)).toBe(Market1839.move(from.id, 'left', shares).price)
    })

    it('moves the price once, not again, when the treasury could pay only the lower price', () => {
        const sellable = (table: Table) => {
            const playerId = table.player
            if (!playerId || !table.valid(playerId).includes('SellShares')) return undefined
            return table.state.companies.find((company) => {
                const sales = [{ companyId: company.id, shares: 1 }]
                const sale = evaluateShareSale(
                    table.state,
                    { playerId, seller: player(playerId), sales },
                    StockRules1839
                )
                if (!sale.details || !company.floated) return false
                const director = controllingOwner(table.state, company.id)
                return !!director && director.playerId !== playerId
            })
        }
        const game = playUntil(4, 5, (table) => !!sellable(table))
        const company = sellable(game)
        assertExists(company, 'A share is for sale')
        const companyId = company.id
        const from = Market1839.companySpace(game.state.stockMarket, companyId)
        const left = Market1839.move(from.id, 'left', 1)
        edit(game, (state) => {
            state.cash = state.cash.map((cash) =>
                cash.owner.kind === 'company' && cash.owner.companyId === companyId
                    ? { ...cash, amount: left.price }
                    : cash
            )
        })
        const sales = [{ companyId, shares: 1 }]
        const sale = evaluateShareSale(
            game.state,
            { playerId: game.player, seller: player(game.player), sales },
            StockRules1839
        )
        game.act('SellShares', {
            seller: player(game.player),
            sales,
            expectedProceeds: sale.details?.proceeds
        })
        expect(Redemption1839.decision(game.hydrated)).toBeUndefined()
        expect(price(game, companyId)).toBe(left.price)
    })

    it('is offered even to a company whose own purchase is being paid for (§8.4.1)', () => {
        const game = decision()
        const held = Redemption1839.decision(game.hydrated)
        assertExists(held, 'A sale awaits its director')
        const state = game.hydrated
        state.companyFee = {
            kind: 'first-train',
            companyId: held.sale.companyId,
            amount: 80,
            continuation: 'BuyingFirstTrain',
            resumePlayerIds: []
        }
        expect(Redemption1839.decision(state)).toEqual(held)
    })

    it('sells at the next price to the left until the company completes an operating turn', () => {
        const game = playUntil(4, 5, (table) =>
            table.state.companies.some(({ operated }) => operated)
        )
        const company = game.state.companies.find(({ operated }) => operated)
        assertExists(company, 'A company has operated')
        const state = game.hydrated
        const space = Market1839.companySpace(state.stockMarket, company.id)
        const seller = player(game.player)
        const terms = (settled: string[]) => {
            state.settledCompanyIds = settled
            const result = shareSaleTerms1839(state, company.id, 1, seller)
            return typeof result === 'string' ? result : result.price
        }
        expect(terms([])).toBe(Market1839.move(space.id, 'left', 1).price)
        expect(terms([company.id])).toBe(space.price)
    })

    it('sells at the price once the company’s own turn ends, before the round does', () => {
        const game = playUntil(
            4,
            5,
            (table) =>
                !table.state.settledCompanyIds.length &&
                !!table.state.operatingSet?.completedCompanyIds.length
        )
        const state = game.hydrated
        const companyId = state.operatingSet?.completedCompanyIds[0]
        assertExists(companyId, 'A company has completed its turn')
        const result = shareSaleTerms1839(state, companyId, 1, player(game.player))
        expect(typeof result === 'string' ? result : result.price).toBe(
            Market1839.companySpace(state.stockMarket, companyId).price
        )
    })
})

describe('NCS’s printed home in Amsterdam (§12, the designer)', () => {
    it('holds the city printed for it, leaving the other to everyone else', () => {
        const state = opened(4, 7).hydrated
        const amsterdam = Map1839.location('G10').preprintedTile
        // The printed NCS city is the one whose track runs to the south-east edge.
        const printed = amsterdam.nodes.find((node) =>
            amsterdam.paths.some(
                (path) =>
                    path.endpoints.some((end) => end.kind === 'node' && end.nodeId === node.id) &&
                    path.endpoints.some((end) => end.kind === 'edge' && end.edge === 5)
            )
        )
        expect(state.stationReservations).toEqual([
            { companyId: 'NCS', locationId: 'G10', nodeId: printed?.id }
        ])
        expect(state.hexReservations).not.toContainEqual({ companyId: 'NCS', locationId: 'G10' })
        expect(hexPositions(state, 'G10', 'NCS').map(({ nodeId }) => nodeId)).toContain(printed?.id)
        expect(hexPositions(state, 'G10', 'HIJSM').map(({ nodeId }) => nodeId)).not.toContain(
            printed?.id
        )
        expect(hexPositions(state, 'G10', 'HIJSM')).toHaveLength(1)
    })

    it('offers NCS only that city for its first home', () => {
        const game = opened(4, 7)
        edit(game, (state) => {
            state.companies = state.companies.map((company) =>
                company.id === 'NCS' ? { ...company, started: true, floated: true } : company
            )
            state.operatingSet = {
                number: 1,
                roundNumber: 1,
                roundCount: 1,
                companyOrder: ['NCS'],
                completedCompanyIds: [],
                privateIncomePaid: true,
                completed: false
            }
        })
        expect(pendingHome(game.hydrated)?.positions).toEqual([
            { locationId: 'G10', nodeId: 'city-1', slot: 0 }
        ])
    })

    /** A table as games begun before logic 0.3.0 stored it: NCS's Amsterdam home by hex only. */
    function begunBefore(change: (state: State1839) => void = () => {}): Table {
        const game = opened(4, 7)
        edit(game, (state) => {
            state.stationReservations = []
            state.hexReservations = [
                { companyId: 'NCS', locationId: 'G10' },
                ...(state.hexReservations ?? []),
                { companyId: 'L6', locationId: 'G10' }
            ]
            change(state)
        })
        return game
    }

    it('reads a game begun before as NCS holding the printed city', () => {
        const state = begunBefore().hydrated
        expect(state.stationReservations).toEqual([
            { companyId: 'NCS', locationId: 'G10', nodeId: 'city-1' }
        ])
        expect(state.hexReservations).not.toContainEqual({ companyId: 'NCS', locationId: 'G10' })
        expect(state.hexReservations).toContainEqual({ companyId: 'L6', locationId: 'G10' })
        expect(hexPositions(state, 'G10', 'L6').map(({ nodeId }) => nodeId)).toEqual(['city-0'])
    })

    it('offers a local whose home is Amsterdam only the government station beside it', () => {
        const game = begunBefore((stored) => {
            stored.hexReservations = [
                { companyId: 'L6', locationId: 'G10' },
                ...(stored.hexReservations ?? []).filter(({ companyId }) => companyId !== 'L6')
            ]
            stored.stations.push({
                id: 'amsterdam-government',
                companyId: GovernmentId1839,
                status: 'placed',
                position: { locationId: 'G10', nodeId: 'city-0', slot: 0 }
            })
            stored.companies = stored.companies.map((company) =>
                company.id === 'L6' ? { ...company, started: true, floated: true } : company
            )
            stored.operatingSet = {
                number: 1,
                roundNumber: 1,
                roundCount: 1,
                companyOrder: ['L6'],
                completedCompanyIds: [],
                privateIncomePaid: true,
                completed: false
            }
        })
        expect(pendingHome(game.hydrated)?.positions).toEqual([
            { locationId: 'G10', nodeId: 'city-0', slot: 0 }
        ])
    })

    it('stores the printed city with the next Action', () => {
        const game = begunBefore()
        const move = botMove(game, new Random(1))
        game.act(move.type, move.fields, move.playerId)
        expect(game.state.stationReservations).toEqual([
            { companyId: 'NCS', locationId: 'G10', nodeId: 'city-1' }
        ])
        expect(game.state.hexReservations).not.toContainEqual({
            companyId: 'NCS',
            locationId: 'G10'
        })
    })

    it('leaves a game begun before alone once another company holds the printed city', () => {
        const state = begunBefore((stored) => {
            const station = stored.stations.find(
                ({ companyId, status }) => companyId === 'HIJSM' && status === 'available'
            )
            assertExists(station, 'HIJSM has a station')
            Object.assign(station, {
                status: 'placed',
                position: { locationId: 'G10', nodeId: 'city-1', slot: 0 }
            })
        }).hydrated
        expect(state.stationReservations).toEqual([])
        expect(state.hexReservations).toContainEqual({ companyId: 'NCS', locationId: 'G10' })
    })

    it('leaves a game begun before alone once Amsterdam is upgraded', () => {
        const state = begunBefore((stored) => {
            const [piece] = TileSet1839.availablePieces(stored.tileInventory, '1839:A62')
            stored.tileInventory.placements.G10 = {
                pieceId: piece.id,
                definitionId: '1839:A62',
                rotation: 0
            }
        }).hydrated
        expect(state.stationReservations).toEqual([])
        expect(state.hexReservations).toContainEqual({ companyId: 'NCS', locationId: 'G10' })
    })
})

describe('a local’s homes (§7.5, §8.3.2.1)', () => {
    it('takes two hexes, one of them a big city or OO at most, and leaves the NRS Arnhem or Venlo', () => {
        const state = opened(4, 7).hydrated
        expect(isHomePair(state, ['I8', 'G14'])).toBe(true)
        expect(isHomePair(state, ['I8', 'I8'])).toBe(false)
        expect(isHomePair(state, ['J7', 'G18'])).toBe(false)
        expect(isHomePair(state, ['I16', 'I8'])).toBe(true)
        expect(isHomePair(state, ['I16', 'K16'])).toBe(false)
    })

    it('keeps Arnhem open to the local whose home is reserved there, closed to others', () => {
        const state = opened(4, 7).hydrated
        // Arnhem's one space is the local's, Venlo left for the NRS.
        state.hexReservations = [
            ...(state.hexReservations ?? []),
            { companyId: 'NRS', locationId: 'I12' },
            { companyId: 'L7', locationId: 'I16' }
        ]
        const closed = (companyId: string) =>
            StationRules1839.cityClosed?.(state, 'I16', 'city', companyId) ?? false
        expect(closed('L7')).toBe(false)
        expect(closed('L4')).toBe(true)
        expect(closed('NRS')).toBe(true)
    })

    it('names the NRS’s second home once a local leaves it only one of Arnhem and Venlo', () => {
        const Venlo = 'K16'
        const forced = { companyId: 'NRS', locationId: 'I16' }
        const game = opened(4, 7)
        expect(nrsForcedHome(game.hydrated)).toBeUndefined()
        // A local's home reserved there, or its station placed there, fills Venlo's one space.
        const reserved = game.hydrated
        reserved.hexReservations = [
            ...(reserved.hexReservations ?? []),
            { companyId: 'L7', locationId: Venlo }
        ]
        expect(nrsForcedHome(reserved)).toEqual(forced)
        edit(game, (state) => {
            const station = state.stations.find(
                ({ companyId, status }) => companyId === 'L3' && status === 'available'
            )
            assertExists(station, 'L3 has a station to place')
            Object.assign(station, {
                status: 'placed',
                position: { locationId: Venlo, nodeId: 'city', slot: 0 }
            })
        })
        expect(game.state.hexReservations).not.toContainEqual({
            companyId: 'L7',
            locationId: Venlo
        })
        expect(nrsForcedHome(game.hydrated)).toEqual(forced)
        // Nothing is held for an NRS that has placed its homes or closed.
        const placed = game.hydrated
        placed.hexReservations = (placed.hexReservations ?? []).filter(
            ({ companyId }) => companyId !== 'NRS'
        )
        expect(nrsForcedHome(placed)).toBeUndefined()
        const closed = game.hydrated
        closed.companies = closed.companies.map((company) =>
            company.id === 'NRS' ? { ...company, closed: true } : company
        )
        expect(nrsForcedHome(closed)).toBeUndefined()
    })

    it('records the homes and revenues behind the fee a local pays as it floats', () => {
        const paidFee = (table: Table) => {
            const last = table.actions.at(-1)
            return (isPayFee(last) || isSettleFee(last)) && isLocal(last.companyId)
                ? last
                : undefined
        }
        const game = playUntil(4, 1, (table) => !!paidFee(table))
        const fee = paidFee(game)
        assertExists(fee?.metadata, 'A local paid its home fee')
        const { kind, homes, payments, owed = 0 } = fee.metadata
        expect(kind).toBe('homes')
        assertExists(homes, 'The fee names the homes that set it')
        expect(homes).toHaveLength(2)
        const paid = payments.reduce((sum, { amount }) => sum + amount, 0)
        expect(2 * homes.reduce((sum, { revenue }) => sum + revenue, 0)).toBe(paid + owed)
    })
})

describe('the Koninklijke Fabriek (§14.2.3.2.4)', () => {
    it('pays no more than ƒ40 while its owner directs no company', () => {
        const game = opened(4, 7)
        const state = game.hydrated
        const company = state.companies.find(({ id }) => id === 'KF')
        assertExists(company, 'The Koninklijke Fabriek is in a four-player game')
        company.privateRevenue = 120
        const owner = certificatesOwnedByCompany(game, 'KF')
        const directs = state.certificates.some(
            (certificate) =>
                certificate.kind === 'share' &&
                certificate.president &&
                certificate.owner.kind === 'player' &&
                certificate.owner.playerId === owner
        )
        expect(fabriekRevenue(state)).toBe(directs ? 120 : 40)
    })
})

function certificatesOwnedByCompany(game: Table, privateId: string): string {
    const holder = game.state.players.find(({ playerId }) =>
        certificatesOwnedBy(game.state, player(playerId)).some(
            ({ companyId }) => companyId === privateId
        )
    )
    assertExists(holder, 'A player owns the private')
    return holder.playerId
}

describe('the end of the game (§10.1)', () => {
    const at300 = Market1839.spaces.find(({ price: value }) => value === 300)

    it('ends at once when a price reaches ƒ300 in a stock round, after the round in an operating one', () => {
        const game = opened(4, 7)
        assertExists(at300, 'The major market ends at ƒ300')
        const state = game.hydrated
        state.stockMarket.stacks = [{ spaceId: at300.id, companyIds: ['AMS'] }]
        expect(EndingRules1839.trigger(state)).toEqual({ reason: PriceReason1839 })
        const operating = playUntil(4, 3, (table) => table.state.machineState === 'LayingTrack')
        const round = operating.hydrated
        round.stockMarket.stacks = [{ spaceId: at300.id, companyIds: ['AMS'] }]
        expect(EndingRules1839.trigger(round)).toEqual({
            reason: PriceReason1839,
            finalOperatingSet: round.operatingSet?.number,
            finalOperatingRound: round.operatingSet?.roundNumber
        })
    })

    it('ends after the first full set of operating rounds once purple begins', () => {
        const state = opened(4, 7).hydrated
        state.purpleSet = 4
        expect(EndingRules1839.trigger(state)).toEqual({
            reason: PurpleReason1839,
            finalOperatingSet: 5
        })
    })

    it('ends at once when one player remains, the others having conceded at nothing', () => {
        const game = opened(3, 7)
        const first = game.player
        game.act('Concede', {}, first)
        expect(game.state.machineState).not.toBe('GameOver')
        const second = game.player
        game.act('Concede', {}, second)
        expect(game.state.machineState).toBe('GameOver')
        expect(game.state.winningPlayerIds).toHaveLength(1)
        expect([first, second]).toEqual(expect.arrayContaining(game.state.bankruptPlayerIds ?? []))
        // Conceding is recorded apart from bankruptcy, so their cards can say so.
        expect(game.state.concededPlayerIds).toEqual(game.state.bankruptPlayerIds)
    })

    it('lets a player concede on another’s stock turn, the turn going on', () => {
        const game = opened(4, 7)
        const acting = game.player
        const leaving = game.state.turnManager.turnOrder.find((id) => id !== acting)
        assertExists(leaving, 'Another player is in the game')
        expect(game.valid(leaving)).toContain('ConcedeOutOfTurn')
        game.act('ConcedeOutOfTurn', { outOfTurn: true, sequenced: true }, leaving)
        expect(game.state.activePlayerIds).toEqual([acting])
        expect(game.state.concededPlayerIds).toEqual([leaving])
        expect(game.state.turnManager.turnOrder).not.toContain(leaving)
        expect(game.valid(leaving)).not.toContain('ConcedeOutOfTurn')
    })

    it('leaves a director raising money for the train on sale to buy the next one', () => {
        const game = playUntil(
            3,
            5,
            (table) => table.state.machineState === 'FundingTrain' && !!table.state.trainFunding,
            { seeds: 20 }
        )
        const funded = game.state.trainFunding?.purchase
        assertExists(funded, 'A director raises money for a train')
        const leaving = game.state.players
            .map(({ playerId }) => playerId)
            .find((id) => !game.state.activePlayerIds.includes(id))
        assertExists(leaving, 'Another player is in the game')
        game.act('ConcedeOutOfTurn', { outOfTurn: true, sequenced: true }, leaving)
        // The concession discards the train on sale, the one being paid for (§9).
        const purchase = game.state.trainFunding?.purchase
        assertExists(purchase, 'The director still raises money for a train')
        expect(purchase.trainId).not.toBe(funded.trainId)
        expect(TrainDepot1839.nextTrain(game.state.trainInventory, purchase.definitionId)?.id).toBe(
            purchase.trainId
        )
        const random = new Random(1)
        while (game.state.trainFunding) {
            const next = botMove(game, random)
            game.act(next.type, next.fields, next.playerId)
        }
        expect(
            game.state.trainInventory.trains.find(({ id }) => id === purchase.trainId)
        ).toMatchObject({
            status: 'owned',
            owner: { kind: 'company', companyId: purchase.companyId }
        })
    })

    it('makes the next player buy when the one who conceded was the last who could', () => {
        const game = kit.table(3, 1)
        const [first, second, third] = game.state.turnManager.turnOrder
        edit(game, (state) => {
            const account = state.cash.find(
                ({ owner }) => owner.kind === 'player' && owner.playerId === third
            )
            assertExists(account, 'The third player has cash')
            account.amount = 0
        })
        game.act('Concede', {}, first)
        expect(game.player).toBe(second)
        expect(game.state.saleTurn?.othersCouldBuy).toBe(false)
        expect(game.valid(second)).not.toContain('LowerLotPrice')
    })

    it('lets a player concede during the private auction, on their turn or another’s', () => {
        const game = kit.table(4, 1)
        const [first, second] = game.state.turnManager.turnOrder
        expect(game.player).toBe(first)
        game.act('ConcedeOutOfTurn', { outOfTurn: true, sequenced: true }, second)
        expect(game.player).toBe(first)
        game.act('Concede', {}, first)
        expect(game.state.machineState).toBe('DescendingSale')
        expect(game.player).not.toBe(first)
        expect(game.player).not.toBe(second)
    })
})

describe('Diepenbrock en Reigers te Ulft (§14.2.3.2.2)', () => {
    const directed = (table: Table) =>
        table.state.companies.flatMap(({ id, floated, closed }) => {
            const director = floated && !closed && controllingOwner(table.hydrated, id)
            return director ? [{ companyId: id, playerId: director.playerId }] : []
        })
    /** A game where two players direct companies, the train still to be made. */
    let found: { state: State1839 } | undefined
    const directing = () => {
        found ??= {
            state: playUntil(
                3,
                1,
                (table) => new Set(directed(table).map(({ playerId }) => playerId)).size > 1,
                { seeds: 20 }
            ).state
        }
        const game = kit.table(3, 1)
        game.state = structuredClone(found.state)
        return game
    }
    const holding = (game: Table, owner: string, owned: TrainOwner) =>
        edit(game, (state) => {
            state.diepenbrockOwnerId = owner
            state.trainInventory.trains.push({
                ...DiepenbrockTrain1839,
                status: 'owned',
                owner: owned
            })
        })

    it('lets its owner give the train on another’s turn, play going on once the director answers', () => {
        const game = directing()
        const active = game.state.activePlayerIds
        const machineState = game.state.machineState
        const given = directed(game).find(({ playerId }) => playerId !== active[0])
        assertExists(given, 'Another player directs a company')
        const owner =
            game.state.turnManager.turnOrder.find(
                (id) => !active.includes(id) && id !== given.playerId
            ) ?? given.playerId
        expect(active).not.toContain(owner)
        holding(game, owner, { kind: 'player', playerId: owner })
        expect(game.valid(owner)).toContain('GiveTrainOutOfTurn')
        expect(game.valid(owner)).not.toContain('GiveTrain')
        game.act(
            'GiveTrainOutOfTurn',
            { outOfTurn: true, sequenced: true, companyId: given.companyId },
            owner
        )
        if (given.playerId !== owner) {
            expect(game.state.machineState).toBe('AnsweringTrain')
            expect(game.state.activePlayerIds).toEqual([given.playerId])
            game.act('AnswerTrain', { accept: true }, given.playerId)
        }
        expect(game.state.machineState).toBe(machineState)
        expect(game.state.activePlayerIds).toEqual(active)
        expect(
            game.state.trainInventory.trains.find(({ id }) => id === DiepenbrockTrain1839.id)
        ).toMatchObject({ owner: { kind: 'company', companyId: given.companyId } })
    })

    it('is not given while a director raises money for a train', () => {
        const game = playUntil(
            3,
            5,
            (table) => table.state.machineState === 'FundingTrain' && !!table.state.trainFunding,
            { seeds: 20 }
        )
        const owner = game.state.turnManager.turnOrder.find(
            (id) => !game.state.activePlayerIds.includes(id)
        )
        assertExists(owner, 'Another player is in the game')
        holding(game, owner, { kind: 'player', playerId: owner })
        expect(game.valid(owner)).not.toContain('GiveTrainOutOfTurn')
    })

    it('takes Diepenbrock’s train out of the game with its owner, from another’s company too', () => {
        const game = directing()
        const [given, ...rest] = directed(game)
        const owner = rest.find(({ playerId }) => playerId !== given.playerId)?.playerId
        assertExists(owner, 'Another player directs a company')
        // The owner gave the train Diepenbrock became to another player's company (§14.2.3.2.2).
        holding(game, owner, { kind: 'company', companyId: given.companyId })
        const { processedActions } = game.state.activePlayerIds.includes(owner)
            ? game.act('Concede', {}, owner)
            : game.act('ConcedeOutOfTurn', { outOfTurn: true, sequenced: true }, owner)
        const concession = processedActions.find(
            (action): action is Concede | ConcedeOutOfTurn =>
                isConcede(action) || isConcedeOutOfTurn(action)
        )
        expect(
            game.state.trainInventory.trains.some(({ id }) => id === DiepenbrockTrain1839.id)
        ).toBe(false)
        expect(game.state.diepenbrockOwnerId).toBeUndefined()
        expect(concession?.metadata?.changes.diepenbrockTrain).toEqual({
            definitionId: DiepenbrockTrain1839.definitionId,
            companyId: given.companyId
        })
    })
})

describe('the phases (Table 4.1)', () => {
    it('runs through twelve', () => {
        expect(PhaseIds1839).toHaveLength(12)
        const locals = opened(4, 7).state.companies.filter(({ id }) => isLocal(id))
        expect(locals).toHaveLength(8)
    })

    it('starts four players with ƒ420, three with ƒ500 and two with ƒ700', () => {
        for (const [count, cash] of [
            [2, 700],
            [3, 500],
            [4, 420]
        ]) {
            const game = kit.table(count, 1)
            expect(finiteCashOwnedBy(game.state, player(game.player))).toBe(cash)
        }
    })
})

describe('par prices closing with the phase (§13.1)', () => {
    const colorsIn = (phaseId: PhaseId1839) =>
        Object.fromEntries(
            ['major:67', 'major:74', 'major:82', 'local:20', 'local:31', 'local:46'].map((id) => [
                id,
                marketInPhase1839({ phaseId }).space(id).color
            ])
        )

    it('closes ƒ82 in blue, ƒ74 in light brown, and every par in purple', () => {
        expect(closedParSpaceIds1839({ phaseId: 'dark-green' })).toEqual([])
        expect(closedParSpaceIds1839({ phaseId: 'blue' })).toEqual(['major:82'])
        expect(closedParSpaceIds1839({ phaseId: 'gray' })).toEqual(['major:74', 'major:82'])
        expect(closedParSpaceIds1839({ phaseId: 'purple' })).toEqual([
            'major:67',
            'major:74',
            'major:82',
            'local:20',
            'local:31',
            'local:46'
        ])
    })

    it('draws the market of the phase with its closed pars plain', () => {
        expect(colorsIn('light-yellow')).toEqual({
            'major:67': 'par-brown',
            'major:74': 'par-blue',
            'major:82': 'par-yellow',
            'local:20': 'par-local',
            'local:31': 'par-local',
            'local:46': 'par-local'
        })
        expect(colorsIn('light-brown')).toMatchObject({
            'major:67': 'par-brown',
            'major:74': 'white',
            'major:82': 'white',
            'local:20': 'par-local'
        })
        expect(Object.values(colorsIn('purple'))).toEqual(Array(6).fill('white'))
        expect(marketInPhase1839({ phaseId: 'light-yellow' })).toBe(Market1839)
        expect(marketInPhase1839({ phaseId: 'purple' }).space('major:300').color).toBe('end')
    })
})

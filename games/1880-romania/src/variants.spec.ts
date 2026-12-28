import { describe, expect, it } from 'vitest'
import { assertExists, isListConfigOption, tableOptions } from '@tabletop/common'
import {
    RailwayMapState,
    TrackConstruction,
    getCompany,
    inReceivership,
    isBuyTrain,
    isDistributeEarnings,
    presidentCertificate,
    trainsOwnedBy,
    type OpenShare
} from '@tabletop/18xx'
import { botMove, Random } from '../test/bot.js'
import { auctionAtFaceValue, cashOf, edit, kit, type Table } from '../test/kit.js'
import { isAmiraCompany } from './amira.js'
import { F1Id, TrId } from './companies.js'
import { ConfiguratorRomania, GameConfigRomania } from './definition/gameConfig.js'
import { AmiraPoolIdRomania } from './names.js'
import { harborStops } from './privatePowers.js'
import { CompanyRulesRomania, StockRulesRomania } from './stock.js'
import { TrackRulesRomania } from './track.js'
import { TrainDepotRomania } from './trains.js'
import { VariantIdsRomania, VariantSetupsRomania } from './variants.js'
import { MapRomania } from './map.js'
import { TileSetRomania } from './tiles.js'

/** Plays seeded bot moves until the condition holds. */
function until(game: Table, done: (game: Table) => boolean, seed = 3): void {
    const random = new Random(seed)
    for (let count = 0; count < 3000 && !done(game); count++) {
        const next = botMove(game, random)
        game.act(next.type, next.fields, next.playerId)
    }
    if (!done(game)) throw new Error('The position never came')
}

const inGame = (game: Table) =>
    game.state.companies
        .filter((company) => company.kind !== 'private' && !company.closed)
        .map((company) => company.id)
        .sort()

describe('the boards on offer', () => {
    it.each([
        [[2], ['romania', 'transylvania', 'kingdom', 'amira']],
        [[3], ['romania', 'kingdom']],
        [
            [2, 3],
            ['romania', 'kingdom']
        ],
        [[4], ['romania']]
    ])('at %j players are those that count plays', (counts, boards) => {
        const { offered } = tableOptions(new ConfiguratorRomania().options, {}, counts)
        const values = offered
            .filter(isListConfigOption)
            .flatMap((option) => option.options.map(({ value }) => value))
        expect(values).toEqual(boards)
        for (const board of values.slice(1))
            for (const count of counts)
                expect(GameConfigRomania.variant({ board }, count)).toBe(board)
    })
})

describe('the variants’ setup (§XI)', () => {
    it('plays Transylvania with its four companies, three investors and fewer trains', () => {
        const game = kit.table(2, 1, { board: 'transylvania' })
        expect(game.state.variant).toBe('transylvania')
        expect(cashOf(game, 'p1')).toBe(350)
        expect(
            StockRulesRomania.certificateLimit(game.hydrated, { kind: 'player', playerId: 'p1' })
        ).toBe(11)
        expect(inGame(game)).toEqual(['BR', 'CR', 'F1', 'F4', 'F5', 'SZ', 'TR'])
        expect(game.state.removedInvestorIds).toEqual(['F2', 'F3', 'F6'])
        expect(game.state.selectionAuction?.remainingLotIds).toEqual(['P1', 'P3', 'P5', 'P8'])
        expect(TrainDepotRomania.remaining(game.state.trainInventory, '2')).toBe(6)
        expect(TrainDepotRomania.remaining(game.state.trainInventory, '6E')).toBe(1)
    })

    it('plays the Regatul României with its eight companies, F1 at Vienna and Budapest', () => {
        const game = kit.table(3, 1, { board: 'kingdom' })
        expect(cashOf(game, 'p1')).toBe(500)
        expect(
            StockRulesRomania.certificateLimit(game.hydrated, { kind: 'player', playerId: 'p1' })
        ).toBe(18)
        expect(inGame(game)).toEqual(
            ['Bess', 'CFR', 'DR', 'F1', 'F2', 'F3', 'F6', 'GWR', 'LCR', 'LWR', 'MR', 'VRL'].sort()
        )
        expect(game.state.selectionAuction?.remainingLotIds).toEqual(['P1', 'P4', 'P5', 'P6', 'P7'])
        expect(
            game.state.stationReservations.find((reservation) => reservation.companyId === F1Id)
        ).toMatchObject({ locationId: 'G9', nodeId: 'city' })
        expect(TrainDepotRomania.remaining(game.state.trainInventory, '3+3')).toBe(4)
    })

    it('places F1’s home on the Regatul României’s Vienna as it is chosen', () => {
        const game = kit.table(2, 1, { board: 'kingdom' })
        auctionAtFaceValue(game)
        while (game.state.machineState === 'ChoosingInvestors')
            game.act('ChooseInvestor', {
                investorId: game.state.companies.find(
                    (company) => company.id === F1Id && !company.started
                )
                    ? F1Id
                    : 'F2'
            })
        const home = game.state.stations.find((station) => station.companyId === F1Id)
        expect(home?.status === 'placed' && home.position.locationId).toBe('G9')
    })

    it('leaves the variants’ companies closed and unstartable', () => {
        const game = kit.table(2, 1, { board: 'transylvania' })
        expect(getCompany(game.hydrated, 'GWR').closed).toBe(true)
        expect(CompanyRulesRomania.startMarketSpaces(game.hydrated, 'GWR')).toEqual([])
    })

    it('plays a two-player game on the Regatul României, and a variant for too many on the whole map', () => {
        expect(GameConfigRomania.variant({}, 2)).toBe('kingdom')
        expect(GameConfigRomania.variant({ board: 'romania' }, 2)).toBe('kingdom')
        expect(GameConfigRomania.variant({ board: 'transylvania' }, 3)).toBeUndefined()
        expect(GameConfigRomania.variant({ board: 'kingdom' }, 3)).toBe('kingdom')
        expect(GameConfigRomania.variant({ board: 'amira' }, 4)).toBeUndefined()
        expect(GameConfigRomania.variant({ board: 'amira' }, 2)).toBe('amira')
    })

    it('gives each variant its printed terms', () => {
        expect(VariantSetupsRomania.amira.trains?.['3+3']).toBe(3)
        expect(VariantSetupsRomania.kingdom.startingCash[2]).toBe(700)
    })

    it('offers P4’s token only on the board’s Danube harbors', () => {
        const game = kit.table(2, 1, { board: 'kingdom' })
        const harbors = harborStops(game.hydrated).map((stop) => stop.locationId)
        expect(harbors).toContain('G23')
        expect(harbors).not.toContain('H4')
    })

    it('prints no political border on the variants’ boards', () => {
        for (const variant of VariantIdsRomania) {
            const board = new RailwayMapState(
                MapRomania,
                TileSetRomania,
                TileSetRomania.createInventory([], variant)
            )
            const political = MapRomania.definition.locations.filter(
                (location) =>
                    board.inPlay(location.id) &&
                    board
                        .location(location.id)
                        .borders?.some((border) => border.kind === 'political')
            )
            expect(political).toEqual([])
        }
    })
})

describe('Amira (§XI.3)', () => {
    it('founds her first company as the game begins, at Ł70 in its third space, never the TR', () => {
        for (const seed of [1, 2, 3, 4, 5, 6]) {
            const game = kit.table(2, seed, { board: 'amira' })
            const [companyId] = game.state.amira?.companyIds ?? []
            assertExists(companyId, 'Amira has a company')
            expect(companyId).not.toBe(TrId)
            const company = getCompany(game.hydrated, companyId)
            expect(company).toMatchObject({ started: true, floated: true, parPrice: 70 })
            expect(game.state.parSlots[companyId]).toBe(2)
            const president = presidentCertificate(game.hydrated, companyId)
            expect(president).toMatchObject({ shares: 3, poolId: AmiraPoolIdRomania })
            expect(inReceivership(game.hydrated, companyId)).toBe(true)
            expect(cashOf(game, companyId)).toBe(0)
        }
    })

    it('keeps her director’s certificate, whoever holds more shares', () => {
        const game = kit.table(2, 1, { board: 'amira' })
        const companyId = game.state.amira?.companyIds[0] ?? ''
        expect(StockRulesRomania.presidencyCandidates(game.hydrated, companyId)).toEqual([])
        const buyer = { kind: 'player' as const, playerId: 'p1' }
        const share = game.state.certificates.find(
            (certificate): certificate is OpenShare =>
                certificate.companyId === companyId &&
                certificate.kind === 'share' &&
                !certificate.president &&
                certificate.poolId === 'bank'
        )
        assertExists(share, 'Her company has shares on sale')
        expect(StockRulesRomania.purchaseTerms(game.hydrated, share, buyer)).toMatchObject({
            price: 70,
            recipient: { kind: 'bank' }
        })
    })

    it(
        'has the players decide for her companies by the priority deal, the run pressed by whoever is acting',
        { timeout: 120_000 },
        () => {
            const seen: { step: string; companyId: string; playerId: string; expected: string }[] =
                []
            for (const seed of [1, 2, 3]) {
                const game = kit.table(2, seed, { board: 'amira' })
                const random = new Random(seed)
                // The player acting for her company this turn: its track builder until another acts.
                let turn: { companyId: string; acting: string } | undefined
                for (
                    let count = 0;
                    count < 3000 && game.state.machineState !== 'GameOver';
                    count++
                ) {
                    const next = botMove(game, random)
                    const before = game.state
                    const companyId = (next.fields as { companyId?: string }).companyId ?? ''
                    const order = before.amira?.companyIds.indexOf(companyId) ?? -1
                    if (order >= 0) {
                        const [priority, other] = before.turnManager.turnOrder
                        const track = order === 1 ? other : priority
                        const station = order === 1 ? priority : other
                        if (turn?.companyId !== companyId) turn = { companyId, acting: track }
                        const expected =
                            next.type === 'LayTile'
                                ? track
                                : next.type === 'PlaceStation'
                                  ? station
                                  : next.type === 'RunTrains'
                                    ? turn.acting
                                    : undefined
                        if (expected !== undefined)
                            seen.push({
                                step: next.type,
                                companyId: `${order}`,
                                playerId: next.playerId,
                                expected
                            })
                        turn.acting = next.playerId
                    }
                    game.act(next.type, next.fields, next.playerId)
                }
            }
            expect(seen.length).toBeGreaterThan(10)
            expect(new Set(seen.map((entry) => entry.step)).size).toBe(3)
            for (const entry of seen) expect(entry).toMatchObject({ playerId: entry.expected })
        }
    )

    it('leases a train each run, pays out in full and draws her later companies', () => {
        const game = kit.table(2, 1, { board: 'amira' })
        const random = new Random(1)
        const payouts: string[] = []
        while (game.state.machineState !== 'GameOver') {
            const next = botMove(game, random)
            const result = game.act(next.type, next.fields, next.playerId)
            for (const action of result.processedActions) {
                if (isDistributeEarnings(action) && isAmiraCompany(game.hydrated, action.companyId))
                    payouts.push(action.choice)
                if (isBuyTrain(action))
                    expect(isAmiraCompany(game.hydrated, action.companyId)).toBe(false)
            }
            for (const companyId of game.state.amira?.companyIds ?? [])
                if (
                    game.state.machineState === 'BuyingTrains' &&
                    game.state.trainPurchaseStep?.companyId !== companyId
                )
                    expect(trainsOwnedBy(game.hydrated, { kind: 'company', companyId })).toEqual([])
        }
        expect(game.state.amira?.companyIds).toHaveLength(3)
        expect(payouts.length).toBeGreaterThan(10)
        expect(new Set(payouts)).toEqual(new Set(['pay']))
    }, 120_000)

    it('ends her track step once its one tile is laid, with nothing left to skip', () => {
        const game = kit.table(2, 1, { board: 'amira' })
        const companyId = game.state.amira?.companyIds[0] ?? ''
        until(
            game,
            (table) =>
                table.state.machineState === 'LayingTrack' &&
                table.state.trackStep?.companyId === companyId
        )
        const construction = new TrackConstruction(game.hydrated, TrackRulesRomania)
        const [choice] = TrackRulesRomania.map.definition.locations.flatMap((location) =>
            construction.choices(location.id).map((entry) => ({ ...entry, location }))
        )
        assertExists(choice, 'Her company has a tile to lay')
        const [playerId] = game.state.activePlayerIds
        game.act(
            'LayTile',
            {
                companyId,
                locationId: choice.location.id,
                definitionId: choice.definitionId,
                rotation: choice.rotation,
                nodeMapping: choice.nodeMapping,
                expectedCost: choice.cost
            },
            playerId
        )
        expect(game.state.trackStep?.companyId).not.toBe(companyId)
    })

    it('lays one tile free of terrain and building rights, and none in the gray phase', () => {
        const game = kit.table(2, 1, { board: 'amira' })
        const companyId = game.state.amira?.companyIds[0] ?? ''
        until(
            game,
            (table) =>
                table.state.machineState === 'LayingTrack' &&
                table.state.trackStep?.companyId === companyId
        )
        expect(game.state.permits[companyId]).toBeUndefined()
        const construction = new TrackConstruction(game.hydrated, TrackRulesRomania)
        const choices = TrackRulesRomania.map.definition.locations.flatMap((location) =>
            construction.choices(location.id)
        )
        expect(choices.length).toBeGreaterThan(0)
        expect(choices.every((choice) => choice.cost === 0)).toBe(true)
        edit(game, (state) => {
            state.phaseId = 'D1'
        })
        expect(TrackRulesRomania.allowance(game.hydrated, 'yellow')).toMatchObject({
            reason: expect.any(String)
        })
    })
})

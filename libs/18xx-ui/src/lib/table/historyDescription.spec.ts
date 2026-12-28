import { expect, it } from 'vitest'
import {
    ActionSource,
    GameCallKind,
    assertExists,
    type CallGameAction,
    type GameAction
} from '@tabletop/common'
import type {
    AdvancePhase,
    AuctionAwardDetails,
    BuyAuctionLot,
    BuyLotAtPrice,
    BuyShares,
    BuyTrain,
    ChooseHomeStation,
    CompleteStockRound,
    CorporateFinance,
    DeclareBankruptcy,
    DiscardTrain,
    DistributeEarnings,
    FundTrain,
    LayPrivateTile,
    LayTile,
    LowerLotPrice,
    OfferPurchase,
    PresidencyChange,
    RequestTrackConsent,
    ResolveAuction,
    ResolveDescendingSale,
    RespondToTrackConsent,
    RouteBonus,
    RunTrains,
    RustedTrain,
    SellFundingShares,
    StartCompany,
    StartStockRound,
    TrackLayDetails
} from '@tabletop/18xx'
import {
    afterPlayerName,
    departurePaymentsDetail,
    historyDescription
} from './historyDescription.js'
import { moneyFormat } from '../presentation/money.js'
import { earnings } from './roundActions.fixture.js'
import type { RunNames } from '../routes/routePresentation.js'
import { historyStateFixture } from './history.fixture.js'
import { TestCharters, TestCompanyId, TestMarket } from '@tabletop/18xx/testing'
import { placeReference } from '@tabletop/18xx'

it('describes purchased and auctioned bonus shares without current certificates or reversal data', () => {
    const state = historyStateFixture()
    const award: AuctionAwardDetails = {
        lotId: 'private',
        playerId: 'alex',
        price: 100,
        shares: [
            { certificateId: 'president', companyId: 'R', shares: 2, president: true },
            { certificateId: 'ordinary', companyId: 'S', shares: 1, president: false }
        ]
    }
    const buy: BuyAuctionLot = {
        id: 'buy',
        gameId: 'history',
        source: ActionSource.User,
        playerId: 'alex',
        type: 'BuyAuctionLot',
        lotId: 'private',
        expectedPrice: 100,
        metadata: award
    }
    const resolve: ResolveAuction = {
        id: 'resolve',
        gameId: 'history',
        source: ActionSource.System,
        type: 'ResolveAuction',
        metadata: { kind: 'award', award }
    }
    expect(historyDescription(buy, state, TestMarket).text).toBe(
        'Bought private, with the R president’s certificate and 1 S'
    )
    expect(historyDescription(resolve, state, TestMarket).detail).toBe(
        'alex won private for $100, with the R president’s certificate and 1 S'
    )
    const expected = historyDescription(resolve, state, TestMarket)
    resolve.undoPatch = [{ op: 'replace', path: '', value: {} }]
    expect(historyDescription(resolve, state, TestMarket)).toEqual(expected)
    delete resolve.metadata
    expect(historyDescription(resolve, state, TestMarket).text).toBe('Auction resolved')
})

it('lists a run’s bonuses beneath it, totalled by what earned them', () => {
    const state = historyStateFixture()
    const route = (bonuses: RouteBonus[]) => ({
        trainId: 'train',
        definitionId: '2',
        start: { locationId: 'A1', nodeId: 'city' },
        paths: [{ locationId: 'A1', pathId: 'edge-0' }],
        visits: [],
        payments: [],
        bonuses,
        distance: 2,
        revenue: 100
    })
    const run: RunTrains = {
        id: 'run',
        gameId: 'history',
        source: ActionSource.User,
        playerId: 'alex',
        type: 'RunTrains',
        companyId: 'R',
        routes: [],
        metadata: {
            companyId: 'R',
            revenue: 200,
            routes: [
                route([
                    { locationId: 'C17', amount: 30, sourceIds: ['east-west'] },
                    { locationId: 'C5', amount: 50, sourceIds: ['east-west'] },
                    { locationId: 'B8', amount: 40, sourceIds: ['SC'] }
                ]),
                route([{ locationId: 'G9', amount: 20 }])
            ]
        }
    }
    const bonusNames: Record<string, string> = { 'east-west': 'East–West', SC: 'Steamboat' }
    expect(
        historyDescription(run, state, TestMarket, { routeBonusName: (id) => bonusNames[id] })
            .detail
    ).toBe('East–West +$80 · Steamboat +$40 · +$20 at G9')
})

it('lists the rolling stock each train ran with beside it', () => {
    // The run records the kind of stock it carried, whatever has become of the piece since.
    const state = historyStateFixture()
    const route = (trainId: string, attached?: { ids: string[]; definitionIds: string[] }) => ({
        trainId,
        definitionId: '2',
        start: { locationId: 'A1', nodeId: 'city' },
        paths: [{ locationId: 'A1', pathId: 'edge-0' }],
        ...(attached
            ? { attachmentIds: attached.ids, attachedDefinitionIds: attached.definitionIds }
            : {}),
        visits: [],
        payments: [],
        distance: 2,
        revenue: 50
    })
    const run = (routes: ReturnType<typeof route>[]): RunTrains => ({
        id: 'run',
        gameId: 'history',
        source: ActionSource.User,
        playerId: 'alex',
        type: 'RunTrains',
        companyId: 'R',
        routes: [],
        metadata: { companyId: 'R', revenue: 100, routes }
    })
    expect(
        historyDescription(
            run([route('a'), route('b', { ids: ['pullman'], definitionIds: ['P'] })]),
            state,
            TestMarket
        )
    ).toMatchObject({ trainDefinitionIds: ['2', '2'], trainAttachments: [[], ['P']] })
    expect(
        historyDescription(run([route('a')]), state, TestMarket).trainAttachments
    ).toBeUndefined()
})

it('names a run’s bonus beside its routes and the subsidy beside its revenue', () => {
    const run: RunTrains = {
        id: 'run',
        gameId: 'history',
        source: ActionSource.User,
        playerId: 'alex',
        type: 'RunTrains',
        companyId: 'R',
        routes: [],
        metadata: { companyId: 'R', revenue: 130, routes: [], bonus: 50, subsidy: 10 }
    }
    const describe = (runNames?: RunNames) =>
        historyDescription(run, historyStateFixture(), TestMarket, { runNames }).detail
    expect(describe({ subsidy: 'mail income', bonus: 'share price bonus' })).toBe(
        'Share price bonus +$50 · $10 mail income'
    )
    expect(describe()).toBe('Run bonus +$50 · $10 subsidy to the treasury')
})

it('names where track and stations went with the place formatter it is given', () => {
    const state = historyStateFixture()
    const lay: LayTile = {
        id: 'lay',
        gameId: 'history',
        type: 'LayTile',
        source: ActionSource.User,
        playerId: 'alex',
        companyId: 'R',
        locationId: 'H12',
        definitionId: 'tile',
        rotation: 0,
        nodeMapping: {},
        expectedCost: 0
    }
    const place = (locationId: string) => (locationId === 'H12' ? 'Altoona' : locationId)
    const describe = (formatter?: (locationId: string) => string) =>
        historyDescription(lay, state, TestMarket, { place: formatter }).text
    expect(describe(place)).toBe('Laid track at Altoona')
    expect(describe(placeReference)).toBe(`Laid track at ${placeReference('H12')}`)
})

it('splits a lay’s cost into its terrain and the title’s charge for the lay itself', () => {
    const details: TrackLayDetails = {
        companyId: 'R',
        locationId: 'H12',
        definitionId: 'tile',
        rotation: 0,
        nodeMapping: {},
        placement: { pieceId: 'tile/1', definitionId: 'tile', rotation: 0 },
        cost: 160,
        terrainCost: 120,
        allowanceCost: 40,
        movedStations: []
    }
    const lay = (metadata: TrackLayDetails): LayTile => ({
        id: 'lay',
        gameId: 'history',
        type: 'LayTile',
        source: ActionSource.User,
        playerId: 'alex',
        companyId: 'R',
        locationId: 'H12',
        definitionId: 'tile',
        rotation: 0,
        nodeMapping: {},
        expectedCost: metadata.cost,
        metadata
    })
    const describe = (action: GameAction, layChargeName?: string) =>
        historyDescription(action, historyStateFixture(), TestMarket, { layChargeName })
    expect(describe(lay(details), 'extra tile')).toMatchObject({
        value: '$160',
        detail: '$120 terrain + $40 extra tile'
    })
    expect(describe(lay(details)).detail).toBe('$120 terrain + $40 tile fee')
    expect(
        describe(lay({ ...details, cost: 45, terrainCost: 0, allowanceCost: 20 }), 'second tile')
            .detail
    ).toBe('$20 second tile + $25 skipped colours')
    expect(
        describe(lay({ ...details, cost: 120, terrainCost: 120, allowanceCost: 0 })).detail
    ).toBeUndefined()
    const privateLay: LayPrivateTile = {
        ...lay(details),
        type: 'LayPrivateTile',
        privateCompanyId: 'P'
    }
    expect(describe(privateLay, 'extra tile').detail).toBe('$120 terrain + $40 fee')
})

it('says whether a funded train was compulsory or the president’s choice', () => {
    const state = historyStateFixture()
    const fund: FundTrain = {
        id: 'fund',
        gameId: 'history',
        source: ActionSource.User,
        playerId: 'alex',
        type: 'FundTrain',
        companyId: 'R',
        trainId: 'train',
        definitionId: '4',
        expectedPrice: 300
    }
    // Games recorded before the choice was kept hold only compulsory funding.
    expect(historyDescription(fund, state, TestMarket).text).toBe('Must buy a train')
    fund.metadata = { voluntary: true }
    expect(historyDescription(fund, state, TestMarket).text).toBe('Helped buy a train')
})

function startCompany(presidency?: PresidencyChange): StartCompany {
    return {
        id: 'start',
        gameId: 'history',
        source: ActionSource.User,
        playerId: 'alex',
        type: 'StartCompany',
        buyer: { kind: 'player', playerId: 'alex' },
        companyId: 'R',
        marketSpaceId: '0:1',
        expectedPrice: 220,
        metadata: {
            certificateId: 'president',
            companyId: 'R',
            shares: 2,
            buyer: { kind: 'player', playerId: 'alex' },
            seller: { kind: 'bank' },
            price: 220,
            payments: [],
            marketSpaceId: '0:1',
            parPrice: 110,
            ...(presidency ? { presidency } : {})
        }
    }
}

it('names a started company’s starting price, not a par some titles lack, with the shares and price beneath', () => {
    expect(historyDescription(startCompany(), historyStateFixture(), TestMarket)).toMatchObject({
        text: 'Started R at $110',
        detail: '2 shares · $220'
    })
})

it('reads a started company’s starting price from its market space without recorded details', () => {
    const start = startCompany()
    delete start.metadata
    expect(historyDescription(start, historyStateFixture(), TestMarket)).toMatchObject({
        text: 'Started R at $110',
        detail: '$220'
    })
})

it('adds a presidency change after a started company’s price', () => {
    const start = startCompany({
        companyId: 'R',
        previous: { kind: 'player', playerId: 'blair' },
        next: { kind: 'player', playerId: 'alex' },
        presidentCertificateId: 'president',
        exchangedCertificateIds: []
    })
    expect(historyDescription(start, historyStateFixture(), TestMarket).detail).toBe(
        '2 shares · $220 · President: blair → alex'
    )
})

it('names the pool a share was bought from', () => {
    const buy = (poolId?: string): BuyShares => ({
        id: 'buy',
        gameId: 'history',
        source: ActionSource.User,
        playerId: 'alex',
        type: 'BuyShares',
        buyer: { kind: 'player', playerId: 'alex' },
        certificateId: 'R:share:3',
        expectedPrice: 67,
        metadata: {
            certificateId: 'R:share:3',
            companyId: 'R',
            shares: 1,
            buyer: { kind: 'player', playerId: 'alex' },
            seller: { kind: 'bank' },
            ...(poolId ? { poolId } : {}),
            price: 67,
            payments: []
        }
    })
    const describe = (action: BuyShares) =>
        historyDescription(action, historyStateFixture(), TestMarket, {
            poolName: (poolId) => (poolId === 'open-market' ? 'Market' : 'IPO')
        }).text
    expect(describe(buy('open-market'))).toBe('Bought 1 R from Market for $67')
    expect(describe(buy('initial-offering'))).toBe('Bought 1 R from IPO for $67')
    expect(describe(buy())).toBe('Bought 1 R for $67')
    const fromPlayer = buy()
    assertExists(fromPlayer.metadata, 'A recorded purchase')
    fromPlayer.metadata.seller = { kind: 'player', playerId: 'blake' }
    expect(describe(fromPlayer)).toMatch(/^Bought 1 R from \S+ for \$67$/)
})

it('keeps a leading company name as written after the player name', () => {
    const labels = ['B&A', 'Boston and Albany', 'C', 'PLE']
    expect(afterPlayerName('Bought a B&A share', labels)).toBe('bought a B&A share')
    expect(afterPlayerName('B&A acquired PLE', labels)).toBe('B&A acquired PLE')
    expect(afterPlayerName('PLE holders received $60 a share', labels)).toBe(
        'PLE holders received $60 a share'
    )
    expect(afterPlayerName('Boston and Albany took a loan', labels)).toBe(
        'Boston and Albany took a loan'
    )
    expect(afterPlayerName('Contributed $40', labels)).toBe('contributed $40')
})

it('treats the stock round opening after an operating set as routine', () => {
    const start: StartStockRound = {
        id: 'start',
        gameId: 'history',
        source: ActionSource.System,
        type: 'StartStockRound'
    }
    expect(historyDescription(start, historyStateFixture(), TestMarket)).toEqual({
        text: 'Started stock round',
        routine: true
    })
})

it('gives the steps recorded with each market move, none for moves recorded without them', () => {
    const complete: CompleteStockRound = {
        id: 'complete',
        gameId: 'history',
        source: ActionSource.System,
        type: 'CompleteStockRound',
        metadata: {
            nextPlayerOrder: [],
            marketMoves: [
                { companyId: 'R', fromMarketSpaceId: '0:0', toMarketSpaceId: '0:2', steps: 2 },
                { companyId: 'S', fromMarketSpaceId: '0:1', toMarketSpaceId: '0:2', steps: 1 },
                { companyId: 'T', fromMarketSpaceId: '0:0', toMarketSpaceId: '0:1' }
            ]
        }
    }
    expect(historyDescription(complete, historyStateFixture(), TestMarket).detail).toMatch(
        /^\S+ market 100 → 120 \(2 steps\) · \S+ market 110 → 120 \(1 step\) · \S+ market 100 → 110$/
    )
})

it('names who went bankrupt, and for which company’s train', () => {
    const bankruptcy: DeclareBankruptcy = {
        id: 'bankrupt',
        gameId: 'history',
        source: ActionSource.System,
        type: 'DeclareBankruptcy',
        metadata: { companyId: 'R', playerId: 'alex', shortfall: 139 }
    }
    expect(
        historyDescription(bankruptcy, historyStateFixture(), TestMarket, {
            playerName: (id) => id.toUpperCase()
        })
    ).toEqual({ text: 'ALEX went bankrupt', detail: '$139 short of R’s train', important: true })
})

it('says how much of a bankrupt player’s stock reached the company’s treasury', () => {
    const bankruptcy: DeclareBankruptcy = {
        id: 'bankrupt',
        gameId: 'history',
        source: ActionSource.System,
        type: 'DeclareBankruptcy',
        metadata: {
            companyId: 'R',
            playerId: 'alex',
            shortfall: 287,
            surrendered: {
                from: { kind: 'player', playerId: 'alex' },
                to: { kind: 'company', companyId: 'R' },
                amount: 270
            }
        }
    }
    expect(
        historyDescription(bankruptcy, historyStateFixture(), TestMarket, {
            playerName: (id) => id.toUpperCase()
        }).detail
    ).toBe('$287 short of R’s train · $270 from their remaining shares to its treasury')
})

it('names the company that discarded a train and where the train went', () => {
    const discard: DiscardTrain = {
        id: 'discard',
        gameId: 'history',
        source: ActionSource.User,
        playerId: 'alex',
        type: 'DiscardTrain',
        companyId: 'R',
        trainId: 't1',
        metadata: { destination: 'market', nextState: 'BuyingTrains' }
    }
    expect(historyDescription(discard, historyStateFixture(), TestMarket)).toEqual({
        text: 'R discarded a train',
        detail: 'To the open market'
    })
})

it('describes issuing and redeeming treasury shares by what changed hands', () => {
    const finance = (
        operation: CorporateFinance['operation'],
        shares: number
    ): CorporateFinance => ({
        id: operation,
        gameId: 'history',
        source: ActionSource.User,
        playerId: 'alex',
        type: 'CorporateFinance',
        companyId: 'R',
        operation,
        shares,
        amount: shares * 50
    })
    expect(historyDescription(finance('issue', 2), historyStateFixture(), TestMarket)).toEqual({
        text: 'Issued 2 shares',
        value: '$100'
    })
    expect(historyDescription(finance('redeem', 1), historyStateFixture(), TestMarket)).toEqual({
        text: 'Redeemed 1 share',
        value: '$50'
    })
})

it('describes a called game by its call, not by an actor', () => {
    const call: CallGameAction = {
        id: 'call',
        gameId: 'history',
        source: ActionSource.System,
        type: 'callGame',
        call: {
            kind: GameCallKind.Conceded,
            initiatorPlayerId: 'alex',
            declaredWinnerId: 'blake',
            approvingPlayerIds: ['alex'],
            decliningPlayerIds: []
        }
    }
    expect(
        historyDescription(call, historyStateFixture(), TestMarket, {
            playerName: (id) => id.toUpperCase()
        })
    ).toEqual({ text: 'ALEX conceded; BLAKE wins', important: true })
})

it('names what an outgoing president took for the president’s certificate (1849 §9.5)', () => {
    const state = historyStateFixture()
    const owner = { kind: 'player' as const, playerId: 'alex' }
    const share = (id: string, shares: number) => ({
        id,
        companyId: TestCompanyId,
        kind: 'share' as const,
        shares,
        owner
    })
    state.certificates = [share('last', 2), share('one', 1), share('two', 1)]
    const choice = (certificateIds: string[]) => ({
        id: 'choice',
        gameId: 'history',
        source: ActionSource.User,
        type: 'ChoosePresidencyExchange',
        playerId: 'alex',
        companyId: TestCompanyId,
        certificateIds
    })
    const describe = (certificateIds: string[]) =>
        historyDescription(choice(certificateIds), state, TestMarket, {
            certificates: { charters: TestCharters, multiShare: { name: 'Last certificate' } }
        }).text
    expect(describe(['last'])).toBe(
        'Took the last certificate (20%) for R’s president’s certificate'
    )
    expect(describe(['one', 'two'])).toBe(
        'Took two 10% certificates for R’s president’s certificate'
    )
})

it('itemizes the cash a purchase brought or cost beyond its price', () => {
    const state = historyStateFixture()
    const buyer = { kind: 'company' as const, companyId: 'R' }
    const seller = { kind: 'player' as const, playerId: 'alex' }
    const purchase: OfferPurchase = {
        id: 'purchase',
        gameId: 'history',
        source: ActionSource.User,
        type: 'OfferPurchase',
        playerId: 'alex',
        companyId: 'R',
        asset: { kind: 'private', privateCompanyId: 'P' },
        seller,
        price: 160,
        metadata: {
            offer: {
                id: 'purchase',
                buyer,
                asset: { kind: 'private', privateCompanyId: 'P' },
                seller,
                price: 160,
                buyerPlayerId: 'alex',
                sellerPlayerId: 'alex'
            },
            accepted: true,
            effects: {
                assets: {
                    payment: { from: { kind: 'company', companyId: 'PR' }, to: buyer, amount: 45 },
                    trainIds: [],
                    privateIds: [],
                    loans: 0
                },
                charges: [{ from: buyer, to: { kind: 'bank' }, amount: 20 }]
            }
        }
    }
    const description = historyDescription(purchase, state, TestMarket)
    expect(description).toMatchObject({
        text: 'Bought P',
        value: '$160',
        cashBeyondValue: true,
        detail: 'From alex · Took $45 from PR’s treasury · Paid $20 to Bank'
    })
    delete purchase.metadata?.effects
    expect(historyDescription(purchase, state, TestMarket)).not.toHaveProperty('cashBeyondValue')
})

it('describes a sale at falling prices: purchases, cuts and the income when all pass', () => {
    const state = historyStateFixture()
    const user = { gameId: 'history', source: ActionSource.User, playerId: 'alex' } as const
    const buy: BuyLotAtPrice = {
        ...user,
        id: 'buy',
        type: 'BuyLotAtPrice',
        lotId: 'private',
        metadata: {
            award: {
                lotId: 'private',
                playerId: 'alex',
                price: 85,
                shares: [
                    { certificateId: 'A:share:1', companyId: 'A', shares: 1, president: false }
                ]
            }
        }
    }
    const lower: LowerLotPrice = {
        ...user,
        id: 'lower',
        type: 'LowerLotPrice',
        lotId: 'private',
        metadata: { from: 90, to: 85 }
    }
    const income: ResolveDescendingSale = {
        id: 'resolve',
        gameId: 'history',
        source: ActionSource.System,
        type: 'ResolveDescendingSale',
        metadata: {
            resolution: {
                kind: 'income',
                payments: [
                    {
                        from: { kind: 'bank' },
                        to: { kind: 'player', playerId: 'alex' },
                        amount: 15
                    }
                ]
            }
        }
    }
    expect(historyDescription(buy, state, TestMarket)).toMatchObject({
        text: 'Bought private, with 1 A',
        value: '$85'
    })
    expect(historyDescription(lower, state, TestMarket)).toMatchObject({
        text: 'Lowered private to $85',
        detail: 'From $90'
    })
    expect(historyDescription(income, state, TestMarket)).toMatchObject({
        text: 'Everyone passed: the sold privates paid their income',
        detail: 'alex $15'
    })
})

it('says what the president owed and was short before selling to fund a train', () => {
    const seller = { kind: 'player' as const, playerId: 'alex' }
    const sale = (requiredContribution: number, cashShortfall: number): SellFundingShares => ({
        id: 'sale',
        gameId: 'history',
        source: ActionSource.User,
        playerId: 'alex',
        type: 'SellFundingShares',
        companyId: 'S',
        shares: 2,
        seller,
        expectedProceeds: 220,
        metadata: {
            seller,
            sales: [
                {
                    companyId: 'S',
                    shares: 2,
                    certificateIds: ['S:share:2', 'S:share:3'],
                    destinationPoolId: 'market',
                    price: 110,
                    proceeds: 220,
                    fromMarketSpaceId: '0:1',
                    toMarketSpaceId: '0:0'
                }
            ],
            payments: [],
            proceeds: 220,
            requiredContribution,
            cashShortfall
        }
    })
    const describe = (action: SellFundingShares) =>
        historyDescription(action, historyStateFixture(), TestMarket)
    expect(describe(sale(400, 135))).toMatchObject({
        beforeText: 'President owes $400 and is short $135',
        text: 'Sold 2 S for $220',
        detail: 'Market 110 → 100'
    })
    expect(describe(sale(400, 0)).beforeText).toBe('President owes $400')
    expect(describe(sale(0, 0)).beforeText).toBeUndefined()
})

it('says when a company ran no trains and when it paid nothing out', () => {
    const run: RunTrains = {
        id: 'run',
        gameId: 'history',
        source: ActionSource.User,
        playerId: 'alex',
        type: 'RunTrains',
        companyId: 'R',
        routes: [],
        metadata: { companyId: 'R', revenue: 0, routes: [] }
    }
    const paid = earnings({ number: 1, roundNumber: 1 }, {})
    assertExists(paid.metadata, 'The earnings fixture records its settlement')
    const nothingPaid: DistributeEarnings = {
        ...paid,
        choice: 'withhold',
        metadata: {
            ...paid.metadata,
            choice: 'withhold',
            revenue: 0,
            dividendPerShare: 0,
            marketMove: { companyId: 'R', fromMarketSpaceId: '0:1', toMarketSpaceId: '0:0' }
        }
    }
    expect(historyDescription(run, historyStateFixture(), TestMarket)).toMatchObject({
        text: 'Did not run trains',
        value: undefined
    })
    expect(historyDescription(nothingPaid, historyStateFixture(), TestMarket)).toMatchObject({
        text: 'Did not pay out',
        value: undefined,
        detail: 'Market 110 → 100'
    })
})

it('names the companies a train purchase closed', () => {
    const buy: BuyTrain = {
        id: 'buy',
        gameId: 'history',
        source: ActionSource.User,
        playerId: 'alex',
        type: 'BuyTrain',
        companyId: 'R',
        trainId: 't',
        definitionId: '3',
        expectedPrice: 180
    }
    expect(
        historyDescription(buy, historyStateFixture(), TestMarket, {
            companyChanges: { presidents: [], closedCompanyIds: ['P', 'Q'] }
        })
    ).toMatchObject({ text: 'Bought', value: '$180', detail: 'P closed · Q closed' })
})

it('names where a company chose its home station', () => {
    const choice: ChooseHomeStation = {
        id: 'home',
        gameId: 'history',
        source: ActionSource.User,
        playerId: 'alex',
        type: 'ChooseHomeStation',
        companyId: 'R',
        locationId: 'H12',
        nodeId: 'city'
    }
    expect(historyDescription(choice, historyStateFixture(), TestMarket).text).toBe(
        'Home station at H12'
    )
})

it('names who the bank paid as trains departed, and for which private', () => {
    const names = {
        companyName: (id: string) => id.toLowerCase(),
        playerName: (id: string) => id.toUpperCase(),
        bankName: 'Bank'
    }
    expect(
        departurePaymentsDetail(
            [
                {
                    from: { kind: 'bank' },
                    to: { kind: 'company', companyId: 'R' },
                    amount: 30,
                    privateId: 'P'
                },
                { from: { kind: 'bank' }, to: { kind: 'player', playerId: 'alex' }, amount: 10 }
            ],
            names,
            moneyFormat('$')
        )
    ).toBe('p paid r $30 · ALEX received $10')
    expect(departurePaymentsDetail([], names, moneyFormat('$'))).toBeUndefined()
})

it('leaves companies whose price did not move out of a stock round’s end', () => {
    const complete = (
        marketMoves: { companyId: string; fromMarketSpaceId: string; toMarketSpaceId: string }[]
    ): CompleteStockRound => ({
        id: 'complete',
        gameId: 'history',
        source: ActionSource.System,
        type: 'CompleteStockRound',
        metadata: { nextPlayerOrder: [], marketMoves }
    })
    const unchanged = { companyId: 'R', fromMarketSpaceId: '0:1', toMarketSpaceId: '0:1' }
    const moved = { companyId: 'S', fromMarketSpaceId: '0:1', toMarketSpaceId: '0:2' }
    expect(
        historyDescription(complete([unchanged, moved]), historyStateFixture(), TestMarket)
    ).toMatchObject({ text: 'Sold out', detail: 'S market 110 → 120', important: true })
    expect(
        historyDescription(complete([unchanged]), historyStateFixture(), TestMarket)
    ).toMatchObject({ detail: '', routine: true, important: false })
})

it('describes asking permission to lay track, and the answer', () => {
    const lay = {
        companyId: 'R',
        locationId: 'H12',
        definitionId: 'tile',
        rotation: 0 as const,
        nodeMapping: {}
    }
    const request: RequestTrackConsent = {
        id: 'request',
        gameId: 'history',
        source: ActionSource.User,
        playerId: 'alex',
        type: 'RequestTrackConsent',
        ...lay,
        expectedCost: 40
    }
    const response = (accepted: boolean): RespondToTrackConsent => ({
        id: 'response',
        gameId: 'history',
        source: ActionSource.User,
        playerId: 'blake',
        type: 'RespondToTrackConsent',
        requestId: 'request',
        accept: accepted,
        metadata: {
            request: {
                id: 'request',
                playerId: 'alex',
                details: {
                    ...lay,
                    placement: { pieceId: 'tile/1', definitionId: 'tile', rotation: 0 },
                    cost: 40,
                    consentPlayerId: 'blake',
                    terrainCost: 40,
                    allowanceCost: 0,
                    movedStations: []
                }
            },
            accepted
        }
    })
    const describe = (action: GameAction) =>
        historyDescription(action, historyStateFixture(), TestMarket)
    expect(describe(request).text).toBe('Requested permission to lay track at H12')
    expect(describe(response(true))).toEqual({
        text: 'Allowed track at H12; track laid',
        value: '$40'
    })
    expect(describe(response(false))).toEqual({
        text: 'Declined permission to lay track at H12'
    })
})

function phaseChange(rustedTrains: RustedTrain[]): AdvancePhase {
    return {
        id: 'phase',
        gameId: 'history',
        source: ActionSource.System,
        type: 'AdvancePhase',
        metadata: {
            event: {
                id: 'phase:bought',
                trainId: 'bought',
                definitionId: '7',
                fromPhaseId: '6',
                toPhaseId: '7',
                privateEffects: [],
                rustedTrains,
                pendingRustTrainIds: []
            },
            nextState: 'BuyingTrains'
        }
    }
}

it('names each company whose trains rusted, with a count where it lost several', () => {
    const company = (companyId: string) => ({ kind: 'company' as const, companyId })
    const description = historyDescription(
        phaseChange([
            { trainId: '4/1', definitionId: '4', owner: company('A') },
            { trainId: '4/2', definitionId: '4', owner: company('B') },
            { trainId: '4/3', definitionId: '4', owner: company('A') },
            { trainId: '4/4', definitionId: '4' },
            { trainId: '3/1', definitionId: '3', owner: { kind: 'player', playerId: 'alex' } }
        ]),
        historyStateFixture(),
        TestMarket,
        { companyName: (id) => `Company ${id}`, playerName: () => 'Alexandra' }
    )

    expect(description.rustedTrains).toEqual([
        {
            definitionId: '4',
            holders: [
                { companyId: 'A', name: 'Company A', count: 2 },
                { companyId: 'B', name: 'Company B', count: 1 },
                { name: 'Open market', count: 1 }
            ]
        },
        { definitionId: '3', holders: [{ name: 'Alexandra', count: 1 }] }
    ])
})

it('names no holders for trains recorded without them', () => {
    const description = historyDescription(
        phaseChange([
            { trainId: '4/1', definitionId: '4' },
            { trainId: '4/2', definitionId: '4' }
        ]),
        historyStateFixture(),
        TestMarket
    )

    expect(description.rustedTrains).toEqual([{ definitionId: '4', holders: [] }])
})

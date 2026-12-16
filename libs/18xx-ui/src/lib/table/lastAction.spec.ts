import { expect, it } from 'vitest'
import { ActionSource, type GameAction } from '@tabletop/common'
import {
    createOrdinaryShareCertificates,
    type DistributeEarnings,
    type FinancialState,
    type PlaceStation,
    type RespondToPurchaseOffer,
    type RunTrains
} from '@tabletop/18xx'
import {
    actionCredit,
    companyActionPlayer,
    lastActionCredit,
    lastNotableStep,
    ledgerValue,
    operatingTurnCompany,
    pricedValue,
    turnRecap
} from './lastAction.js'

function recorded(id: string, type: string, source: ActionSource, companyId?: string) {
    const action: GameAction = { id, gameId: 'g', type, source, playerId: 'alex' }
    return companyId ? Object.assign(action, { companyId }) : action
}

it('reads the last notable step as its action and the consequences generated after it', () => {
    const turn = recorded('turn', 'StartOperatingTurn', ActionSource.System, 'R')
    const buy = recorded('buy', 'BuyTrain', ActionSource.User, 'R')
    const phase = recorded('phase', 'AdvancePhase', ActionSource.System)
    const finish = recorded('finish', 'FinishOperatingTurn', ActionSource.User, 'R')
    const next = recorded('next', 'StartOperatingTurn', ActionSource.System, 'S')
    const routine = (action: GameAction) => action.type === 'StartOperatingTurn'
    expect(lastNotableStep([turn, buy, phase, finish, next], routine)).toEqual([buy, phase])
    const run = recorded('run', 'RunTrains', ActionSource.System, 'S')
    const pay = recorded('pay', 'DistributeEarnings', ActionSource.System, 'S')
    expect(lastNotableStep([buy, finish, next, run, pay], routine)).toEqual([run, pay])
    expect(lastNotableStep([turn, finish, next], routine)).toEqual([])
})

it('credits the operating company only for its own actions in its turn, with the player who decided', () => {
    const turn = recorded('turn', 'StartOperatingTurn', ActionSource.System, 'R')
    const lay = recorded('lay', 'LayTile', ActionSource.User, 'R')
    const other = recorded('other', 'BuyShares', ActionSource.User, 'S')
    const phase = recorded('phase', 'AdvancePhase', ActionSource.System)
    const finish = recorded('finish', 'FinishOperatingTurn', ActionSource.User, 'R')
    const start = recorded('start', 'StartCompany', ActionSource.User, 'S')
    const actions = [turn, lay, other, phase, finish, start]
    const description = { text: 'Did something' }
    expect(operatingTurnCompany(actions, lay)).toBe('R')
    expect(operatingTurnCompany(actions, start)).toBeUndefined()
    expect(lastActionCredit(actions, lay, description)).toEqual({
        kind: 'company',
        companyId: 'R',
        playerId: 'alex'
    })
    const run = recorded('run', 'RunTrains', ActionSource.System, 'R')
    expect(lastActionCredit([turn, run], run, description)).toEqual({
        kind: 'company',
        companyId: 'R'
    })
    expect(lastActionCredit(actions, other, description)).toEqual({
        kind: 'player',
        playerId: 'alex'
    })
    expect(lastActionCredit(actions, phase, description)).toBeUndefined()
    expect(lastActionCredit(actions, start, description)).toEqual({
        kind: 'player',
        playerId: 'alex'
    })
})

it('credits what a player’s instruction did to that player', () => {
    const turn = recorded('turn', 'StartOperatingTurn', ActionSource.System, 'R')
    const autorun = Object.assign(recorded('run', 'RunTrains', ActionSource.System, 'R'), {
        instructedBy: 'run-instruction:R@1'
    })
    const description = { text: 'Did something' }
    expect(lastActionCredit([turn, autorun], autorun, description)).toEqual({
        kind: 'company',
        companyId: 'R',
        playerId: 'alex'
    })
    const autopass = Object.assign(recorded('pass', 'PassMerger', ActionSource.System, 'S'), {
        instructedBy: 'merger-autopass@3'
    })
    expect(lastActionCredit([autopass], autopass, description)).toEqual({
        kind: 'player',
        playerId: 'alex'
    })
})

it('credits an accepted offer to the buyer’s president who made it, not the seller who answered', () => {
    const answer: RespondToPurchaseOffer = {
        id: 'answer',
        gameId: 'g',
        type: 'RespondToPurchaseOffer',
        source: ActionSource.User,
        playerId: 'casey',
        offerId: 'offer',
        accept: true,
        metadata: {
            accepted: true,
            offer: {
                id: 'offer',
                seller: { kind: 'player', playerId: 'casey' },
                price: 40,
                buyerPlayerId: 'blair',
                sellerPlayerId: 'casey',
                buyer: { kind: 'company', companyId: 'R' },
                asset: { kind: 'company', companyId: 'P' }
            }
        }
    }
    expect(actionCredit(answer, { text: 'Bought P' }, 'R')).toEqual({
        kind: 'company',
        companyId: 'R',
        playerId: 'blair'
    })
})

it('answers for a company’s action with the player who decided it, else its president', () => {
    const blair = { kind: 'player', playerId: 'blair' } as const
    const state: FinancialState = {
        bank: {},
        companies: [{ id: 'R', kind: 'major' }],
        cash: [],
        certificatePools: [],
        certificates: createOrdinaryShareCertificates('R', [{ owner: blair }], blair)
    }
    expect(companyActionPlayer({ kind: 'company', companyId: 'R', playerId: 'alex' }, state)).toBe(
        'alex'
    )
    expect(companyActionPlayer({ kind: 'company', companyId: 'R' }, state)).toBe('blair')
    const presidentless = { ...state, certificates: [] }
    expect(companyActionPlayer({ kind: 'company', companyId: 'R' }, presidentless)).toBeUndefined()
})

it('reads a run’s revenue and a free station as what they were for, and a payout as it is', () => {
    const fields = { gameId: 'g', source: ActionSource.User, playerId: 'alex', companyId: 'R' }
    const run: RunTrains = { ...fields, id: 'run', type: 'RunTrains', routes: [] }
    const station: PlaceStation = {
        ...fields,
        id: 'station',
        type: 'PlaceStation',
        stationId: 'R-2',
        position: { locationId: 'A1', nodeId: 'city', slot: 0 },
        expectedCost: 0
    }
    const payout: DistributeEarnings = {
        ...fields,
        id: 'payout',
        type: 'DistributeEarnings',
        choice: 'pay'
    }
    expect(pricedValue(run, { text: 'Ran', value: '$250' })).toBe('for $250')
    expect(pricedValue(station, { text: 'Station at A1', value: 'Free' })).toBe('for free')
    expect(pricedValue(payout, { text: 'Paid out', value: '$41/share' })).toBe('$41/share')
    expect(pricedValue(run, { text: 'Did not run trains' })).toBeUndefined()
})

it('keeps a price beside a ledger’s cash change only where other amounts make up that change', () => {
    const purchase = recorded('purchase', 'OfferPurchase', ActionSource.User, 'R')
    Object.assign(purchase, {
        asset: { kind: 'private', privateCompanyId: 'P' },
        seller: { kind: 'player', playerId: 'alex' },
        price: 160
    })
    const bought = { text: 'Bought P', value: '$160' }
    expect(ledgerValue(purchase, bought, 0)).toBe('for $160')
    expect(ledgerValue(purchase, bought, -160)).toBeUndefined()
    expect(ledgerValue(purchase, { ...bought, cashBeyondValue: true }, -115)).toBe('for $160')
    const payout = recorded('pay', 'DistributeEarnings', ActionSource.System, 'R')
    Object.assign(payout, { choice: 'pay' })
    expect(ledgerValue(payout, { text: 'Paid out', value: '$41/share' }, 0)).toBe('$41/share')
    expect(ledgerValue(purchase, { text: 'Bought P' }, -160)).toBeUndefined()
})

let actionCount = 0
function stockAction(type: string, playerId: string | undefined, fields: object = {}) {
    const action: GameAction = {
        id: `${type}-${actionCount++}`,
        gameId: 'g',
        type,
        source: ActionSource.User,
        ...(playerId ? { playerId } : {}),
        ...fields
    }
    return action
}
const automatic = { source: ActionSource.System }
const buy = (playerId: string, source = ActionSource.User) =>
    stockAction('BuyShares', playerId, {
        source,
        buyer: { kind: 'player', playerId },
        certificateId: 'C:share:5',
        expectedPrice: 92
    })
const endTurn = (playerId: string) =>
    stockAction('FinishStockTurn', playerId, { ...automatic, metadata: { passed: false } })
const pass = (playerId: string, fields: object = automatic) =>
    stockAction('FinishStockTurn', playerId, { ...fields, metadata: { passed: true } })
const startStockRound = () => stockAction('StartStockRound', undefined, automatic)
const routine = () => false

it('recaps the lap since the player last ended a stock turn, folding passes together', () => {
    const blairBuys = buy('blair', ActionSource.System)
    const actions = [
        buy('alex'),
        endTurn('alex'),
        blairBuys,
        endTurn('blair'),
        pass('casey'),
        pass('drew', {})
    ]
    expect(turnRecap(actions, 'alex', routine)).toEqual([
        { kind: 'decision', action: blairBuys },
        { kind: 'passes', id: actions[4].id, playerIds: ['casey', 'drew'] }
    ])
})

it('recaps a company floating, in its place among the turns', () => {
    const blairBuys = buy('blair')
    const float: GameAction & { companyId: string } = {
        id: 'float',
        gameId: 'g',
        type: 'FloatCompany',
        source: ActionSource.System,
        companyId: 'R'
    }
    const actions = [endTurn('alex'), blairBuys, float, endTurn('blair'), pass('casey')]
    expect(turnRecap(actions, 'alex', routine)).toEqual([
        { kind: 'decision', action: blairBuys },
        { kind: 'float', action: float },
        { kind: 'passes', id: actions[4].id, playerIds: ['casey'] }
    ])
})

it("recaps the stock round so far on the player's first turn in it, not the operating round", () => {
    const operating = stockAction('RunTrains', 'blair', { companyId: 'R', routes: [] })
    const blairBuys = buy('blair')
    const actions = [
        pass('alex'),
        operating,
        startStockRound(),
        blairBuys,
        endTurn('blair'),
        pass('casey')
    ]
    expect(turnRecap(actions, 'alex', routine)).toEqual([
        { kind: 'decision', action: blairBuys },
        { kind: 'passes', id: actions[5].id, playerIds: ['casey'] }
    ])
})

it('recaps the stock round so far when it interrupted operating', () => {
    const interrupt = stockAction('InterruptOperatingTurn', undefined, automatic)
    const operating = stockAction('RunTrains', 'blair', { companyId: 'R', routes: [] })
    const blairBuys = buy('blair')
    const actions = [pass('alex'), operating, interrupt, blairBuys, endTurn('blair')]
    expect(turnRecap(actions, 'alex', routine)).toEqual([{ kind: 'decision', action: blairBuys }])
})

it('recaps the first stock round from the end of the opening round', () => {
    const bid = stockAction('BidForChoice', 'alex')
    const auctionEnd = stockAction('EndInitialAuction', undefined, {
        ...automatic,
        metadata: { roundEnd: { round: 'opening', playerNetWorth: {} } }
    })
    const blairBuys = buy('blair')
    const actions = [
        bid,
        stockAction('BidForChoice', 'blair'),
        auctionEnd,
        blairBuys,
        endTurn('blair')
    ]
    expect(turnRecap(actions, 'alex', routine)).toEqual([{ kind: 'decision', action: blairBuys }])
})

it('recaps nothing on a first turn when no start of the stock round is recorded', () => {
    const actions = [stockAction('BidForChoice', 'blair'), buy('blair'), endTurn('blair')]
    expect(turnRecap(actions, 'alex', routine)).toEqual([])
})

it('recaps nothing on a first turn when the player opens the stock round', () => {
    const operating = stockAction('RunTrains', 'blair', { companyId: 'R', routes: [] })
    const actions = [pass('alex'), operating, startStockRound()]
    expect(turnRecap(actions, 'alex', routine)).toEqual([])
})

it('recaps nothing once the player has acted in their turn', () => {
    const actions = [pass('alex'), pass('blair'), buy('alex')]
    expect(turnRecap(actions, 'alex', routine)).toEqual([])
})

it('keeps the lap when the player answered another player off turn', () => {
    const blairBuys = buy('blair')
    const answer = stockAction('RespondToPurchaseOffer', 'alex')
    const actions = [pass('alex'), blairBuys, answer, endTurn('blair'), pass('casey')]
    expect(turnRecap(actions, 'alex', routine)).toEqual([
        { kind: 'decision', action: blairBuys },
        { kind: 'passes', id: actions[4].id, playerIds: ['casey'] }
    ])
})

it("starts after the player's own automatic turn rather than folding two laps", () => {
    const actions = [
        pass('alex', {}),
        pass('blair'),
        pass('casey'),
        buy('alex', ActionSource.System),
        endTurn('alex'),
        pass('blair'),
        pass('casey')
    ]
    expect(turnRecap(actions, 'alex', routine)).toEqual([
        { kind: 'passes', id: actions[5].id, playerIds: ['blair', 'casey'] }
    ])
})

it('leaves out instruction declarations and routine actions', () => {
    const declaration = stockAction('SetStockInstruction', 'blair', {
        outOfTurn: true,
        supersedable: true,
        instruction: { kind: 'pass' }
    })
    const actions = [pass('alex'), declaration, pass('blair'), stockAction('Routine', 'casey')]
    expect(turnRecap(actions, 'alex', (action) => action.type === 'Routine')).toEqual([
        { kind: 'passes', id: actions[2].id, playerIds: ['blair'] }
    ])
})

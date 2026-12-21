import { describe, expect, it } from 'vitest'
import { ActionSource, assertExists, type GameAction } from '@tabletop/common'
import type {
    AdvancePhase,
    BuyShares,
    CompleteStockRound,
    DistributeEarnings,
    EighteenXXState,
    EndGame,
    FinishStockTurn,
    RunTrains,
    StockMarketMove
} from '@tabletop/18xx'
import { TestMarket, setInstruction } from '@tabletop/18xx/testing'
import { historyStateFixture } from './history.fixture.js'
import { historyDescription } from './historyDescription.js'
import { historyGroups } from './historyGroups.js'
import { historyRounds } from './historyRounds.js'
import { MergerRound, earnings, mergerRoundEnd, mergerRoundStart } from './roundActions.fixture.js'

const system: Pick<GameAction, 'gameId' | 'source' | 'undoPatch'> = {
    gameId: 'history',
    source: ActionSource.System,
    undoPatch: []
}

function operatingState(phaseId: string): EighteenXXState {
    const state = historyStateFixture()
    return {
        ...state,
        machineState: 'RunningTrains',
        phaseId,
        stockRound: { ...state.stockRound, completed: true },
        operatingSet: {
            number: 1,
            roundNumber: 1,
            roundCount: 1,
            companyOrder: ['R'],
            completedCompanyIds: [],
            privateIncomePaid: true,
            completed: false
        }
    }
}

function trainlessRun(): RunTrains {
    return {
        id: 'run',
        gameId: 'history',
        source: ActionSource.User,
        playerId: 'alex',
        type: 'RunTrains',
        companyId: 'R',
        routes: [],
        metadata: { companyId: 'R', revenue: 0, routes: [] },
        undoPatch: []
    }
}

function noPayout(): DistributeEarnings {
    const paid = earnings({ number: 1, roundNumber: 1 }, {})
    assertExists(paid.metadata, 'The earnings fixture records its settlement')
    return {
        ...paid,
        choice: 'withhold',
        metadata: { ...paid.metadata, choice: 'withhold', revenue: 0, dividendPerShare: 0 },
        undoPatch: []
    }
}

function phaseChange(id: string, fromPhaseId: string): AdvancePhase {
    return {
        ...system,
        id,
        type: 'AdvancePhase',
        undoPatch: [{ op: 'replace', path: '/phaseId', value: fromPhaseId }]
    }
}

function stockRoundEnd(marketMoves: StockMarketMove[]): CompleteStockRound {
    return {
        ...system,
        id: 'complete',
        type: 'CompleteStockRound',
        metadata: { nextPlayerOrder: ['alex'], marketMoves }
    }
}

function finishStockTurn(
    id: string,
    playerId: string,
    source: ActionSource,
    passed: boolean
): FinishStockTurn {
    return {
        id,
        gameId: 'history',
        source,
        playerId,
        type: 'FinishStockTurn',
        metadata: { passed },
        undoPatch: []
    }
}

function automaticPurchase(): BuyShares {
    const buyer = { kind: 'player' as const, playerId: 'alex' }
    return {
        ...system,
        id: 'buy',
        playerId: 'alex',
        type: 'BuyShares',
        buyer,
        certificateId: 'R:share:3',
        expectedPrice: 100,
        metadata: {
            certificateId: 'R:share:3',
            companyId: 'R',
            shares: 1,
            buyer,
            seller: { kind: 'bank' },
            price: 100,
            payments: []
        }
    }
}

const entryIds = (actions: readonly GameAction[], state = historyStateFixture()) =>
    historyRounds(actions, state).flatMap((round) => round.entries.map((entry) => entry.id))

it('gives a round every phase it was played in, the phases it changed to included', () => {
    const rounds = historyRounds(
        [trainlessRun(), phaseChange('to-3', '2'), phaseChange('to-4', '3')],
        operatingState('4')
    )
    expect(rounds.map(({ label, phases }) => ({ label, phases }))).toEqual([
        { label: 'OR 1.1', phases: ['2', '3', '4'] }
    ])
})

it('lists a company’s turn that ran no trains and paid nothing', () => {
    expect(entryIds([trainlessRun(), noPayout()], operatingState('3'))).toEqual(['earnings', 'run'])
})

it('keeps the game’s end in the title’s round it followed', () => {
    const end: EndGame = { ...system, id: 'end', type: 'EndGame' }
    const rounds = historyRounds(
        [
            { ...mergerRoundStart('mr-start'), undoPatch: [] },
            { ...mergerRoundEnd('mr-end'), undoPatch: [] },
            end
        ],
        historyStateFixture(),
        undefined,
        undefined,
        undefined,
        {
            isEvent: (action) => action.type === 'EndMergerRound',
            rounds: [{ ...MergerRound, inProgress: () => false }]
        }
    )
    expect(rounds.map(({ label, entries }) => [label, entries.map((entry) => entry.id)])).toEqual([
        ['MR 1.1', ['end', 'mr-end']]
    ])
})

it('lists a stock round’s end only when a company’s price moved', () => {
    const unchanged = { companyId: 'R', fromMarketSpaceId: '0:1', toMarketSpaceId: '0:1' }
    const moved = { companyId: 'S', fromMarketSpaceId: '0:1', toMarketSpaceId: '0:2' }
    expect(entryIds([stockRoundEnd([unchanged])])).toEqual([])
    expect(entryIds([stockRoundEnd([unchanged, moved])])).toEqual(['complete'])
})

describe('a standing stock instruction in the history', () => {
    const declared = { ...setInstruction('history', 'blake', { kind: 'pass' }), undoPatch: [] }

    it('is left out, and the pass it made is listed with the other passes as an ordinary pass', () => {
        const automaticPass = finishStockTurn('blake-passes', 'blake', ActionSource.System, true)
        const pass = finishStockTurn('alex-passes', 'alex', ActionSource.User, true)
        const actions = [declared, automaticPass, pass]
        const rounds = historyRounds(actions, historyStateFixture())
        expect(rounds.flatMap((round) => round.entries.map((entry) => entry.id))).toEqual([
            'alex-passes',
            'blake-passes'
        ])
        expect(
            rounds.flatMap((round) => historyGroups(round.entries, false)).map(({ kind }) => kind)
        ).toEqual(['passes'])
        expect(
            JSON.stringify(historyDescription(automaticPass, historyStateFixture(), TestMarket))
        ).not.toMatch(/automatic|instruction/i)
    })

    it('lists the purchase it made like a purchase made by hand', () => {
        const purchase = automaticPurchase()
        const finish = finishStockTurn('finish', 'alex', ActionSource.System, false)
        expect(entryIds([declared, purchase, finish])).toEqual(['finish', 'buy'])
        const description = historyDescription(purchase, historyStateFixture(), TestMarket)
        expect(description.text).toBe('Bought 1 R for $100')
        expect(JSON.stringify(description)).not.toMatch(/automatic|instruction/i)
    })
})

import { expect, it } from 'vitest'
import { ActionSource, proveCommutation, type GameAction } from '@tabletop/common'
import {
    cashOwnedBy,
    evaluatePrivateExchange,
    getCompany,
    nextOperatingCompany,
    type EighteenXXState
} from '@tabletop/18xx'
import { exampleGame, type ScenarioPosition } from '@tabletop/18xx/scenarios'
import { Shikoku1889PrivateRules, Shikoku1889StockRules } from './index.js'
import { Shikoku1889Scenarios } from './scenarios/index.js'

// Alex owns Dôgo Railway in each position, and IR:share:5 is in Iyo’s IPO.
const example = (position: ScenarioPosition) => exampleGame(Shikoku1889Scenarios, position)

function action(state: EighteenXXState, type: string, fields: object = {}): GameAction {
    return {
        id: `${type}:${state.actionCount}`,
        gameId: state.gameId,
        source: ActionSource.User,
        type,
        playerId: state.activePlayerIds[0],
        ...fields
    }
}

it('reconciles a Dôgo exchange racing a stock pass, but not one that takes the operator’s presidency', () => {
    const racing = (
        { game, engine, state }: ReturnType<typeof example>,
        type: string,
        fields: object = {}
    ) => {
        const recorded = engine.executeCanonicalAction({
            game,
            state,
            action: { ...action(state, type, fields), index: state.actionCount }
        })
        return proveCommutation({
            engine,
            apiActions: Shikoku1889Scenarios.runtime.apiActions,
            game,
            state: recorded.updatedState,
            raced: recorded.processedActions,
            late: action(state, 'ExchangePrivateOutOfTurn', {
                playerId: 'alex',
                privateCompanyId: 'DR',
                certificateId: 'IR:share:5',
                outOfTurn: true,
                sequenced: true,
                index: state.actionCount
            })
        })
    }
    const stock = example('privates')
    const passed = stock.engine.executeCanonicalAction({
        game: stock.game,
        state: stock.state,
        action: action(stock.state, 'FinishStockTurn')
    }).updatedState
    expect(racing({ ...stock, state: passed }, 'FinishStockTurn')).toEqual({ kind: 'commutes' })
    const operating = example('powers')
    expect(
        racing(operating, 'FinishTrack', { companyId: nextOperatingCompany(operating.state) })
    ).toMatchObject({ kind: 'invalid', reason: 'Player blair is not an active player' })
})

it('exchanges Dôgo only for an Iyo IPO share, even before Iyo starts', () => {
    const { state } = example('privates')
    getCompany(state, 'IR').started = false
    for (const item of state.certificates)
        if (['IR:president', 'IR:share:1'].includes(item.id)) item.owner = { kind: 'bank' }
    state.certificates.find((item) => item.id === 'IR:share:6')!.poolId = 'open-market'
    expect(Shikoku1889PrivateRules.exchangeTerms(state, 'DR')?.certificateIds).toEqual([
        'IR:share:5',
        'IR:share:7',
        'IR:share:8'
    ])
    const request = { playerId: 'alex', privateCompanyId: 'DR', certificateId: 'IR:share:5' }
    expect(
        evaluatePrivateExchange(state, request, Shikoku1889PrivateRules, Shikoku1889StockRules)
            .reason
    ).toBeUndefined()
})

it('floats Iyo through a Dôgo exchange and capitalizes it once', () => {
    const { game, engine, state } = example('privates')
    Object.assign(getCompany(state, 'IR'), { funded: false, floated: false, operated: false })
    for (const item of state.certificates)
        if (['IR:share:3', 'IR:share:4'].includes(item.id)) {
            item.owner = { kind: 'bank' }
            item.poolId = 'initial-offering'
        }
    const Iyo = { kind: 'company', companyId: 'IR' } as const
    state.cash.find(
        (entry) => entry.owner.kind === 'company' && entry.owner.companyId === 'IR'
    )!.amount = 0
    const result = engine.executeCanonicalAction({
        game,
        state,
        action: action(state, 'ExchangePrivate', {
            privateCompanyId: 'DR',
            certificateId: 'IR:share:5'
        })
    })
    expect(result.processedActions.map((item) => item.type)).toEqual([
        'ExchangePrivate',
        'FloatCompany'
    ])
    expect(getCompany(result.updatedState, 'IR')).toMatchObject({ funded: true, floated: true })
    expect(cashOwnedBy(result.updatedState, Iyo)).toBe(700)
})

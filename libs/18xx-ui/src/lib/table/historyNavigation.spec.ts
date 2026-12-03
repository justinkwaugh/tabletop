import { describe, expect, it } from 'vitest'
import { ActionSource, CALL_GAME_ACTION_TYPE, type GameAction } from '@tabletop/common'
import type { FinishStockTurn, FinishOperatingTurn, SetStockInstruction } from '@tabletop/18xx'
import {
    isHistoryBookkeeping,
    shouldContinueHistoryStep,
    stopsBeforeOwnMove
} from './historyNavigation.js'

it('skips turn completion while retaining a player pass as a history stop', () => {
    const finish: FinishStockTurn = {
        id: 'finish',
        gameId: 'game',
        playerId: 'alex',
        source: ActionSource.User,
        type: 'FinishStockTurn',
        metadata: { passed: false }
    }
    expect(isHistoryBookkeeping(finish)).toBe(true)
    const pass: FinishStockTurn = { ...finish, metadata: { passed: true } }
    expect(isHistoryBookkeeping(pass)).toBe(false)
    const operating: FinishOperatingTurn = {
        id: 'operating',
        gameId: 'game',
        playerId: 'alex',
        source: ActionSource.User,
        type: 'FinishOperatingTurn',
        companyId: 'G'
    }
    expect(isHistoryBookkeeping(operating)).toBe(true)
    const instruction: SetStockInstruction = {
        id: 'instruction',
        gameId: 'game',
        playerId: 'alex',
        source: ActionSource.User,
        type: 'SetStockInstruction',
        outOfTurn: true,
        supersedable: true,
        instruction: { kind: 'pass' }
    }
    expect(isHistoryBookkeeping(instruction)).toBe(true)
})

it('steps onto automatic passes and purchases like hand-taken ones', () => {
    const automaticPass = {
        id: 'auto-pass',
        gameId: 'g',
        type: 'FinishStockTurn',
        source: ActionSource.System,
        playerId: 'p',
        metadata: { passed: true }
    }
    const automaticBuy = {
        id: 'auto-buy',
        gameId: 'g',
        type: 'BuyShares',
        source: ActionSource.System,
        playerId: 'p',
        buyer: { kind: 'player', playerId: 'p' },
        certificateId: 'c',
        expectedPrice: 10
    }
    const floated = {
        id: 'float',
        gameId: 'g',
        type: 'FloatCompany',
        source: ActionSource.System,
        companyId: 'R'
    }
    expect(shouldContinueHistoryStep(automaticPass)).toBe(false)
    expect(shouldContinueHistoryStep(automaticBuy)).toBe(false)
    expect(shouldContinueHistoryStep(floated)).toBe(true)
    expect(
        shouldContinueHistoryStep({
            id: 'call',
            gameId: 'g',
            type: CALL_GAME_ACTION_TYPE,
            source: ActionSource.System
        })
    ).toBe(false)
})

describe('stopping before the viewer’s own move', () => {
    const stockTurn = (playerId: string, passed: boolean): GameAction => ({
        id: `${playerId}-${passed ? 'pass' : 'end'}`,
        gameId: 'g',
        type: 'FinishStockTurn',
        source: ActionSource.User,
        playerId,
        ...{ metadata: { passed } }
    })
    const declaration: GameAction = {
        id: 'declaration',
        gameId: 'g',
        type: 'SetStockInstruction',
        source: ActionSource.User,
        playerId: 'blair',
        outOfTurn: true,
        ...{ supersedable: true, instruction: { kind: 'pass' } }
    }
    const instructionStopped: GameAction = {
        id: 'stopped',
        gameId: 'g',
        type: 'StopStockInstruction',
        source: ActionSource.System,
        playerId: 'blair',
        ...{ reason: { code: 'goal-met', companyId: 'PRR' } }
    }
    const mine = stockTurn('alex', true)
    const stopsBeforeMine = (...before: GameAction[]) =>
        stopsBeforeOwnMove([...before, mine], before.length, 'alex')

    it('stops where stepping skips another player’s End turn', () => {
        expect(stopsBeforeMine(stockTurn('blair', false))).toBe(true)
    })

    it('adds no stop where stepping already stops', () => {
        expect(stopsBeforeMine(stockTurn('blair', true))).toBe(false)
    })

    it('adds no stop for another player’s hidden instruction', () => {
        expect(stopsBeforeMine(declaration)).toBe(false)
        expect(stopsBeforeMine(stockTurn('casey', true), declaration)).toBe(false)
        expect(stopsBeforeMine(stockTurn('casey', true), instructionStopped)).toBe(false)
        expect(stopsBeforeMine(stockTurn('casey', false), declaration)).toBe(true)
        expect(stopsBeforeMine(stockTurn('casey', false), instructionStopped)).toBe(true)
    })
})

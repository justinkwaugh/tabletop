import { describe, expect, it } from 'vitest'
import { ActionSource, CALL_GAME_ACTION_TYPE, type GameAction } from '@tabletop/common'
import type {
    BuyShares,
    FinishOperatingTurn,
    FinishStockTurn,
    FloatCompany,
    PassConversion,
    SetStockInstruction,
    StopStockInstruction
} from '@tabletop/18xx'
import {
    isHistoryBookkeeping,
    shouldContinueHistoryStep,
    shownMoveIsOver,
    stopsHistoryBefore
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

it('steps onto each pass a merger autopass makes, like a hand-taken one', () => {
    const autopassed: PassConversion = {
        id: 'auto-merger',
        gameId: 'g',
        type: 'PassMerger',
        source: ActionSource.System,
        playerId: 'p',
        companyId: 'R',
        instructedBy: 'merger-autopass@12'
    }
    expect(shouldContinueHistoryStep(autopassed)).toBe(false)
    const { instructedBy: _instructedBy, ...followOn } = autopassed
    expect(shouldContinueHistoryStep(followOn)).toBe(true)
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

describe('stepping to before the viewer’s own move', () => {
    const base = { gameId: 'g', source: ActionSource.User } as const
    const finish = (playerId: string, passed: boolean): FinishStockTurn => ({
        ...base,
        id: `finish-${playerId}`,
        type: 'FinishStockTurn',
        playerId,
        metadata: { passed }
    })
    const declaration: SetStockInstruction = {
        ...base,
        id: 'declaration',
        playerId: 'blair',
        type: 'SetStockInstruction',
        outOfTurn: true,
        supersedable: true,
        instruction: { kind: 'pass' }
    }
    const instructionStopped = (playerId: string): StopStockInstruction => ({
        id: `stopped-${playerId}`,
        gameId: 'g',
        source: ActionSource.System,
        playerId,
        type: 'StopStockInstruction',
        reason: { code: 'goal-met', companyId: 'PRR' }
    })
    const automaticBuy: BuyShares = {
        id: 'buy',
        gameId: 'g',
        source: ActionSource.System,
        playerId: 'alex',
        type: 'BuyShares',
        buyer: { kind: 'player', playerId: 'alex' },
        certificateId: 'c',
        expectedPrice: 10
    }
    const floated: FloatCompany = {
        id: 'float',
        gameId: 'g',
        source: ActionSource.System,
        playerId: 'alex',
        type: 'FloatCompany',
        companyId: 'PRR'
    }
    const mine = finish('alex', true)

    /** Where stepping stops, as the count of Actions shown, leaving out the beginning. */
    function stops(actions: GameAction[], playerId = 'alex') {
        return actions.flatMap((action, position) => {
            const next = position + 1
            if (next === actions.length) return []
            const stopsThere =
                stopsHistoryBefore(actions, next, playerId) ??
                !shouldContinueHistoryStep(action, actions[next])
            return stopsThere ? [next] : []
        })
    }

    it('stops after another player’s End turn', () => {
        expect(stops([finish('blair', false), mine])).toEqual([1])
    })

    it('stops once after another player’s pass, whatever hidden Actions follow it', () => {
        expect(stops([finish('casey', true), mine])).toEqual([1])
        expect(stops([finish('casey', true), declaration, mine])).toEqual([2])
        expect(stops([finish('casey', true), instructionStopped('blair'), mine])).toEqual([2])
        expect(stops([finish('casey', true), instructionStopped('alex'), mine])).toEqual([2])
        expect(
            stops([finish('casey', true), instructionStopped('blair'), declaration, mine])
        ).toEqual([3])
    })

    it('adds no stop for a declaration made before anything else', () => {
        expect(stops([declaration, mine])).toEqual([])
    })

    it('stops before finishing a turn whose automatic purchase floated a company', () => {
        expect(
            stops([automaticBuy, floated, instructionStopped('alex'), finish('alex', false)])
        ).toEqual([3])
    })

    it('keeps another player’s stops where they were', () => {
        expect(stops([finish('blair', false), mine], 'casey')).toEqual([])
        expect(stops([finish('casey', true), declaration, mine], 'casey')).toEqual([1])
    })

    it('knows when the move shown last is over', () => {
        const overAfter = (...before: GameAction[]) =>
            shownMoveIsOver([...before, mine], before.length, 'alex')
        expect(overAfter(finish('blair', false))).toBe(true)
        expect(overAfter(finish('blair', false), declaration)).toBe(true)
        expect(overAfter(finish('blair', true))).toBe(false)
        expect(overAfter(finish('blair', true), declaration)).toBe(false)
        expect(shownMoveIsOver([finish('blair', false), mine], 1, 'casey')).toBe(false)
    })
})

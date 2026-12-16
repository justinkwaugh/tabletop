import { describe, expect, it } from 'vitest'
import { assertExists, latestPlayerUndoTarget, type GameAction } from '@tabletop/common'
import {
    activeConversionRound,
    declaredMergerAutopassFor,
    isMergerAutopassPass,
    placeStockMarker,
    sharesOwned,
    threatenedDecisionWaits,
    treasuryPoolId,
    type EighteenXXState,
    type MergerAutopassDecision
} from '@tabletop/18xx'
import { playExample, type ExamplePlay } from '@tabletop/18xx/scenarios'
import { EighteenSeventeenScenarios } from './scenarios/index.js'
import { passUntil } from '../test/passTurns.js'
import { EighteenSeventeenConversionRounds } from './index.js'
import type { EighteenSeventeenState } from './state.js'

type Play = ExamplePlay<EighteenSeventeenState>

const summarize = (actions: readonly GameAction[]) =>
    actions.map((action) => `${action.source}:${action.type}:${action.playerId}`)

// BA (blair, 5 shares) and PLE (alex, 2 shares) finish their first operating turns without
// running; the merger round then offers BA before PLE, and the acquisition round PLE first.
function construction(prepare: (state: EighteenXXState) => void = () => {}): Play {
    return playExample(EighteenSeventeenScenarios, 'construction', 3, prepare)
}

function autopass(play: Play, playerId: string, passing = true) {
    play.act('SetMergerAutopass', { outOfTurn: true, supersedable: true, passing }, playerId)
}

function choose(play: Play, playerId: string, decisions: MergerAutopassDecision[]) {
    play.act(
        'SetMergerAutopass',
        { outOfTurn: true, supersedable: true, passing: true, decisions },
        playerId
    )
}

/** The actions processed since `from`, as source, type and player. */
function since(play: Play, from: number) {
    return summarize(play.processed.slice(from))
}

describe('a merger autopass of every decision, as declared before choices', () => {
    it('passes each of the player’s decisions until the acquisition round ends', () => {
        const play = construction()
        autopass(play, 'alex')
        passUntil(play, (state) => state.machineState === 'MergerRound')
        expect(EighteenSeventeenConversionRounds.companyId(play.state)).toBe('BA')
        const before = play.processed.length
        play.act('PassMerger', { companyId: 'BA' })
        const passes = play.processed.slice(before)
        const alexPass = passes.find((action) => action.playerId === 'alex')
        expect(alexPass).toMatchObject({ type: 'PassMerger', companyId: 'PLE', source: 'system' })
        expect(alexPass?.instructedBy).toMatch(/^merger-autopass@\d+$/)
        // The acquisition round offers PLE to its president first; the autopass keeps it.
        expect(passes.map((action) => action.type)).toContain('DeclineOffer')
        expect(play.state.machineState).toBe('AcquisitionRound')
        expect(play.state.activePlayerIds).toEqual(['blair'])
        expect(declaredMergerAutopassFor(play.state, 'alex')).toEqual({ playerId: 'alex' })
        play.act('DeclineOffer', { companyId: 'BA' })
        expect(play.state.acquisitionRound?.completed).toBe(true)
        expect(declaredMergerAutopassFor(play.state, 'alex')).toBeUndefined()
        expect(play.state.mergerAutopasses).toBeUndefined()
    })

    it('passes at once when the player declares it on their own decision', () => {
        const play = construction()
        passUntil(play, (state) => state.machineState === 'MergerRound')
        play.act('PassMerger', { companyId: 'BA' })
        expect(play.state.activePlayerIds).toEqual(['alex'])
        const before = play.processed.length
        autopass(play, 'alex')
        expect(since(play, before).slice(0, 2)).toEqual([
            'user:SetMergerAutopass:alex',
            'system:PassMerger:alex'
        ])
    })

    it('bids in no acquisition auction', () => {
        const play = construction((state) => placeStockMarker(state.stockMarket, 'PLE', '0:3'))
        autopass(play, 'blair')
        passUntil(play, (state) => state.machineState === 'AcquisitionBidding')
        // PLE is in the acquisition zone; blair, its only possible buyer, passes on it.
        const passed = play.processed.find(
            (action) => action.type === 'PassOnCompany' && action.playerId === 'blair'
        )
        expect(passed?.instructedBy).toMatch(/^merger-autopass@\d+$/)
    })

    it('can be cancelled before it acts', () => {
        const play = construction()
        autopass(play, 'alex')
        autopass(play, 'alex', false)
        expect(play.state.mergerAutopasses).toBeUndefined()
        passUntil(play, (state) => state.machineState === 'MergerRound')
        play.act('PassMerger', { companyId: 'BA' })
        expect(play.state.activePlayerIds).toEqual(['alex'])
        expect(EighteenSeventeenConversionRounds.companyId(play.state)).toBe('PLE')
    })

    it('stops instead of passing on shares when a later trader could take the presidency', () => {
        const play = construction()
        passUntil(play, (state) => state.machineState === 'MergerRound')
        play.act('PassMerger', { companyId: 'BA' })
        play.act('ConvertCompany', { companyId: 'PLE' })
        expect(play.state.machineState).toBe('TradingConvertedShares')
        expect(activeConversionRound(play.state)?.conversion?.traderIds[0]).toBe('alex')
        // Blair takes two of PLE's new treasury shares, one short of alex's presidency.
        const state = structuredClone(play.state)
        for (const certificate of state.certificates
            .filter((certificate) => certificate.poolId === treasuryPoolId('PLE'))
            .slice(0, 2)) {
            certificate.owner = { kind: 'player', playerId: 'blair' }
            delete certificate.poolId
        }
        play.replaceState(state)
        expect(sharesOwned(play.state, 'PLE', { kind: 'player', playerId: 'blair' })).toBe(2)
        autopass(play, 'alex')
        expect(declaredMergerAutopassFor(play.state, 'alex')?.stopReason).toEqual({
            code: 'presidency-threatened',
            companyId: 'PLE',
            playerId: 'blair'
        })
        expect(play.valid('alex')).toContain('BuyConvertedShare')
        const reason = declaredMergerAutopassFor(play.state, 'alex')?.stopReason
        assertExists(reason, 'The autopass stopped')
        // Turned back on now, it would stop again at once.
        expect(threatenedDecisionWaits(play.state, 'alex', reason)).toBe(true)
        play.act('PassConvertedShares', { companyId: 'PLE' })
        expect(threatenedDecisionWaits(play.state, 'alex', reason)).toBe(false)
    })

    it('passes on shares when no later trader could take the presidency', () => {
        const play = construction()
        passUntil(play, (state) => state.machineState === 'MergerRound')
        play.act('PassMerger', { companyId: 'BA' })
        play.act('ConvertCompany', { companyId: 'PLE' })
        const before = play.processed.length
        autopass(play, 'alex')
        expect(since(play, before)[1]).toBe('system:PassConvertedShares:alex')
        expect(isMergerAutopassPass(play.processed[before + 1])).toBe(true)
        expect(isMergerAutopassPass(play.processed[before])).toBe(false)
    })
})

describe('Undo of a pass a merger autopass made', () => {
    it('hands the decision back with the autopass stopped', () => {
        const play = construction()
        autopass(play, 'alex')
        passUntil(play, (state) => state.machineState === 'MergerRound')
        play.act('PassMerger', { companyId: 'BA' })
        const actions = [...play.processed]
        const target = latestPlayerUndoTarget(actions, 'alex')
        assertExists(target, 'Alex may undo the autopass')
        // The latest decision it passed: keeping PLE off the market.
        expect(target).toMatchObject({ type: 'DeclineOffer', companyId: 'PLE', source: 'system' })
        const { engine, game } = play
        let state = play.state
        for (const action of actions.slice(actions.indexOf(target)).toReversed())
            state = engine.undoProcessedAction({ state, action })
        const recorded: GameAction[] = []
        for (const action of engine.actionsAfterUndo({
            undone: target,
            state,
            game,
            reapplied: []
        })) {
            const result = engine.executeCanonicalAction({ game, state, action })
            recorded.push(...result.processedActions)
            state = result.updatedState
        }
        expect(summarize(recorded)).toEqual(['system:StopMergerAutopass:alex'])
        expect(state.machineState).toBe('AcquisitionRound')
        expect(state.activePlayerIds).toEqual(['alex'])
        expect(declaredMergerAutopassFor(state, 'alex')?.stopReason).toEqual({
            code: 'undone',
            decision: { kind: 'sale', companyId: 'PLE' }
        })
    })
})

/** Undoes `target` as the host does, returning what follows and the state after. */
function undo(play: Play, target: GameAction) {
    const actions = [...play.processed]
    const { engine, game } = play
    let state = play.state
    for (const action of actions.slice(actions.indexOf(target)).toReversed())
        state = engine.undoProcessedAction({ state, action })
    const recorded: GameAction[] = []
    for (const action of engine.actionsAfterUndo({ undone: target, state, game, reapplied: [] })) {
        const result = engine.executeCanonicalAction({ game, state, action })
        recorded.push(...result.processedActions)
        state = result.updatedState
    }
    return { recorded, state }
}

describe('a merger autopass of chosen decisions', () => {
    it('passes a chosen company’s merger turn and leaves its sale to the player', () => {
        const play = construction()
        choose(play, 'alex', [{ kind: 'merger', companyId: 'PLE' }])
        passUntil(play, (state) => state.machineState === 'MergerRound')
        play.act('PassMerger', { companyId: 'BA' })
        expect(
            play.processed.find(
                (action) => action.type === 'PassMerger' && action.playerId === 'alex'
            )
        ).toMatchObject({ companyId: 'PLE', source: 'system' })
        expect(play.state.machineState).toBe('AcquisitionRound')
        expect(play.state.activePlayerIds).toEqual(['alex'])
        expect(play.valid('alex')).toContain('OfferCompany')
    })

    it('keeps a chosen company off the market and leaves its merger turn to the player', () => {
        const play = construction()
        choose(play, 'alex', [{ kind: 'sale', companyId: 'PLE' }])
        passUntil(play, (state) => state.machineState === 'MergerRound')
        play.act('PassMerger', { companyId: 'BA' })
        expect(play.state.activePlayerIds).toEqual(['alex'])
        expect(EighteenSeventeenConversionRounds.companyId(play.state)).toBe('PLE')
        play.act('PassMerger', { companyId: 'PLE' })
        expect(play.processed.find((action) => action.type === 'DeclineOffer')).toMatchObject({
            companyId: 'PLE',
            playerId: 'alex',
            source: 'system'
        })
        expect(play.state.activePlayerIds).toEqual(['blair'])
    })

    it('bids in no auction only when bids are chosen', () => {
        const zone = (state: EighteenXXState) => placeStockMarker(state.stockMarket, 'PLE', '0:3')
        const bidding = construction(zone)
        choose(bidding, 'blair', [{ kind: 'bids' }])
        passUntil(bidding, (state) => state.machineState === 'AcquisitionBidding')
        expect(
            bidding.processed.find(
                (action) => action.type === 'PassOnCompany' && action.playerId === 'blair'
            )?.instructedBy
        ).toMatch(/^merger-autopass@\d+$/)

        const play = construction(zone)
        choose(play, 'blair', [{ kind: 'sale', companyId: 'BA' }])
        passUntil(play, (state) => state.machineState === 'AcquisitionBidding')
        expect(play.state.activePlayerIds).toEqual(['blair'])
        expect(play.valid('blair')).toContain('PassOnCompany')
    })

    it('passes on converted shares only when trades are chosen', () => {
        const play = construction()
        passUntil(play, (state) => state.machineState === 'MergerRound')
        play.act('PassMerger', { companyId: 'BA' })
        play.act('ConvertCompany', { companyId: 'PLE' })
        choose(play, 'alex', [{ kind: 'sale', companyId: 'PLE' }])
        expect(play.state.machineState).toBe('TradingConvertedShares')
        expect(play.state.activePlayerIds).toEqual(['alex'])
        const before = play.processed.length
        choose(play, 'alex', [{ kind: 'trades' }])
        expect(since(play, before)[1]).toBe('system:PassConvertedShares:alex')
    })

    it('stops passing trades alone when a later trader could take the presidency', () => {
        const play = construction()
        passUntil(play, (state) => state.machineState === 'MergerRound')
        play.act('PassMerger', { companyId: 'BA' })
        play.act('ConvertCompany', { companyId: 'PLE' })
        const state = structuredClone(play.state)
        for (const certificate of state.certificates
            .filter((certificate) => certificate.poolId === treasuryPoolId('PLE'))
            .slice(0, 2)) {
            certificate.owner = { kind: 'player', playerId: 'blair' }
            delete certificate.poolId
        }
        play.replaceState(state)
        choose(play, 'alex', [{ kind: 'trades' }, { kind: 'sale', companyId: 'PLE' }])
        expect(declaredMergerAutopassFor(play.state, 'alex')).toEqual({
            playerId: 'alex',
            decisions: [{ kind: 'sale', companyId: 'PLE' }],
            stopReason: { code: 'presidency-threatened', companyId: 'PLE', playerId: 'blair' }
        })
        expect(play.state.activePlayerIds).toEqual(['alex'])
        play.act('PassConvertedShares', { companyId: 'PLE' })
        passUntil(play, (state) => state.machineState === 'AcquisitionRound')
        expect(play.processed.find((action) => action.type === 'DeclineOffer')).toMatchObject({
            companyId: 'PLE',
            playerId: 'alex',
            source: 'system'
        })
    })

    it('hands back only the decision whose pass Undo took back', () => {
        const play = construction()
        choose(play, 'alex', [
            { kind: 'merger', companyId: 'PLE' },
            { kind: 'sale', companyId: 'PLE' }
        ])
        passUntil(play, (state) => state.machineState === 'MergerRound')
        play.act('PassMerger', { companyId: 'BA' })
        const target = latestPlayerUndoTarget([...play.processed], 'alex')
        expect(target).toMatchObject({ type: 'DeclineOffer', companyId: 'PLE', source: 'system' })
        assertExists(target, 'Alex may undo the autopass')
        const { recorded, state } = undo(play, target)
        expect(summarize(recorded)).toEqual(['system:StopMergerAutopass:alex'])
        expect(state.activePlayerIds).toEqual(['alex'])
        expect(declaredMergerAutopassFor(state, 'alex')).toEqual({
            playerId: 'alex',
            decisions: [{ kind: 'merger', companyId: 'PLE' }],
            stopReason: { code: 'undone', decision: { kind: 'sale', companyId: 'PLE' } }
        })
    })

    it('chooses only companies the player presides, and at least one decision', () => {
        const play = construction()
        expect(() => choose(play, 'alex', [{ kind: 'merger', companyId: 'BA' }])).toThrow()
        expect(() => choose(play, 'alex', [])).toThrow()
        expect(() =>
            play.act(
                'SetMergerAutopass',
                {
                    outOfTurn: true,
                    supersedable: true,
                    passing: false,
                    decisions: [{ kind: 'bids' }]
                },
                'alex'
            )
        ).toThrow()
        expect(play.state.mergerAutopasses).toBeUndefined()
    })
})

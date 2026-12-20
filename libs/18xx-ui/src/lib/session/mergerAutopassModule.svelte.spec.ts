import { describe, expect, it } from 'vitest'
import type { GameAction } from '@tabletop/common'
import { TestCompanyId, TestPlayerId, minimalPlayState } from '@tabletop/18xx/testing'
import {
    createOrdinaryShareCertificates,
    isSetMergerAutopass,
    type MergerAutopass
} from '@tabletop/18xx'
import { MergerAutopassModule } from './mergerAutopassModule.svelte.js'
import type { SizedCompanyModuleSession } from './sizedCompanyModules.svelte.js'
import { testSession } from './moduleTestSession.js'

const merger = { kind: 'merger', companyId: TestCompanyId } as const
const sale = { kind: 'sale', companyId: TestCompanyId } as const

const mergerRound = {
    set: 1,
    round: 1,
    companyIds: [],
    closingZones: [],
    convertedIds: [],
    completed: false
}

function autopassModule(declared?: MergerAutopass, { inMergerRound = true } = {}) {
    const alex = { owner: { kind: 'player', playerId: TestPlayerId } } as const
    const state = {
        ...minimalPlayState(),
        companies: [{ id: TestCompanyId, kind: 'major', started: true }],
        certificates: createOrdinaryShareCertificates(TestCompanyId, [alex], alex),
        ...(inMergerRound && { mergerRound })
    }
    const { session, applied } = testSession(
        { ...state, ...(declared && { mergerAutopasses: [declared] }) },
        undefined,
        ['SetMergerAutopass'],
        { supersedes: declared && 'declared' }
    )
    const module = new MergerAutopassModule(session as unknown as SizedCompanyModuleSession, () => [
        TestCompanyId
    ])
    return { module, applied }
}

function declaredDecisions(applied: readonly GameAction[]) {
    const [action] = applied
    if (!action || !isSetMergerAutopass(action)) throw new Error('Declared nothing')
    return action
}

describe('MergerAutopassModule', () => {
    it('shows its rows only during the merger and acquisition rounds', () => {
        expect(autopassModule().module.shown).toBe(true)
        const declared = { playerId: TestPlayerId, decisions: [merger] }
        expect(autopassModule(declared, { inMergerRound: false }).module.shown).toBe(false)
        expect(autopassModule(undefined, { inMergerRound: false }).module.shown).toBe(false)
    })

    it('offers the companies the player presides', () => {
        expect(autopassModule().module.companyIds).toEqual([TestCompanyId])
    })

    it('declares a chosen decision alongside those already chosen', async () => {
        const { module, applied } = autopassModule({ playerId: TestPlayerId, decisions: [merger] })
        expect(module.passes(merger)).toBe(true)
        expect(module.rowOn('sales')).toBe(false)
        await module.toggle({ kind: 'bids' })
        expect(declaredDecisions(applied)).toMatchObject({
            passing: true,
            decisions: [merger, { kind: 'bids' }]
        })
    })

    it('cancels when the last decision is turned off', async () => {
        const { module, applied } = autopassModule({ playerId: TestPlayerId, decisions: [sale] })
        await module.toggle(sale)
        const declared = declaredDecisions(applied)
        expect(declared.passing).toBe(false)
        expect(declared.decisions).toBeUndefined()
    })

    it('shows an autopass declared before choices as every decision', async () => {
        const { module, applied } = autopassModule({ playerId: TestPlayerId })
        expect(module.rowOn('mergers') && module.rowOn('sales')).toBe(true)
        await module.toggle({ kind: 'trades' })
        expect(declaredDecisions(applied).decisions).toEqual([merger, sale, { kind: 'bids' }])
    })

    it('resumes the decision a stop handed back in its row', async () => {
        const { module, applied } = autopassModule({
            playerId: TestPlayerId,
            decisions: [merger],
            stopReason: { code: 'undone', decision: sale }
        })
        expect(module.stoppedRow).toBe('sales')
        expect(module.canResume).toBe(true)
        await module.resume()
        expect(declaredDecisions(applied).decisions).toEqual([merger, sale])
    })

    it('leaves out a chosen company the player no longer presides', async () => {
        const { module, applied } = autopassModule({
            playerId: TestPlayerId,
            decisions: [{ kind: 'sale', companyId: 'gone' }, merger]
        })
        await module.toggle({ kind: 'bids' })
        expect(declaredDecisions(applied).decisions).toEqual([merger, { kind: 'bids' }])
    })

    it('resumes every decision of a stopped autopass declared before choices', async () => {
        for (const stopReason of [
            { code: 'undone' } as const,
            { code: 'presidency-threatened', companyId: 'X', playerId: 'blair' } as const
        ]) {
            const { module, applied } = autopassModule({ playerId: TestPlayerId, stopReason })
            expect(module.rowOn('mergers')).toBe(false)
            expect(module.stoppedRow).toBe('mergers')
            expect(module.canResume).toBe(true)
            await module.resume()
            expect(declaredDecisions(applied).decisions).toEqual([
                merger,
                { kind: 'trades' },
                sale,
                { kind: 'bids' }
            ])
        }
    })
})

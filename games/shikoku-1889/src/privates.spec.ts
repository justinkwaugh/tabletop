import { expect, it } from 'vitest'
import { placeReference } from '@tabletop/18xx'
import { exampleGame } from '@tabletop/18xx/scenarios'
import { Shikoku1889PrivateRules, Shikoku1889TransferRules } from './index.js'
import { Shikoku1889Privates } from './privates.js'
import { Shikoku1889Scenarios } from './scenarios/index.js'

it('names every blocked place in the private’s description', () => {
    for (const company of Shikoku1889Privates)
        for (const locationId of company.blocks?.locationIds ?? [])
            expect(company.description, company.id).toContain(placeReference(locationId))
})

it('sells a player’s private to a railway only in phases 3 and 4, for half to double face value', () => {
    // Alex owns Ehime Railroad, face value ¥40.
    const { state } = exampleGame(Shikoku1889Scenarios, 'powers')
    const ehime = { kind: 'private', privateCompanyId: 'ER' } as const
    const range = (phaseId: string) =>
        Shikoku1889TransferRules.priceRange({ ...state, phaseId }, 'IR', ehime)
    expect(range('2')).toBeUndefined()
    expect(range('3')).toEqual({ minimum: 20, maximum: 80 })
    expect(range('4')).toEqual({ minimum: 20, maximum: 80 })
    expect(range('5')).toBeUndefined()
    state.certificates.find((item) => item.companyId === 'ER')!.owner = {
        kind: 'company',
        companyId: 'AR'
    }
    expect(range('3')).toBeUndefined()
})

it('closes the privates at phase 5 but keeps a player’s Uno-Takamatsu Ferry open at ¥50', () => {
    const { state } = exampleGame(Shikoku1889Scenarios, 'private-events')
    state.phaseId = '5'
    expect(Shikoku1889PrivateRules.phaseEffects(state)).toEqual([
        { kind: 'close', privateCompanyId: 'MF' },
        { kind: 'close', privateCompanyId: 'ER' },
        { kind: 'close', privateCompanyId: 'DR' },
        { kind: 'income', privateCompanyId: 'UTF', revenue: 50 },
        { kind: 'close', privateCompanyId: 'TE' },
        { kind: 'close', privateCompanyId: 'SRR' },
        { kind: 'close', privateCompanyId: 'PR' }
    ])
    state.certificates.find((item) => item.companyId === 'UTF')!.owner = {
        kind: 'company',
        companyId: 'IR'
    }
    expect(Shikoku1889PrivateRules.phaseEffects(state)).toContainEqual({
        kind: 'close',
        privateCompanyId: 'UTF'
    })
})

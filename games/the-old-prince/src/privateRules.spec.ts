import { expect, it } from 'vitest'
import { assertExists, Prng } from '@tabletop/common'
import { liftedPrivateBlocks } from '@tabletop/18xx'
import { createTheOldPrinceOpening } from './openingAuction.js'
import { theOldPrinceRole } from './companies.js'
import { TheOldPrinceNames } from './names.js'
import { TheOldPrincePrivateRules, unionBankStartingCompanyIds } from './privateRules.js'
import { TheOldPrinceMap } from './map.js'
import { TheOldPrinceTrackRules } from './trackRules.js'

function opening() {
    const players = ['a', 'b', 'c'].map((playerId) => ({ playerId, color: 'blue' as const }))
    const { position, titleState } = createTheOldPrinceOpening({
        players,
        prng: new Prng({ seed: 1, invocations: 0 }),
        config: {}
    })
    return { ...position, ...titleState, players: [], phaseId: '2H' }
}
function moveShare(state: ReturnType<typeof opening>, companyId: string, toUnionBank: boolean) {
    const share = state.certificates.find(
        (item) =>
            item.companyId === companyId &&
            item.kind === 'share' &&
            (toUnionBank ? item.poolId === 'market' : item.owner.kind === 'company')
    )
    if (!share) throw new Error(`Missing a ${companyId} share to move`)
    share.owner = toUnionBank ? { kind: 'company', companyId: 'UB' } : { kind: 'bank' }
    share.poolId = toUnionBank ? undefined : 'market'
}

it('records the railway drawn for Union Bank and names it after the Mainline', () => {
    const state = opening()
    const mainline = theOldPrinceRole(state, 'mainline')
    const drawn = state.unionBankDrawnCompanyId
    assertExists(drawn, 'The opening records the drawn railway')
    const held = state.certificates
        .filter((item) => item.owner.kind === 'company' && item.owner.companyId === 'UB')
        .map((item) => item.companyId)
    expect(held.toSorted()).toEqual([mainline, drawn].toSorted())
    expect(TheOldPrincePrivateRules.description(state, 'UB')).toMatch(
        `**Includes one share each of ${TheOldPrinceNames.company(mainline)} and ${TheOldPrinceNames.company(drawn)}.**\n\n`
    )
})

it('keeps naming the starting pair after Union Bank buys or sells shares', () => {
    const state = opening()
    const mainline = theOldPrinceRole(state, 'mainline')
    const drawn = state.unionBankDrawnCompanyId
    assertExists(drawn, 'The opening records the drawn railway')
    const other = state.companies.find(
        (company) => company.kind === 'major' && ![mainline, drawn, 'PEIR'].includes(company.id)
    )?.id
    assertExists(other, 'A third railway exists')
    moveShare(state, other, true)
    moveShare(state, drawn, false)
    expect(unionBankStartingCompanyIds(state)).toEqual([mainline, drawn])
})

it('falls back to the railway Union Bank holds in games set up before the draw was recorded', () => {
    const { unionBankDrawnCompanyId: drawn, ...state } = opening()
    expect(unionBankStartingCompanyIds(state)).toEqual([theOldPrinceRole(state, 'mainline'), drawn])
})

it('lifts the Vernon River Bridge marker on N18 once the private closes', () => {
    const state = opening()
    const lifted = () =>
        liftedPrivateBlocks(TheOldPrinceMap.markedPrivateIds, TheOldPrincePrivateRules, state)
    expect(lifted()).not.toContain('VR')
    const bridge = state.companies.find((company) => company.id === 'VR')
    assertExists(bridge, 'The opening has the Vernon River Bridge')
    bridge.closed = true
    expect(lifted()).toContain('VR')
})

it('asks the Vernon River Bridge owner to consent to N18 construction until VR closes', () => {
    const state = opening()
    const certificate = state.certificates.find((item) => item.companyId === 'VR')
    assertExists(certificate, 'The opening has the Vernon River Bridge certificate')
    certificate.owner = { kind: 'player', playerId: 'a' }
    certificate.poolId = undefined
    const consent = (locationId: string) =>
        TheOldPrinceTrackRules.consentPlayerId?.(state, {
            companyId: theOldPrinceRole(state, 'mainline'),
            locationId,
            definitionId: '18xx:7',
            rotation: 0,
            nodeMapping: {}
        })
    expect(consent('N18')).toBe('a')
    expect(consent('M17')).toBeUndefined()
    const bridge = state.companies.find((company) => company.id === 'VR')
    assertExists(bridge, 'The opening has the Vernon River Bridge')
    bridge.closed = true
    expect(consent('N18')).toBeUndefined()
})

it('keeps tile 9 at K17 for the Schreiber and Burpee Construction owner', () => {
    const state = opening()
    expect(
        TheOldPrinceTrackRules.restriction?.(state, {
            companyId: theOldPrinceRole(state, 'mainline'),
            locationId: 'K17',
            definitionId: '18xx:9',
            rotation: 0,
            nodeMapping: {}
        })
    ).toContain('Schreiber')
})

it('leaves the shortline exchanges open for the whole stock turn, after its purchase too', () => {
    const state = opening()
    for (const privateCompanyId of ['MC', 'SB', 'VR'])
        expect(TheOldPrincePrivateRules.exchangeTerms(state, privateCompanyId)?.timing).toBe(
            'own-stock-turn'
        )
})

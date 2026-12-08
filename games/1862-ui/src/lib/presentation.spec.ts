import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import { MarketPoolId } from '@tabletop/1862'
import { Presentation1862 } from './presentation.js'

const scenario = new URL('../scenarios/phase-d-trains.json', import.meta.url)

it('lets a director draw routes, and runs a company in receivership for the most (§7.3, §7.8)', () => {
    const { state } = JSON.parse(readFileSync(scenario, 'utf8'))
    expect(Presentation1862.manualRoutes?.(state, 'WVR')).toBe(true)
    const director = state.certificates.find(
        (certificate: { companyId?: string; president?: boolean }) =>
            certificate.companyId === 'WVR' && certificate.president
    )
    Object.assign(director, { owner: { kind: 'bank' }, poolId: MarketPoolId })
    expect(Presentation1862.manualRoutes?.(state, 'WVR')).toBe(false)
})

it('offers the companies available now with room for a home (§3.2)', () => {
    const { state } = JSON.parse(
        readFileSync(new URL('../scenarios/stock-round.json', import.meta.url), 'utf8')
    )
    const unstarted = Presentation1862.unstartedCompanies
    const onOffer = (companyId: string) => unstarted?.onOffer(state, companyId)
    expect(['ESR', 'WNR'].map(onOffer)).toEqual([true, true])
    // Ely's only space is taken, and no upgrade adds one yet; the WVR arrives with phase B.
    expect(['EH', 'WVR'].map(onOffer)).toEqual([false, false])
    expect(unstarted?.home(state, 'ESR')).toEqual({ locationIds: ['F11'] })
})

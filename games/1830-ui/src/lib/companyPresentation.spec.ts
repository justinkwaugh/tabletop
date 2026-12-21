import { expect, it } from 'vitest'
import { playExample } from '@tabletop/18xx/scenarios'
import { EighteenThirtyScenarios } from '@tabletop/1830/scenarios'
import { EighteenThirtyCompanyNames } from './companyPresentation.js'

it('names every company in the game', () => {
    const { state } = playExample(EighteenThirtyScenarios, 'opening')
    const unnamed = state.companies.filter((company) => !EighteenThirtyCompanyNames[company.id])
    expect(unnamed.map((company) => company.id)).toEqual([])
})

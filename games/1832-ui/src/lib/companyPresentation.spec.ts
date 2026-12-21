import { expect, it } from 'vitest'
import { playExample } from '@tabletop/18xx/scenarios'
import { EighteenThirtyTwoScenarios } from '@tabletop/1832/scenarios'
import { EighteenThirtyTwoCompanyNames } from './companyPresentation.js'

it('names every company in the game', () => {
    const { state } = playExample(EighteenThirtyTwoScenarios, 'opening')
    const unnamed = state.companies.filter((company) => !EighteenThirtyTwoCompanyNames[company.id])
    expect(unnamed.map((company) => company.id)).toEqual([])
})

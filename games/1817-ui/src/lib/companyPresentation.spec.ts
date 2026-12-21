import { expect, it } from 'vitest'
import { playExample } from '@tabletop/18xx/scenarios'
import { EighteenSeventeenScenarios } from '@tabletop/1817/scenarios'
import { EighteenSeventeenCompanyNames } from './companyPresentation.js'

it('names every company in the game', () => {
    const { state } = playExample(EighteenSeventeenScenarios, 'opening')
    const unnamed = state.companies.filter((company) => !EighteenSeventeenCompanyNames[company.id])
    expect(unnamed.map((company) => company.id)).toEqual([])
})

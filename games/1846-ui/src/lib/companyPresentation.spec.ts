import { expect, it } from 'vitest'
import { playExample } from '@tabletop/18xx/scenarios'
import { Scenarios1846 } from '@tabletop/1846/scenarios'
import { CompanyNames1846 } from './companyPresentation.js'

it('names every company in the game', () => {
    const { state } = playExample(Scenarios1846, 'opening')
    const unnamed = state.companies.filter((company) => !CompanyNames1846[company.id])
    expect(unnamed.map((company) => company.id)).toEqual([])
})

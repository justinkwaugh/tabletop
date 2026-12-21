import { expect, it } from 'vitest'
import { playExample } from '@tabletop/18xx/scenarios'
import { TheOldPrinceScenarios } from '@tabletop/the-old-prince/scenarios'
import { TheOldPrinceCompanyNames } from './companyPresentation.js'

it('names every company', () => {
    const { state } = playExample(TheOldPrinceScenarios, 'opening')
    expect(
        state.companies.map((company) => company.id).filter((id) => !TheOldPrinceCompanyNames[id])
    ).toEqual([])
})

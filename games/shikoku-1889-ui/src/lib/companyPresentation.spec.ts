import { expect, it } from 'vitest'
import { Shikoku1889Majors, Shikoku1889Privates } from '@tabletop/shikoku-1889'
import { Shikoku1889CompanyNames } from './companyPresentation.js'

it('names every company', () => {
    const ids = [
        ...Object.keys(Shikoku1889Majors),
        ...Shikoku1889Privates.map((company) => company.id)
    ]
    expect(ids.filter((id) => !Shikoku1889CompanyNames[id])).toEqual([])
})

import { Shikoku1889Majors, Shikoku1889Privates } from '@tabletop/shikoku-1889'
import { companyNamingTests } from '../../../../libs/18xx-ui/test/companyNames.js'
import { Shikoku1889CompanyNames } from './companyPresentation.js'

companyNamingTests(
    [...Object.keys(Shikoku1889Majors), ...Shikoku1889Privates.map((company) => company.id)],
    Shikoku1889CompanyNames
)

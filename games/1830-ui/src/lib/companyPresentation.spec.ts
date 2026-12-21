import { EighteenThirtyMajors, EighteenThirtyPrivates } from '@tabletop/1830'
import { companyNamingTests } from '../../../../libs/18xx-ui/test/companyNames.js'
import { EighteenThirtyCompanyNames } from './companyPresentation.js'

companyNamingTests(
    [...Object.keys(EighteenThirtyMajors), ...EighteenThirtyPrivates.map((company) => company.id)],
    EighteenThirtyCompanyNames
)

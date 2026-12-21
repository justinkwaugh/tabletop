import { EighteenThirtyTwoMajors, EighteenThirtyTwoPrivates } from '@tabletop/1832'
import { companyNamingTests } from '../../../../libs/18xx-ui/test/companyNames.js'
import { EighteenThirtyTwoCompanyNames } from './companyPresentation.js'

companyNamingTests(
    [
        ...Object.keys(EighteenThirtyTwoMajors),
        ...EighteenThirtyTwoPrivates.map((company) => company.id)
    ],
    EighteenThirtyTwoCompanyNames
)

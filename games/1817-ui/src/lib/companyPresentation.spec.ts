import { EighteenSeventeenCorporations, EighteenSeventeenPrivates } from '@tabletop/1817'
import { companyNamingTests } from '../../../../libs/18xx-ui/test/companyNames.js'
import { EighteenSeventeenCompanyNames } from './companyPresentation.js'

companyNamingTests(
    [...EighteenSeventeenCorporations, ...EighteenSeventeenPrivates].map((company) => company.id),
    EighteenSeventeenCompanyNames
)

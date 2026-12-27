import { Corporations, DraftCompanies } from '@tabletop/1846'
import { companyNamingTests } from '../../../../libs/18xx-ui/test/companyNames.js'
import { CompanyNames1846 } from './companyPresentation.js'

companyNamingTests(
    [...Corporations, ...DraftCompanies].map((company) => company.id),
    CompanyNames1846
)

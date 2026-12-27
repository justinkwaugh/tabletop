import {
    TheOldPrinceBranches,
    TheOldPrinceCompanies,
    TheOldPrincePrivates
} from '@tabletop/the-old-prince'
import { companyNamingTests } from '../../../../libs/18xx-ui/test/companyNames.js'
import { TheOldPrinceCompanyNames } from './companyPresentation.js'

companyNamingTests(
    [
        ...TheOldPrinceCompanies.map((company) => company.companyId),
        ...[...TheOldPrinceBranches, ...TheOldPrincePrivates].map((company) => company.id),
        'ML',
        'PEIR'
    ],
    TheOldPrinceCompanyNames
)

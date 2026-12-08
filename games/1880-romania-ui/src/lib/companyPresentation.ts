import { companyNameVariants } from '@tabletop/18xx-ui'
import { NamesRomania } from '@tabletop/1880-romania'

// The rulebook's abbreviations (§II.3.3), and short names for the narrow card; the foreign
// investors go by F and their number.
export const CompanyNamesRomania = companyNameVariants(NamesRomania, {
    GWR: { initials: 'GWR', short: 'Greater Walachian' },
    VRL: { initials: 'VRL', short: 'Vârciorova-Roman' },
    MR: { initials: 'MR', short: 'Moldavia' },
    LCR: { initials: 'LCR', short: 'Lemberg-Czernowitz' },
    CR: { initials: 'CR', short: 'Crișana' },
    DR: { initials: 'DR', short: 'Dobrudja' },
    LWR: { initials: 'LWR', short: 'Lesser Walachian' },
    SZ: { initials: 'SZ', short: 'Szatmár' },
    CFR: { initials: 'CFR', short: 'CFR' },
    Bess: { initials: 'Bess', short: 'Bessarabian' },
    BR: { initials: 'BR', short: 'Banat' },
    TR: { initials: 'TR', short: 'Transylvanian' },
    P1: { initials: 'P1', short: 'Banater Montanbahn' },
    P2: { initials: 'P2', short: 'Consorţiu Strousberg' },
    P3: { initials: 'P3', short: 'Valea Jiului' },
    P4: { initials: 'P4', short: 'Danube & Black Sea' },
    P5: { initials: 'P5', short: 'REMAR' },
    P6: { initials: 'P6', short: 'Malaxa' },
    P7: { initials: 'P7', short: 'Electroputere' },
    P8: { initials: 'P8', short: 'Orient-Express' },
    F1: { initials: 'F1', short: 'Austro-Hungarian Investors' },
    F2: { initials: 'F2', short: 'Russian Investors' },
    F3: { initials: 'F3', short: 'British Investors' },
    F4: { initials: 'F4', short: 'Serbian Investors' },
    F5: { initials: 'F5', short: 'French Investors' },
    F6: { initials: 'F6', short: 'German Investors' }
})

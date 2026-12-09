import { companyNameVariants } from '@tabletop/18xx-ui'
import { Names1839 } from '@tabletop/1839'

const locals = Object.fromEntries(
    Array.from({ length: 8 }, (_, index) => {
        const id = `L${index + 1}`
        return [id, { initials: id, short: `Local ${index + 1}` }]
    })
)

// Initials as the charters print them, and short names for the narrow card.
export const CompanyNames1839 = companyNameVariants(Names1839, {
    AMS: { initials: 'AMS', short: 'Aken-Maastricht' },
    HIJSM: { initials: 'HIJSM', short: 'Hollandsche IJzeren' },
    MSS: { initials: 'MSS', short: 'Staatsspoorwegen' },
    NBDS: { initials: 'NBDS', short: 'Noord-Brabant' },
    NCS: { initials: 'NCS', short: 'Nederl. Centraal' },
    NRS: { initials: 'NRS', short: 'Rhijnspoorweg' },
    NWS: { initials: 'NWS', short: 'Westfaalsche' },
    ZHESM: { initials: 'ZHESM', short: 'Zuid-Hollandsche' },
    ...locals,
    NS: { initials: 'NS', short: 'Government' },
    LP: { initials: 'LP', short: 'Pincoffs' },
    JJB: { initials: 'JJB', short: 'Beijnes' },
    HLVG: { initials: 'HLVG', short: 'Laantje van Van der Gaag' },
    SRV: { initials: 'SRV', short: 'Roosendaal - Vlissingen' },
    KR: { initials: 'KR', short: 'Kabinet-Rochussen' },
    DRU: { initials: 'DRU', short: 'Diepenbrock en Reigers' },
    CM: { initials: 'CM', short: 'Crédit Mobilier' },
    KF: { initials: 'KF', short: 'Koninklijke Fabriek' },
    WS: { initials: 'WS', short: 'C.T. Stork & Co' },
    CO: { initials: 'CO', short: 'Cornelis Outshoorn' },
    AB: { initials: 'AB', short: 'August Borsig' },
    AV: { initials: 'AV', short: 'Albert Voombergh' },
    RH: { initials: 'RH', short: 'Rotterd. Handelsver.' }
})

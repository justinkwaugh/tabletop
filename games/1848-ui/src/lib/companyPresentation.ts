import { companyNameVariants } from '@tabletop/18xx-ui'
import { Names1848 } from '@tabletop/1848'

// Initials as the charters print them, and short names for the narrow card.
export const CompanyNames1848 = companyNameVariants(Names1848, {
    QR: { initials: 'QR', short: 'Queensland' },
    COM: { initials: 'COM', short: 'Commonwealth' },
    FT: { initials: 'FT', short: 'Federal Territory' },
    VR: { initials: 'VR', short: 'Victorian' },
    SAR: { initials: 'SAR', short: 'South Australian' },
    WA: { initials: 'WA', short: 'West Australian' },
    NSW: { initials: 'NSW', short: 'New South Wales' },
    CAR: { initials: 'CAR', short: 'Central Australian' },
    BOE: { initials: 'BoE', short: 'Bank of England' },
    P1: { initials: 'P1', short: 'Melbourne & Hobson’s Bay' },
    P2: { initials: 'P2', short: 'Oodnadatta' },
    P3: { initials: 'P3', short: 'Tasmanian Railways' },
    P4: { initials: 'P4', short: 'The Ghan' },
    P5: { initials: 'P5', short: 'Trans-Australian' },
    P6: { initials: 'P6', short: 'North Australian' }
})

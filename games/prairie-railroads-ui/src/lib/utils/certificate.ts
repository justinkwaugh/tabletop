import { RailroadId } from '@tabletop/prairie-railroads'

export type Certificate = {
    /** The company's name in capitals as it stood in the period, one or two lines of the arc. */
    lines: string[]
    /** The line under the name. */
    kind: 'Railroad Company' | 'Railway Company'
    /** The year the company took that name; the Missouri Pacific's is left off. */
    year: number | undefined
    /** The line at the foot: "INCORPORATED" and the year, when there is one. */
    incorporated: string
    /** Each line's size and letter spacing, so the longest names fit the arc. */
    sizes: number[]
    spacings: number[]
}

type Company = {
    lines: string[]
    kind: Certificate['kind']
    year: number | undefined
    sizes?: number[]
}

const COMPANIES: Record<RailroadId, Company> = {
    [RailroadId.CRIP]: {
        lines: ['Chicago, Rock Island', '& Pacific'],
        kind: 'Railroad Company',
        year: 1866
    },
    [RailroadId.ATSF]: {
        lines: ['Atchison, Topeka', '& Santa Fe'],
        kind: 'Railroad Company',
        year: 1863
    },
    [RailroadId.KP]: { lines: ['Kansas Pacific'], kind: 'Railway Company', year: 1869 },
    [RailroadId.MKT]: {
        lines: ['Missouri, Kansas', '& Texas'],
        kind: 'Railway Company',
        year: 1870
    },
    [RailroadId.SLSF]: {
        lines: ['St. Louis &', 'San Francisco'],
        kind: 'Railway Company',
        year: 1876,
        sizes: [19, 14]
    },
    [RailroadId.MP]: { lines: ['Missouri Pacific'], kind: 'Railway Company', year: undefined }
}

/** What one railroad's share certificate reads. */
export function certificateOf(railroadId: RailroadId): Certificate {
    const company = COMPANIES[railroadId]
    const lines = company.lines.map((line) => line.toUpperCase())
    const longest = Math.max(...lines.map((line) => line.length))
    const sizes =
        company.sizes ??
        (lines.length === 2 ? [longest > 16 ? 15 : 17, 12] : [longest > 14 ? 19 : 24])
    return {
        lines,
        kind: company.kind,
        year: company.year,
        incorporated: company.year === undefined ? 'INCORPORATED' : `INCORPORATED ${company.year}`,
        sizes,
        spacings: lines.length === 2 ? [0.5, 0.8] : [1]
    }
}

/** The drawing's ids, each led by the certificate's own instance id. */
export function certificateIds(instance: string) {
    return {
        lathe: `${instance}-lathe`,
        oval: `${instance}-oval`,
        arc: `${instance}-arc`,
        under: `${instance}-under`
    }
}

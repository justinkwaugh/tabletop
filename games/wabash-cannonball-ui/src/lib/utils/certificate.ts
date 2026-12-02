import { RailroadId, railroadDefinition } from '@tabletop/wabash-cannonball'

export type Certificate = {
    /** The company's name in capitals, as engraved on the arc. */
    name: string
    /** The line under the name. */
    kind: 'Rail Road Company' | 'Railway Company'
    /** The year the real company was incorporated. */
    year: number
    /** A light railroad colour, engraved in a darker ink with dark lace. */
    light: boolean
    /** The name's size and letter spacing on the arc, so the longest names fit it. */
    nameSize: number
    nameSpacing: number
}

const COMPANIES: Record<RailroadId, Pick<Certificate, 'kind' | 'year' | 'light'>> = {
    [RailroadId.PA]: { kind: 'Rail Road Company', year: 1846, light: false },
    [RailroadId.BO]: { kind: 'Rail Road Company', year: 1827, light: false },
    [RailroadId.NYC]: { kind: 'Rail Road Company', year: 1853, light: false },
    [RailroadId.CO]: { kind: 'Railway Company', year: 1868, light: true },
    [RailroadId.Wabash]: { kind: 'Railway Company', year: 1877, light: false }
}

/** What one railroad's share certificate reads. */
export function certificateOf(railroadId: RailroadId): Certificate {
    const name = railroadDefinition(railroadId).name.toUpperCase()
    const long = name.length > 16
    return {
        ...COMPANIES[railroadId],
        name,
        nameSize: long ? 16.5 : name.length > 12 ? 19 : 24,
        nameSpacing: long ? 0.4 : 1
    }
}

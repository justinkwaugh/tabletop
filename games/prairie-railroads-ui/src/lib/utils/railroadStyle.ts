import { RailroadId } from '@tabletop/prairie-railroads'

export type RailroadStyle = { token: string; fill: string; text: string }

function style(token: string): RailroadStyle {
    return { token, fill: `var(--${token})`, text: 'var(--pr-on-railroad)' }
}

// Each railroad's colour is a palette token; only the CRIP's black comes from the rules, the rest
// are placeholders.
export const RAILROAD_STYLE: Record<RailroadId, RailroadStyle> = {
    [RailroadId.CRIP]: style('pr-railroad-crip'),
    [RailroadId.ATSF]: style('pr-railroad-atsf'),
    [RailroadId.KP]: style('pr-railroad-kp'),
    [RailroadId.MKT]: style('pr-railroad-mkt'),
    [RailroadId.SLSF]: style('pr-railroad-slsf'),
    [RailroadId.MP]: style('pr-railroad-mp')
}

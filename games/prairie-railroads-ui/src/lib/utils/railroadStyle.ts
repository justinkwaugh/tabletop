import { RailroadId } from '@tabletop/prairie-railroads'

// The railroad's colour, the cream text of its badges, stamps and certificate box, and the
// palette white of the bands, card bands and buttons filled in it: the cream is only 4.40 : 1 on
// the MKT's green, short of AA for a band's small text.
export type RailroadStyle = { token: string; fill: string; text: string; band: string }

function style(token: string): RailroadStyle {
    return {
        token,
        fill: `var(--${token})`,
        text: 'var(--pr-on-railroad)',
        band: 'var(--pr-white)'
    }
}

// Each railroad's colour is a palette token: the CRIP's black, and the title's own colours for the
// rest.
export const RAILROAD_STYLE: Record<RailroadId, RailroadStyle> = {
    [RailroadId.CRIP]: style('pr-railroad-crip'),
    [RailroadId.ATSF]: style('pr-railroad-atsf'),
    [RailroadId.KP]: style('pr-railroad-kp'),
    [RailroadId.MKT]: style('pr-railroad-mkt'),
    [RailroadId.SLSF]: style('pr-railroad-slsf'),
    [RailroadId.MP]: style('pr-railroad-mp')
}

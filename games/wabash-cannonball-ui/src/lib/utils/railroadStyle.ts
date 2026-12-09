import { RailroadId, railroadDefinition } from '@tabletop/wabash-cannonball'

export type RailroadStyle = { token: string; fill: string; text: string; short: string }

function style(id: RailroadId, token: string, onToken = 'wc-on-railroad'): RailroadStyle {
    return {
        token,
        fill: `var(--${token})`,
        text: `var(--${onToken})`,
        short: railroadDefinition(id).abbreviation
    }
}

export const RAILROAD_STYLE: Record<RailroadId, RailroadStyle> = {
    [RailroadId.PA]: style(RailroadId.PA, 'wc-railroad-pa'),
    [RailroadId.BO]: style(RailroadId.BO, 'wc-railroad-bo'),
    [RailroadId.NYC]: style(RailroadId.NYC, 'wc-railroad-nyc'),
    [RailroadId.CO]: style(RailroadId.CO, 'wc-railroad-co', 'wc-on-co'),
    [RailroadId.Wabash]: style(RailroadId.Wabash, 'wc-railroad-wabash')
}

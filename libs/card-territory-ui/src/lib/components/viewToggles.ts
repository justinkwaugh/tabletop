// The icons the view menu draws by its rows.
export type ToggleIcon =
    | 'flat'
    | 'square'
    | 'turn'
    | 'plain'
    | 'dark'
    | 'wash'
    | 'names'
    | 'index'
    | 'upright'
    | 'largeNumerals'
    | 'bannerNumerals'
    | 'numberSize'
    | 'coinSize'
    | 'recent'
    | 'auto'
    | 'marquee'

// A row of the view menu that turns a setting on or off.
export type ViewToggle = {
    label: string
    // Its picture, or 'under' for one that belongs to the row above it, drawn inset.
    icon: ToggleIcon | 'under'
    pressed: () => boolean
    onToggle: () => void
    // Left out of the menu while it would do nothing.
    hidden?: () => boolean
}

// The view menu's row for Auto-pick minions, in a title whose powers minions use.
export function autoMinionsToggle(session: {
    readonly autoMinions: boolean
    toggleAutoMinions(): void
}): ViewToggle {
    return {
        label: 'Auto-pick minions',
        icon: 'auto',
        pressed: () => session.autoMinions,
        onToggle: () => session.toggleAutoMinions()
    }
}

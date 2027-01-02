export type NumberPreferences = {
    readonly numberSize: number
    readonly uprightNumbers: boolean
    readonly largeNumerals: boolean
    readonly namedNumerals: boolean
    readonly bannerNumerals: boolean
}

// How the cards' numbers are drawn, following the player's view menu: how much larger than their
// settled size, the corner numbers and the numerals at the cards' tops alike; whether the numbers at a card's
// foot stand upright rather than turned as a playing card's; and whether the printed numerals are
// drawn larger on the tarot art. The menu's slider sets `size` while it is dragged,
// until the preferences change.
class NumberLook {
    // The table's session, once it is drawn.
    preferences: NumberPreferences = $state.raw({
        numberSize: 1,
        uprightNumbers: false,
        largeNumerals: false,
        namedNumerals: true,
        bannerNumerals: false
    })
    size: number = $derived(this.preferences.numberSize)
    upright: boolean = $derived(this.preferences.uprightNumbers)
    largeNumerals: boolean = $derived(this.preferences.largeNumerals)
    // And the aces and royalty numbered with them.
    namedNumerals: boolean = $derived(this.preferences.namedNumerals)
    // The majors' numerals in their name banners on tall cards as on square tiles.
    bannerNumerals: boolean = $derived(this.preferences.bannerNumerals)
}

export const numberLook = new NumberLook()

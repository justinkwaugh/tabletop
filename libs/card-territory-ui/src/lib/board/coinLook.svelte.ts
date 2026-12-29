// How the coins on the cards are drawn, following the player's view menu: their size, a share of
// their settled size (COIN_SIZE_RANGE), and their thickness, the edge that shows below each as a
// share of its radius. `placedSize` is the size the pyramids keep clear of: while the menu's
// slider is dragged `size` alone follows it, as placing every pyramid again is too slow to keep
// up, and both take the size kept once it is let go. Each may be set for a while, as the slider
// and the harness pages do, until the preferences they follow change.
export const COIN_THICKNESS = 0.28

export type CoinPreferences = { readonly coinSize: number }

class CoinLook {
    // The table's session, once it is drawn.
    preferences: CoinPreferences = $state.raw({ coinSize: 1 })
    size: number = $derived(this.preferences.coinSize)
    placedSize: number = $derived(this.preferences.coinSize)
    thickness: number = $state(COIN_THICKNESS)
}

export const coinLook = new CoinLook()

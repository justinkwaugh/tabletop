import { MediaQuery } from 'svelte/reactivity'

const ROWS_BELOW = 960
const TIGHT_BELOW = 1080
const SMALL_BELOW = 380

export class TableLayout {
    private readonly lying = new MediaQuery('(height < 480px) and (orientation: landscape)')
    private width: number = $state(Number.POSITIVE_INFINITY)

    sideways: boolean = $derived(this.lying.current)
    compact: boolean = $derived(this.width < ROWS_BELOW || this.sideways)
    tight: boolean = $derived(this.width < TIGHT_BELOW)
    small: boolean = $derived(this.width < SMALL_BELOW)
    fine: boolean = $derived(this.small || (this.tight && !this.compact))

    measure(width: number) {
        this.width = width
    }
}

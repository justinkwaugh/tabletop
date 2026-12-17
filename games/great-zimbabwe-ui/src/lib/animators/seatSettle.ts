import type { FlipParams } from 'svelte/animate'
import { cubicOut } from 'svelte/easing'
import { prefersReducedMotion } from 'svelte/motion'

// Nothing waits on this motion: empires settle into a new order of play as it is made. A
// position put back in silence, as when an exploration ends, is simply there.
export function seatSettle(silent: boolean): FlipParams {
    return { duration: silent || prefersReducedMotion.current ? 0 : 420, easing: cubicOut }
}

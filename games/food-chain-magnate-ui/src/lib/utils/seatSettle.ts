import type { FlipParams } from 'svelte/animate'
import { cubicOut } from 'svelte/easing'
import { prefersReducedMotion } from 'svelte/motion'

// Nothing waits on this motion: chains settle into a new order of business as it is made. A
// position put back in silence is simply there.
export function seatSettle(silent: boolean): FlipParams {
    return { duration: silent || prefersReducedMotion.current ? 0 : 320, easing: cubicOut }
}

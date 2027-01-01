import type { BoundingBox } from '@tabletop/common'
import { cubicOut } from 'svelte/easing'
import type { TransitionConfig } from 'svelte/transition'

export const GrowSeconds = 0.4
export const CloseSeconds = 0.2

export interface GrownFrom {
    readonly from: BoundingBox
    readonly to: BoundingBox
    readonly turn: number
}

export function growFrom({ from, to, turn }: GrownFrom, seconds: number): TransitionConfig {
    const dx = from.x + from.width / 2 - (to.x + to.width / 2)
    const dy = from.y + from.height / 2 - (to.y + to.height / 2)
    const shrunk = from.width / to.height
    return {
        duration: seconds * 1000,
        easing: cubicOut,
        css: (t: number, u: number) =>
            `transform: translate(${dx * u}px, ${dy * u}px) rotate(${-turn * u}deg) scale(${shrunk + (1 - shrunk) * t});`
    }
}

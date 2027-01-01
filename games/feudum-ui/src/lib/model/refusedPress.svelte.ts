import type { BoardTarget } from './boardOffer.js'

/** About the length of its shake. */
export const RefusedSeconds = 0.6

/** It holds no choice, sends nothing, and clears by itself. */
export class RefusedPress<TTarget = BoardTarget> {
    target: TTarget | undefined = $state.raw()
    private timer: ReturnType<typeof setTimeout> | undefined

    refuse(target: TTarget): void {
        clearTimeout(this.timer)
        this.target = target
        this.timer = setTimeout(() => {
            this.target = undefined
        }, RefusedSeconds * 1000)
    }
}

import { untrack } from 'svelte'

export function countChanges(read: () => unknown): { readonly count: number; stop(): void } {
    let count = -1
    const stop = $effect.root(() => {
        $effect(() => {
            read()
            untrack(() => (count += 1))
        })
    })
    return {
        get count() {
            return count
        },
        stop
    }
}

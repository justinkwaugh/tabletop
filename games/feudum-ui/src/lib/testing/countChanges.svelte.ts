import { untrack } from 'svelte'

export function countChanges(read: () => unknown): { readonly count: number; stop(): void } {
    let count = -1
    const stop = $effect.root(() => {
        // An effect, since what is counted is how often one runs: a $derived is run only when read, and
        // no event, binding, attachment or mount tells that a value changed.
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

/** As an attachment runs: again each time what it reads changes, its last run undone first. */
export function whileRead(attached: () => (() => void) | undefined): () => void {
    return $effect.root(() => {
        $effect(attached)
    })
}

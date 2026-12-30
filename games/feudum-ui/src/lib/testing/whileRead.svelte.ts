/** As an attachment runs: again each time what it reads changes, its last run undone first. */
export function whileRead(attached: () => (() => void) | undefined): () => void {
    return $effect.root(() => {
        // An effect, since it runs an attachment as {@attach} does, with no element: again at each change of
        // what it reads, its cleanup first. A $derived has no cleanup, and no event or mount runs it again.
        $effect(attached)
    })
}

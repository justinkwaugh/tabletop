// What holds only for the decision it was made in, and is no choice that Undo takes back.
export class Kept<T> {
    constructor(private readonly decision: () => string) {}

    private stored: { decision: string; value: T } | undefined = $state.raw()

    value: T | undefined = $derived.by(() =>
        this.stored?.decision === this.decision() ? this.stored.value : undefined
    )

    keep(value: T, decision = this.decision()) {
        this.stored = { decision, value }
    }

    forget() {
        this.stored = undefined
    }
}

import type { Space } from '@tabletop/card-territory'

// How the board names what a use acts on: a pyramid, or a space (a card or the wasteland).
export function pieceTargetKey(pieceId: number): string {
    return `piece:${pieceId}`
}

export function spaceTargetKey(space: Space): string {
    return `space:${space.x},${space.y}`
}

// The pyramid a target names, if it names one.
export function targetPiece(target: string | undefined): number | undefined {
    return target?.startsWith('piece:') ? Number(target.slice('piece:'.length)) : undefined
}

// The space a target names, by its "x,y", if it names one.
export function targetSpace(target: string | undefined): string | undefined {
    return target?.startsWith('space:') ? target.slice('space:'.length) : undefined
}

function onBoard(target: string): boolean {
    return target.startsWith('piece:') || target.startsWith('space:')
}

// A use of the power being used, as the player first picks it: what it acts on (a pyramid, a
// space, or anything else a title offers, such as the discards; none for one the panel lists on
// its own), the minion using it (none where targets are offered at once, or where it needs no
// minion), and the card it takes, where a card is chosen with it.
export type MinionOption = { key: string; target?: string; minion?: number; card?: number }

// What the chooser asks of a title.
export interface MinionChoosingRules<O extends MinionOption> {
    // Everything the current power could do first.
    options(): readonly O[]
    // The player's Auto-pick minions.
    autoMinions(): boolean
    // Whether the current power's targets are offered at once, with no minion chosen first.
    targetFirst(): boolean
    // Whether the minion acting is picked, the strongest, with none asked for, though targets are
    // not offered at once: one whose minion only sets how much it does, with Auto-pick on.
    picksMinion(): boolean
    // The minion and target the player has chosen, if any.
    chosenMinion(): number | undefined
    chosenTarget(): string | undefined
    // The strongest of several minions.
    strongest(minions: readonly number[]): number | undefined
    // Where a pyramid stands.
    pieceSpace(pieceId: number): Space | undefined
}

// Choosing who uses a power and on what, the same in every title whose powers minions use: the
// minion first, unless Auto-pick minions offers every minion's targets at once; then the target;
// then what to do there. A lone minion is asked for all the same with Auto-pick off, so a power
// never acts with no tap of the player's.
export class MinionChoosing<O extends MinionOption> {
    constructor(private readonly rules: MinionChoosingRules<O>) {}

    // The minions able to act, whether or not one is to be chosen.
    private ableMinions: number[] = $derived.by(() => [
        ...new Set(
            this.rules
                .options()
                .map((option) => option.minion)
                .filter((minion) => minion !== undefined)
        )
    ])

    // The minions with something to do; a step without a minion (the World) goes straight on.
    minionChoices: number[] = $derived.by(() => (this.rules.picksMinion() ? [] : this.ableMinions))

    selectedMinion: number | undefined = $derived.by(() => {
        if (this.rules.picksMinion()) return this.rules.strongest(this.ableMinions)
        const minion = this.rules.chosenMinion()
        if (minion !== undefined && this.minionChoices.includes(minion)) return minion
        // With Auto-pick minions off the player always chooses the minion, even a lone one.
        if (!this.rules.autoMinions()) return undefined
        const [only] = this.minionChoices
        return this.minionChoices.length === 1 ? only : undefined
    })

    // What the minion chosen could do, or everything where there is no minion to choose.
    ofMinion: O[] = $derived.by(() => {
        const options = this.rules.options()
        if (this.minionChoices.length === 0) return [...options]
        const minion = this.selectedMinion
        return minion === undefined ? [] : options.filter((option) => option.minion === minion)
    })

    targetChoices: ReadonlySet<string> = $derived.by(
        () =>
            new Set(
                this.ofMinion.flatMap((option) =>
                    option.target === undefined ? [] : [option.target]
                )
            )
    )

    selectedTarget: string | undefined = $derived.by(() => {
        const target = this.rules.chosenTarget()
        if (target !== undefined && this.targetChoices.has(target)) return target
        return this.onlyTarget
    })

    // The one pyramid or space a chosen minion can act on, chosen with it so it needs no second
    // tap, as when the minion can only turn or move itself; or the one target of a power whose
    // minion only lends its reach. Not where a card is to be chosen, as the cards are offered
    // with the minion anyway, nor beside a use the panel lists on its own.
    private onlyTarget: string | undefined = $derived.by(() => {
        if (this.selectedMinion === undefined && !this.rules.targetFirst()) return undefined
        const [only, ...more] = this.targetChoices
        if (only === undefined || more.length > 0 || !onBoard(only)) return undefined
        const offersMore = this.ofMinion.some(
            (option) => option.card !== undefined || option.target === undefined
        )
        return offersMore ? undefined : only
    })

    // What the target chosen offers. A pyramid standing on a space that is a target too offers
    // the space's uses after its own: the pyramid covers the middle of the card, so a tap on it
    // is the likeliest way to pick either.
    targeted: O[] = $derived.by(() => {
        const target = this.selectedTarget
        if (target === undefined) return []
        const under = this.spaceUnder(target)
        const seen = new Map<string, O>()
        for (const wanted of [target, under]) {
            if (wanted === undefined) continue
            for (const option of this.ofMinion) {
                if (option.target === wanted && !seen.has(option.key)) seen.set(option.key, option)
            }
        }
        return [...seen.values()]
    })

    // What the panel lists with no target chosen: the uses that act on nothing on the board.
    untargeted: O[] = $derived.by(() =>
        this.ofMinion.filter((option) => option.target === undefined)
    )

    private spaceUnder(target: string): string | undefined {
        const pieceId = targetPiece(target)
        const space = pieceId === undefined ? undefined : this.rules.pieceSpace(pieceId)
        if (!space) return undefined
        const key = spaceTargetKey(space)
        return this.targetChoices.has(key) ? key : undefined
    }
}

// Whether ranks `a` come before ranks `b`: the first that differs is the higher.
export function ranksAbove(a: readonly number[], b: readonly number[]): boolean {
    for (let index = 0; index < a.length; index++) {
        if (a[index] !== b[index]) return (a[index] ?? 0) > (b[index] ?? 0)
    }
    return false
}

// Uses alike but for their minions, offered as one where targets are offered at once: grouped by
// what they do (`alikeOf`), each group by the key (`keyOf`) of the one standing for it, the best
// (`better`).
export function alikeUses<U>(
    uses: readonly U[],
    alikeOf: (use: U) => string,
    keyOf: (use: U) => string,
    better: (use: U, than: U) => boolean
): ReadonlyMap<string, U[]> {
    const groups = new Map<string, U[]>()
    for (const use of uses) {
        const key = alikeOf(use)
        groups.set(key, [...(groups.get(key) ?? []), use])
    }
    const alike = new Map<string, U[]>()
    for (const group of groups.values()) {
        const best = group.reduce((held, use) => (better(use, held) ? use : held))
        alike.set(keyOf(best), group)
    }
    return alike
}

// The uses standing for each group alike (alikeUses), each once.
export function distinctUses<U>(
    uses: readonly U[],
    alike: ReadonlyMap<string, U[]>,
    keyOf: (use: U) => string
): U[] {
    const seen = new Set<string>()
    return uses.filter((use) => {
        const key = keyOf(use)
        if (!alike.has(key) || seen.has(key)) return false
        seen.add(key)
        return true
    })
}

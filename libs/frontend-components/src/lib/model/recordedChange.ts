import { createPatch, type Patch } from '@tabletop/common'

type ChangeOf<V> = {
    readonly before: V
    readonly after: V
    readonly current: V
}

type RecordedChange = ChangeOf<unknown>
type Fields = Readonly<Record<string, unknown>>
type List = readonly unknown[]

export class OverlappingChangeError extends Error {
    constructor() {
        super('A recorded change cannot be told apart from what else has changed')
        this.name = 'OverlappingChangeError'
    }
}

/** A three-way merge: makes the change from `before` to `after` to `current` instead. */
export function patchForRecordedChange(change: RecordedChange): Patch {
    return createPatch(change.current, merged(change))
}

function merged(change: RecordedChange): unknown {
    const { before, after, current } = change
    if (isSame(before, after)) return current
    if (isSame(before, current)) return after
    if (isFields(before) && isFields(after) && isFields(current)) {
        return mergedFields({ before, after, current })
    }
    if (Array.isArray(before) && Array.isArray(after) && Array.isArray(current)) {
        return mergedList({ before, after, current })
    }
    throw new OverlappingChangeError()
}

function mergedFields({ before, after, current }: ChangeOf<Fields>): Fields {
    const keys = new Set([...Object.keys(current), ...Object.keys(after)])
    return Object.fromEntries(
        [...keys].map((key) => [
            key,
            merged({ before: before[key], after: after[key], current: current[key] })
        ])
    )
}

function mergedList(change: ChangeOf<List>): List {
    const result = mergedEntries(change)
    const { before, after, current } = change
    const nowRepeats = !isDistinct(result) && [before, after, current].every(isDistinct)
    if (nowRepeats) throw new OverlappingChangeError()
    return result
}

function mergedEntries(change: ChangeOf<List>): List {
    const { before, after, current } = change
    if (before.length !== after.length) return withEntriesAddedOrRemoved(change)
    if (before.length !== current.length) return withEntriesReplaced(change)
    return before.map((entry, position) =>
        mergedEntry({ before: entry, after: after[position], current: current[position] })
    )
}

function mergedEntry(change: RecordedChange): unknown {
    const { before, after, current } = change
    const changedTwice = !isSame(before, after) && !isSame(before, current)
    if (changedTwice && !(isSameThing(before, after) && isSameThing(before, current))) {
        throw new OverlappingChangeError()
    }
    return merged(change)
}

function withEntriesAddedOrRemoved({ before, after, current }: ChangeOf<List>): List {
    const removed = before.filter((entry) => !includes(after, entry))
    const added = after.filter((entry) => !includes(before, entry))
    if (added.length === 0 && isSame(after, without(before, removed))) {
        removed.forEach((entry) => assertThereOnce(current, entry))
        return without(current, removed)
    }
    if (removed.length === 0 && isSame(after, [...before, ...added])) return [...current, ...added]
    throw new OverlappingChangeError()
}

function withEntriesReplaced({ before, after, current }: ChangeOf<List>): List {
    const result = [...current]
    before.forEach((entry, position) => {
        if (isSame(entry, after[position])) return
        assertThereOnce(current, entry)
        result[current.findIndex((other) => isSame(entry, other))] = after[position]
    })
    return result
}

function assertThereOnce(list: List, entry: unknown): void {
    if (list.filter((other) => isSame(entry, other)).length !== 1) {
        throw new OverlappingChangeError()
    }
}

function without(list: List, removed: List): List {
    return list.filter((entry) => !includes(removed, entry))
}

function includes(list: List, entry: unknown): boolean {
    return list.some((other) => isSame(entry, other))
}

function isDistinct(list: List): boolean {
    return new Set(list.map((entry) => JSON.stringify(entry))).size === list.length
}

function isSameThing(entry: unknown, other: unknown): boolean {
    const identity = identityOf(entry)
    return identity !== undefined && identity === identityOf(other)
}

function identityOf(entry: unknown): unknown {
    return isFields(entry) ? (entry.id ?? entry.playerId) : undefined
}

function isSame(value: unknown, other: unknown): boolean {
    return createPatch(value, other).length === 0
}

function isFields(value: unknown): value is Fields {
    return typeof value === 'object' && value !== null && !Array.isArray(value)
}

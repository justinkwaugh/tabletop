import type { GameAction } from '@tabletop/common'

/** docs/agent-coding-policy.md: what an Action did is told without its patches, so none is read. */
const Patches: readonly string[] = ['undoPatch', 'forwardPatch']

function toldKeys(action: GameAction): string[] {
    return Object.keys(action).filter((key) => !Patches.includes(key))
}

function sameValue(one: unknown, other: unknown): boolean {
    if (Object.is(one, other)) {
        return true
    }
    if (typeof one !== 'object' || typeof other !== 'object' || one === null || other === null) {
        return false
    }
    if (one instanceof Date || other instanceof Date) {
        return one instanceof Date && other instanceof Date && one.getTime() === other.getTime()
    }
    const keys = Object.keys(one)
    return (
        Array.isArray(one) === Array.isArray(other) &&
        keys.length === Object.keys(other).length &&
        keys.every(
            (key) =>
                Object.hasOwn(other, key) &&
                sameValue(Reflect.get(one, key), Reflect.get(other, key))
        )
    )
}

/** Each step of the table brings copies of them all. */
export function sameRecord(one: GameAction, other: GameAction): boolean {
    if (one === other) {
        return true
    }
    if (one.id !== other.id) {
        return false
    }
    const keys = toldKeys(one)
    return (
        keys.length === toldKeys(other).length &&
        keys.every(
            (key) =>
                Object.hasOwn(other, key) &&
                sameValue(Reflect.get(one, key), Reflect.get(other, key))
        )
    )
}

import { KINGDOMS, Terrain, hex, type HexId, type LandType } from '@tabletop/ur-1830-bc'

// Areas named as players see them, by land and state, never by grid reference.
const NOUN: Record<Terrain, [one: string, many: string]> = {
    [Terrain.Hills]: ['hill', 'hills'],
    [Terrain.Forest]: ['forest', 'forests'],
    [Terrain.Savannah]: ['savannah', 'savannahs'],
    [Terrain.Desert]: ['desert', 'deserts'],
    [Terrain.River]: ['river area', 'river areas']
}

const COUNT = ['', 'a', 'two', 'three', 'four', 'five', 'six']

function kind(hexId: HexId, plural: boolean): string {
    const area = hex(hexId)
    const noun = NOUN[area.terrain][plural ? 1 : 0]
    return area.city ? `city ${noun}` : noun
}

// "1 hill", "3 forests"
export function landCount(type: LandType, count: number): string {
    return `${count} ${NOUN[type][count === 1 ? 0 : 1]}`
}

export function stateOf(hexId: HexId): string {
    return KINGDOMS[hex(hexId).kingdom].name
}

// "a forest in Sumer"
export function areaName(hexId: HexId): string {
    return `${articled(kind(hexId, false))} in ${stateOf(hexId)}`
}

function articled(noun: string): string {
    return /^[aeiou]/.test(noun) ? `an ${noun}` : `a ${noun}`
}

// "two forests in Sumer and a desert in Elam"
export function areaNames(hexIds: readonly HexId[]): string {
    const groups = new Map<string, HexId[]>()
    for (const hexId of hexIds) {
        const key = `${kind(hexId, false)}|${stateOf(hexId)}`
        groups.set(key, [...(groups.get(key) ?? []), hexId])
    }
    const parts = [...groups.values()].map((group) =>
        group.length === 1
            ? areaName(group[0])
            : `${COUNT[group.length] ?? group.length} ${kind(group[0], true)} in ${stateOf(group[0])}`
    )
    return parts.length <= 1
        ? (parts[0] ?? '')
        : `${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}`
}

// "Sumer and Elam": the states an action passed through, in order.
export function statesOf(hexIds: readonly HexId[]): string {
    const states = [...new Set(hexIds.map(stateOf))]
    return states.length <= 1
        ? (states[0] ?? '')
        : `${states.slice(0, -1).join(', ')} and ${states.at(-1)}`
}

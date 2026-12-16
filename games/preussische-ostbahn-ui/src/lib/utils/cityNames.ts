import { Ability, type OstbahnMap } from '@tabletop/preussische-ostbahn'

const LINE_LENGTH = 11

// Long names break at a space or hyphen so they stay inside their hex.
export function cityNameLines(name: string): string[] {
    if (name.length <= LINE_LENGTH) {
        return [name]
    }
    const breaks = [...name.matchAll(/[ -]/g)].map((match) => match.index)
    const middle = name.length / 2
    const at = breaks.toSorted((a, b) => Math.abs(a - middle) - Math.abs(b - middle))[0]
    if (at === undefined) {
        return [name]
    }
    const keep = name[at] === '-' ? at + 1 : at
    return [name.slice(0, keep), name.slice(at + 1)]
}

// The cities named in their hexes. The urban zone carries its own large name. A board drawn
// without city names still names the cities a Must Connect railroad has to reach.
export function namedCityIds(map: OstbahnMap, cityNames: boolean): Set<string> {
    const cityIds = map.spaces
        .filter((space) => space.city !== undefined && space.id !== map.urbanZoneId)
        .map((space) => space.id)
    if (cityNames) {
        return new Set(cityIds)
    }
    const targets = new Set(
        map.railroads.flatMap((railroad) =>
            railroad.ability === Ability.MustConnect ? (railroad.termini ?? []) : []
        )
    )
    return new Set(cityIds.filter((id) => targets.has(id)))
}

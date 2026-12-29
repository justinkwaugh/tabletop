import type { Building } from './historyEntries.js'

export type BuildingGroup = Omit<Building, 'playerId'> & { playerIds: string[] }

/** Whoever built the same is told once. Those who added nothing but floor, or nothing at all, come last. */
export function gathered(buildings: readonly Building[]): BuildingGroup[] {
    const groups = new Map<string, BuildingGroup>()
    for (const { playerId, stations, arrows, expanded } of buildings) {
        const added = [...stations, ...arrows].toSorted()
        const key = added.length > 0 ? added.join() : `floor ${expanded}`
        const group = groups.get(key)
        if (group) group.playerIds.push(playerId)
        else groups.set(key, { playerIds: [playerId], stations, arrows, expanded })
    }
    const isIdle = ({ stations, arrows }: BuildingGroup) => stations.length + arrows.length === 0
    const all = [...groups.values()]
    return [...all.filter((group) => !isIdle(group)), ...all.filter(isIdle)]
}

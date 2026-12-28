import {
    BuildingType,
    Terrain,
    type Building,
    type Good,
    type Subject
} from '@tabletop/roads-and-boats'
import { assertExists } from '@tabletop/common'
import { BUILDINGS, GOODS, GROUNDS, HEXES, LOOSE, RESEARCH } from './artFiles.js'
import wonderArt from './wonder.webp'
import wonderMark from './wonder-mark.webp'

export { wonderArt, wonderMark }

function find(files: ReadonlyMap<string, string>, name: string): string {
    const url = files.get(name)
    assertExists(url, `There is no picture ${name}`)
    return url
}

export function hexArt(name: string): string {
    return find(HEXES, name)
}

export function groundArt(terrain: Terrain, flooded: boolean): string {
    return find(GROUNDS, terrain === Terrain.Polder && flooded ? 'polder-wet' : terrain)
}

export function buildingArt({ type, school }: Pick<Building, 'type' | 'school'>): string {
    return find(
        BUILDINGS,
        type === BuildingType.BusinessSchool ? `school-${school ?? 'pasture'}` : type
    )
}

export function goodArt(good: Good): string {
    return find(GOODS, good)
}

// The thing itself, cut out of its chit.
export function looseArt(good: Good): string {
    return find(LOOSE, good)
}

export function researchArt(subject: Subject): string {
    return find(RESEARCH, subject)
}

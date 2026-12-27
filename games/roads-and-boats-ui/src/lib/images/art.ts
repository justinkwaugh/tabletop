import {
    BuildingType,
    Terrain,
    type Building,
    type Good,
    type Phase,
    type Subject
} from '@tabletop/roads-and-boats'
import { assertExists } from '@tabletop/common'
import { BUILDINGS, GOODS, GROUNDS, HEXES, PHASES, RESEARCH } from './artFiles.js'
import wonderArt from './wonder.webp'

export { wonderArt }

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

export function researchArt(subject: Subject): string {
    return find(RESEARCH, subject)
}

export function phaseArt(phase: Phase): string {
    return find(PHASES, phase)
}

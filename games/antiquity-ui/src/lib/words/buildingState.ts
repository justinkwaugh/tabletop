import { BUILDINGS, type Building, type HydratedEstate } from '@tabletop/antiquity'
import { counted } from './goodWords.js'

export function buildingState(
    estate: HydratedEstate,
    building: Building
): { words: string; outOfUse: boolean } | undefined {
    const graves = estate.gravesOn(building)
    if (graves > 0) {
        return { words: `Out of use, with ${counted(graves, 'grave')} on it`, outOfUse: true }
    }
    if (!BUILDINGS[building.type].takesMan) return undefined
    if (building.manned) return { words: 'A man is at work here', outOfUse: false }
    const words = estate.isWorking(building) ? 'Worked by the University' : 'No man is here'
    return { words, outOfUse: false }
}

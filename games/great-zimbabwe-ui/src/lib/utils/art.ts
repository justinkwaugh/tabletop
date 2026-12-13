import { Color, assertExists } from '@tabletop/common'
import type {
    CraftsmanType,
    GodId,
    Resource,
    SpecialistId,
    TechnologyCardId
} from '@tabletop/great-zimbabwe'
import { artFiles } from './artFiles.js'

// Splotter's published component art, used with the publisher's permission (see images/README.md).
function art(path: string): string {
    const url = artFiles[path]
    assertExists(url, `No art for ${path}`)
    return url
}

export function tileArt(tileId: string): string {
    return art(`tiles/${tileId}`)
}

export function craftsmanArt(type: CraftsmanType, turned: boolean): string {
    return art(`craftsmen/${type}${turned ? '-turned' : ''}`)
}

export function resourceArt(resource: Resource): string {
    return art(`resources/${resource}`)
}

export function waterArt(turned: boolean): string {
    return art(`resources/water${turned ? '-turned' : ''}`)
}

export function godArt(godId: GodId): string {
    return art(`gods/${godId}`)
}

export function specialistArt(id: SpecialistId): string {
    return art(`specialists/${id}`)
}

export function technologyArt(cardId: TechnologyCardId): string {
    return art(`technologies/${cardId.replace(':', '-')}`)
}

const PLAQUES: Partial<Record<Color, string>> = {
    [Color.Red]: 'red',
    [Color.Yellow]: 'yellow',
    [Color.Green]: 'green',
    [Color.White]: 'white',
    [Color.Black]: 'black'
}

const EMPIRES: Partial<Record<Color, string>> = {
    [Color.Red]: 'Kilwa',
    [Color.Yellow]: 'Mutapa',
    [Color.Green]: 'Zulu',
    [Color.White]: 'Mapungubwe',
    [Color.Black]: 'Lozi'
}

export function plaqueArt(color: Color): string | undefined {
    const name = PLAQUES[color]
    return name ? art(`plaques/${name}`) : undefined
}

export function shadipinyiPlaqueArt(): string {
    return art('plaques/shadipinyi')
}

export function empireName(color: Color): string | undefined {
    return EMPIRES[color]
}

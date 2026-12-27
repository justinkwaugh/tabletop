import { Color, assertExists } from '@tabletop/common'
import { isTopple, type Empire, type Mode, type Region } from '@tabletop/pax-pamir'
import { artFiles } from './artFiles.js'
import type { NewsColumn } from './news.js'

function art(path: string): string {
    const url = artFiles[path]
    assertExists(url, `No art for ${path}`)
    return url
}

export function cardArt(cardId: number): string {
    return art(isTopple(cardId) ? 'cards/topple' : `cards/${cardId}`)
}

export function vignetteArt(cardId: number): string {
    return art(isTopple(cardId) ? 'vignettes/topple' : `vignettes/${cardId}`)
}

export function favorArt(empire: Empire): string {
    return art(`favors/${empire}`)
}

export function wazirArt(region: Region): string {
    return art(`wazirs/${region}`)
}

export function wazirPortraitArt(region: Region): string {
    return art(`wazirs/${region}-portrait`)
}

export function modeArt(mode: Mode): string {
    return art(`icons/mode-${mode}`)
}

export function starArt(mode: Mode): string {
    return art(`icons/star-${mode}`)
}

export function regimeArt(mode: Mode): string {
    return art(`regimes/${mode}`)
}

const PORTRAITS: Partial<Record<Color, string>> = {
    [Color.White]: 'portraits/white',
    [Color.Black]: 'portraits/black',
    [Color.Orange]: 'portraits/orange',
    [Color.Yellow]: 'portraits/yellow',
    [Color.Purple]: 'portraits/purple'
}

// The Afghan nobles of the player cards, one to a color.
export function portraitArt(color: Color): string {
    return art(PORTRAITS[color] ?? 'portraits/white')
}

export const MAP_ART = { wide: art('map/wide'), tall: art('map/tall') }
export const PAPER_ART = art('paper')

export function mastheadArt(mode: Mode): string {
    return art(`news/${mode}`)
}

export function columnHeadArt(column: NewsColumn): string {
    return art(`news/${column}`)
}

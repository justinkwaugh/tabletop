import InterVariableLatin from './Inter-Variable-Latin.woff2'
import RobotoCondensedBold from './RobotoCondensed-Bold-Latin.woff2'

// The table's two families, each face self-hosted as WOFF2 with its OFL text beside it. Inter
// sets every word of the interface, one variable face for every weight; Roboto Condensed bold
// sets the map's figures and names. Neither licence reserves its name, so both ship as their
// Latin faces: Inter cut to Basic Latin, Latin-1, general punctuation, currency signs, arrows and
// the minus sign (subset-font, harfbuzz). Every family is named for the title, so it never meets
// another game's copy of the same font.

/** Every word of the interface. */
export const UiFamily = 'WC Inter'
/** The map's figures and names. */
export const FiguresFamily = 'WC Roboto Condensed'

export type TableFace = { family: string; url: string; weight: string; style: 'normal' | 'italic' }

export const FontFaces: readonly TableFace[] = [
    { family: UiFamily, url: InterVariableLatin, weight: '100 900', style: 'normal' },
    { family: FiguresFamily, url: RobotoCondensedBold, weight: '700', style: 'normal' }
]

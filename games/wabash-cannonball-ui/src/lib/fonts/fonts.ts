import PlayfairDisplay from './PlayfairDisplay.woff2'
import OldStandardRegular from './OldStandard-Regular-Latin.woff2'
import OldStandardItalic from './OldStandard-Italic-Latin.woff2'
import OldStandardBold from './OldStandard-Bold-Latin.woff2'
import RobotoCondensedBold from './RobotoCondensed-Bold-Latin.woff2'

// The table's three families, each face self-hosted as WOFF2 with its OFL text beside it.
// Playfair Display reserves its name, so it ships whole: one variable face for every weight.
// Old Standard TT and Roboto Condensed reserve none, and ship as their Latin faces (Roboto
// Condensed as its bold alone). Every family is named for the title, so it never meets another
// game's copy of the same font.

/** Headings, names and figures. */
export const DisplayFamily = 'WC Playfair'
/** Text. */
export const TextFamily = 'WC Old Standard'
/** The map's figures and names. */
export const FiguresFamily = 'WC Roboto Condensed'

export type TableFace = { family: string; url: string; weight: string; style: 'normal' | 'italic' }

export const FontFaces: readonly TableFace[] = [
    { family: DisplayFamily, url: PlayfairDisplay, weight: '400 900', style: 'normal' },
    { family: TextFamily, url: OldStandardRegular, weight: '400', style: 'normal' },
    { family: TextFamily, url: OldStandardItalic, weight: '400', style: 'italic' },
    { family: TextFamily, url: OldStandardBold, weight: '700', style: 'normal' },
    { family: FiguresFamily, url: RobotoCondensedBold, weight: '700', style: 'normal' }
]

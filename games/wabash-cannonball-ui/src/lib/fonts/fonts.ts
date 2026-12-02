import PlayfairDisplay from './PlayfairDisplay.woff2'
import OldStandardRegular from './OldStandard-Regular-Latin.woff2'
import OldStandardItalic from './OldStandard-Italic-Latin.woff2'
import OldStandardBold from './OldStandard-Bold-Latin.woff2'

// The table's two families, each face self-hosted as WOFF2 with its OFL text beside it.
// Playfair Display reserves its name, so it ships whole: one variable face for every weight.
// Old Standard TT reserves none, and ships as its Latin faces. Both families are named for the
// title, so they never meet another game's copy of the same font.

/** Headings, names and figures. */
export const DisplayFamily = 'WC Playfair'
/** Text. */
export const TextFamily = 'WC Old Standard'

export type TableFace = { family: string; url: string; weight: string; style: 'normal' | 'italic' }

export const FontFaces: readonly TableFace[] = [
    { family: DisplayFamily, url: PlayfairDisplay, weight: '400 900', style: 'normal' },
    { family: TextFamily, url: OldStandardRegular, weight: '400', style: 'normal' },
    { family: TextFamily, url: OldStandardItalic, weight: '400', style: 'italic' },
    { family: TextFamily, url: OldStandardBold, weight: '700', style: 'normal' }
]

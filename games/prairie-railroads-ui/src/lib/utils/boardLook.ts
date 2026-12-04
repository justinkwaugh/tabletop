import type { BoardLookPreference } from '@tabletop/prairie-railroads'
import { landHalo } from './ground.js'

// The player's board look (`PrairieGameSession.boardLook`) picks the ground: classic, the default
// (the hatched surround and flat land drawn before the atlas), or the atlas (Kansas washed from
// shortgrass to tallgrass among parchment neighbours, with rivers, the Flint Hills and their
// names). Both stand in the same frame and margin; everything else on the map is the same in both.

// The halo under a place's name standing at x: the land under it, so a river passing beneath is
// covered on the atlas.
export function nameHalo(look: BoardLookPreference, x: number): string {
    return look === 'atlas' ? landHalo(x) : 'var(--pr-land)'
}

// The grid's lines: a faint ink wash, which reads the same across the atlas's wash, or classic's
// pale line on its flat land.
export const GRID_LINE: Readonly<
    Record<BoardLookPreference, Readonly<{ stroke: string; opacity: number }>>
> = {
    atlas: { stroke: 'var(--pr-ink)', opacity: 0.12 },
    classic: { stroke: 'var(--pr-ground-grid-line)', opacity: 1 }
}

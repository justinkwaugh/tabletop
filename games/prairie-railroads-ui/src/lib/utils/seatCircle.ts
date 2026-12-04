import { Color } from '@tabletop/common'

// The initial's ink inside a seat circle, set here and only for the circles: the cream of the
// seats' own text pair is below AA on the pink, grey and teal. The navy frame meets AA on every
// seat but the grey, which takes the palette white (`palette.spec.ts` checks each ratio).
export function seatCircleInk(color: Color | undefined): string {
    return color === Color.Gray ? 'var(--pr-white)' : 'var(--pr-frame)'
}

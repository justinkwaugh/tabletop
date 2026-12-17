import type { BoundingBox, Point } from '@tabletop/common'

/**
 * Large words in an empty part of the board, in map units, such as PROTOTYPE for a title still
 * being tried: on the board, sized to fill the ``area``'s width, centred in it; on the map alone,
 * along ``line`` beside the map, sized to its length.
 */
export type MapWatermark = { text: string; area: BoundingBox; line: { from: Point; to: Point } }

/** A bold character runs about this much of the font size wide, with its spacing. */
const CharacterWidth = 0.75

/** Where the watermark's text centres, its font size and its angle in degrees. */
export function watermarkPlacement(
    { text, area, line }: MapWatermark,
    onBoard: boolean
): { at: Point; size: number; angle: number } {
    if (onBoard)
        return {
            at: { x: area.x + area.width / 2, y: area.y + area.height / 2 },
            size: Math.min(area.width / (CharacterWidth * text.length), area.height * 0.8),
            angle: 0
        }
    const dx = line.to.x - line.from.x
    const dy = line.to.y - line.from.y
    return {
        at: { x: (line.from.x + line.to.x) / 2, y: (line.from.y + line.to.y) / 2 },
        size: Math.hypot(dx, dy) / (CharacterWidth * text.length),
        angle: (Math.atan2(dy, dx) * 180) / Math.PI
    }
}

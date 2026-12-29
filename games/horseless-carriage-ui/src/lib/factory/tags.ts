import { overlap, type Box } from './floorShape.js'

export type Tag = Box & { id: string; text: string }

// On screen, whatever the scale of the floor.
export const TAG = { font: 15.5, height: 24, letter: 6.1, padding: 9, lap: 5 }

/** Puts a tag at a corner of each piece, where it covers the least of the others. */
export function placeTags(
    needs: readonly { id: string; box: Box; text: string }[],
    pieces: ReadonlyMap<string, Box>,
    bounds: Box,
    scale: number
): Tag[] {
    return needs.reduce<Tag[]>((tags, { id, box, text }) => {
        const width = (text.length * TAG.letter + 2 * TAG.padding) / scale
        const height = TAG.height / scale
        const lap = TAG.lap / scale
        const others = [
            ...[...pieces].filter(([pieceId]) => pieceId !== id).map(([, other]) => other),
            ...tags
        ]
        const hidden = (tag: Box) =>
            2 * (width * height - overlap(tag, bounds)) +
            others.reduce((sum, other) => sum + overlap(tag, other), 0)
        // Whole squares of a pixel, so that corners which are equally good stay in this order.
        const cost = (tag: Box) => Math.round(hidden(tag))
        const [best] = [box.y - height + lap, box.y + box.height - lap]
            .flatMap((y) =>
                [box.x, box.x + box.width - width].map((x) => ({ x, y, width, height }))
            )
            .toSorted((a, b) => cost(a) - cost(b))
        return [...tags, { ...best, id, text }]
    }, [])
}

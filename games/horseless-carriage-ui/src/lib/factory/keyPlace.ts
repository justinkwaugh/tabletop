import { overlap, type Box } from './floorShape.js'

export type KeyPlace = Box & { isColumn: boolean }

const clamp = (value: number, low: number, high: number) => Math.max(low, Math.min(high, value))

/**
 * Where a line of keys goes beside a piece: a row above or below it or a column at its side, all of
 * it in sight and clear of the zoom buttons, where it covers the least.
 */
export function placeKeys({
    piece,
    long,
    short,
    apart,
    view,
    corner,
    others
}: {
    piece: Box
    long: number
    short: number
    /** From the piece to the keys. */
    apart: number
    /** What is on screen. */
    view: Box
    /** The zoom buttons, which lie over the keys. */
    corner: Box
    /** What the keys had better not cover. */
    others: readonly Box[]
}): KeyPlace {
    const across = piece.x + (piece.width - long) / 2
    const down = piece.y + (piece.height - long) / 2
    const row = { width: long, height: short, isColumn: false }
    const column = { width: short, height: long, isColumn: true }
    const wanted: KeyPlace[] = [
        { ...row, x: across, y: piece.y - apart - short },
        { ...row, x: across, y: piece.y + piece.height + apart },
        { ...column, x: piece.x + piece.width + apart, y: down },
        { ...column, x: piece.x - apart - short, y: down }
    ]
    // Keys stay with a piece that has been pushed out of sight.
    if (overlap(piece, view) === 0) return wanted[0]

    const inView = (spot: KeyPlace): KeyPlace => ({
        ...spot,
        x: clamp(spot.x, view.x, view.x + view.width - spot.width),
        y: clamp(spot.y, view.y, view.y + view.height - spot.height)
    })
    const spots = wanted.flatMap((spot) => {
        const seen = inView(spot)
        const places =
            overlap(seen, corner) === 0
                ? [seen]
                : [
                      seen,
                      inView({ ...seen, x: corner.x - seen.width }),
                      inView({ ...seen, y: corner.y + corner.height })
                  ]
        return places.map((place) => ({
            place,
            moved: Math.abs(place.x - spot.x) + Math.abs(place.y - spot.y)
        }))
    })
    const cost = ({ place, moved }: (typeof spots)[number]) => {
        const outside = place.width * place.height - overlap(place, view)
        return (
            (outside + overlap(place, corner)) * 100 +
            overlap(place, piece) +
            others.reduce((sum, other) => sum + overlap(place, other), 0) +
            moved * short * 0.1
        )
    }
    return spots.reduce((best, spot) => (cost(spot) < cost(best) ? spot : best)).place
}

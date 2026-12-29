type Box = { left: number; right: number; top: number; bottom: number }
type Place = { x: number; y: number; width: number; height: number }

const MARGIN = 10
// The art is still sharp at the widest; the least worth standing beside the panel for.
const WIDEST = 230
const READABLE = 180

// Where a card is drawn large to read, and how large: beside the panel it lies in, hiding none of
// the others, or where that leaves too little room, over the panel on whichever side of the card
// has the most. `long` is a card's height for a width of 1.
export function closeLookPlace(
    card: Box,
    panel: Box,
    screen: { width: number; height: number },
    long: number
): Place {
    const whole = { left: 0, right: screen.width, top: 0, bottom: screen.height }
    const sidesOf = (box: Box): Box[] => [
        { ...whole, right: box.left },
        { ...whole, left: box.right }
    ]
    const widthIn = (room: Box) =>
        Math.min(
            WIDEST,
            room.right - room.left - 2 * MARGIN,
            (room.bottom - room.top - 2 * MARGIN) / long
        )
    const besideCard = [
        { ...whole, bottom: card.top },
        { ...whole, top: card.bottom },
        ...sidesOf(card)
    ]
    const room =
        sidesOf(panel).find((side) => widthIn(side) >= READABLE) ??
        besideCard.reduce((best, side) => (widthIn(side) > widthIn(best) ? side : best))

    const width = widthIn(room)
    const height = width * long
    const nearest = (from: number, to: number, size: number, start: number, end: number) =>
        Math.max(start + MARGIN, Math.min(end - size - MARGIN, (from + to - size) / 2))
    return {
        x: nearest(card.left, card.right, width, room.left, room.right),
        y: nearest(card.top, card.bottom, height, room.top, room.bottom),
        width,
        height
    }
}

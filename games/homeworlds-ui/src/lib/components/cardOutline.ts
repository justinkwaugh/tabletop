import type { Point } from '@tabletop/common'

// The player card's corner radius.
export const CARD_RADIUS = 12

// The centre of the socket bitten from the card's top right corner for the turn token: set so
// the socket's edge meets the corner, and no sliver of the card is left there.
export function socketCentre(width: number, socket: number): Point {
    const corner = socket * Math.SQRT1_2
    return { x: width - corner, y: corner }
}

// The card's outline as an SVG path: a rounded rectangle with the socket bitten from its top
// right corner. `inset` draws it that far inside the card, so a rim stroked along it lies within.
export function cardOutline(width: number, height: number, socket: number, inset = 0): string {
    const centre = socketCentre(width, socket)
    const left = inset
    const top = inset
    const right = width - inset
    const bottom = height - inset
    const corner = CARD_RADIUS - inset
    const bite = socket + inset
    // Where the socket's edge meets the top and the right side.
    const topX = centre.x - Math.sqrt(bite ** 2 - (centre.y - top) ** 2)
    const rightY = centre.y + Math.sqrt(bite ** 2 - (right - centre.x) ** 2)
    // Round the socket's inner side, from the top to the right side, against the clock.
    const from = Math.atan2(top - centre.y, topX - centre.x)
    const to = Math.atan2(rightY - centre.y, right - centre.x)
    const turn = (((from - to) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI)
    const large = turn > Math.PI ? 1 : 0
    return [
        `M${left} ${top + corner}`,
        `A${corner} ${corner} 0 0 1 ${left + corner} ${top}`,
        `L${topX} ${top}`,
        `A${bite} ${bite} 0 ${large} 0 ${right} ${rightY}`,
        `L${right} ${bottom - corner}`,
        `A${corner} ${corner} 0 0 1 ${right - corner} ${bottom}`,
        `L${left + corner} ${bottom}`,
        `A${corner} ${corner} 0 0 1 ${left} ${bottom - corner}`,
        'Z'
    ].join(' ')
}

// How far from the card's left the socket's edge lies at height `y`, for a rule across the card
// that stops at the socket.
export function socketEdgeAt(width: number, socket: number, y: number): number {
    const centre = socketCentre(width, socket)
    const rise = y - centre.y
    if (Math.abs(rise) >= socket) return width
    return centre.x - Math.sqrt(socket ** 2 - rise ** 2)
}

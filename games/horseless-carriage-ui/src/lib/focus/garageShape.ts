/** How far the shutter of a garage is drawn up, in the units of its picture. */
export const SHUT = 0
export const OPEN = 104

/** Where the car stands, and how far off it seems before it rolls to the door. */
export const CAR = { x: 61, y: 126, near: 1, far: 0.8 }

export function shutterAt(raised: number): string {
    return `translate(0 ${-raised})`
}

export function carAt(scale: number): string {
    return `translate(${CAR.x} ${CAR.y}) scale(${scale})`
}

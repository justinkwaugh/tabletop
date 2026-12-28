export type Box = {
    readonly x: number
    readonly y: number
    readonly width: number
    readonly height: number
}

export function centeredOn(middle: number, box: Box, least: number): Box {
    const half = Math.max(middle - box.x, box.x + box.width - middle, least / 2)
    return { ...box, x: middle - half, width: half * 2 }
}

export function framed(box: Box, height: number, top: number): Box {
    const y = Math.max(Math.min(top, box.y), box.y + box.height - height)
    return { ...box, y, height }
}

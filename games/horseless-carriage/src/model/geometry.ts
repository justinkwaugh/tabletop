import * as Type from 'typebox'

export type Cell = Type.Static<typeof Cell>
export const Cell = Type.Object({ x: Type.Integer(), y: Type.Integer() })

export type Rect = Type.Static<typeof Rect>
export const Rect = Type.Object({
    x: Type.Integer(),
    y: Type.Integer(),
    width: Type.Integer(),
    height: Type.Integer()
})

export type Rotation = Type.Static<typeof Rotation>
export const Rotation = Type.Union([
    Type.Literal(0),
    Type.Literal(1),
    Type.Literal(2),
    Type.Literal(3)
])
export const ROTATIONS = [0, 1, 2, 3] as const

// The top left cell of the footprint. A piece is mirrored left to right before it is turned, each
// rotation by a quarter clockwise.
export type Placement = Type.Static<typeof Placement>
export const Placement = Type.Object({
    x: Type.Integer(),
    y: Type.Integer(),
    rotation: Rotation,
    mirrored: Type.Boolean()
})

export enum Side {
    Top = 'top',
    Right = 'right',
    Bottom = 'bottom',
    Left = 'left'
}

export const SIDES = [Side.Top, Side.Right, Side.Bottom, Side.Left] as const

const STEPS: Record<Side, Cell> = {
    [Side.Top]: { x: 0, y: -1 },
    [Side.Right]: { x: 1, y: 0 },
    [Side.Bottom]: { x: 0, y: 1 },
    [Side.Left]: { x: -1, y: 0 }
}

type Size = { width: number; height: number }

export function cellKey({ x, y }: Cell): string {
    return `${x},${y}`
}

export function neighbor({ x, y }: Cell, side: Side): Cell {
    const step = STEPS[side]
    return { x: x + step.x, y: y + step.y }
}

export function opposite(side: Side): Side {
    return SIDES[(SIDES.indexOf(side) + 2) % SIDES.length]
}

export function footprint({ width, height }: Size, { x, y, rotation }: Placement): Rect {
    return rotation % 2 === 0 ? { x, y, width, height } : { x, y, width: height, height: width }
}

export function cellsOf({ x, y, width, height }: Rect): Cell[] {
    return Array.from({ length: width * height }, (_unused, index) => ({
        x: x + (index % width),
        y: y + Math.floor(index / width)
    }))
}

export function contains(rect: Rect, { x, y }: Cell): boolean {
    return x >= rect.x && x < rect.x + rect.width && y >= rect.y && y < rect.y + rect.height
}

/** The cells just outside one side of a rectangle. */
export function cellsBeside(rect: Rect, side: Side): Cell[] {
    switch (side) {
        case Side.Top:
            return cellsOf({ ...rect, y: rect.y - 1, height: 1 })
        case Side.Bottom:
            return cellsOf({ ...rect, y: rect.y + rect.height, height: 1 })
        case Side.Left:
            return cellsOf({ ...rect, x: rect.x - 1, width: 1 })
        case Side.Right:
            return cellsOf({ ...rect, x: rect.x + rect.width, width: 1 })
    }
}

export function placedSide(side: Side, { rotation, mirrored }: Placement): Side {
    const isSideways = side === Side.Left || side === Side.Right
    const start = mirrored && isSideways ? opposite(side) : side
    return SIDES[(SIDES.indexOf(start) + rotation) % SIDES.length]
}

/** Where a part of a piece, given in the piece's own cells, lies once the piece is placed. */
export function placedPart(part: Rect, size: Size, placement: Placement): Rect {
    let { width, height } = size
    let { x, y, width: partWidth, height: partHeight } = part
    if (placement.mirrored) x = width - x - partWidth
    for (let turn = 0; turn < placement.rotation; turn++) {
        ;[x, y] = [height - y - partHeight, x]
        ;[partWidth, partHeight] = [partHeight, partWidth]
        ;[width, height] = [height, width]
    }
    return { x: placement.x + x, y: placement.y + y, width: partWidth, height: partHeight }
}

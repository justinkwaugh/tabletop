export const WONDER_ROWS = [4, 4, 4, 5, 5, 5, 5, 6, 6, 6, 6, 6, 7, 7, 7] as const

export const ROW_POINTS = 10
export const NEUTRAL_BRICKS = 33
export const SOLO_TURNS = 20

export const CHEAP_BRICKS = 17
export const FIRST_BRICK_COST = { cheap: 1, dear: 2 } as const
export const IRRIGATION_BRICK = 45

export const LAST_BRICK: Record<number, number> = { 1: 83, 2: 62, 3: 66, 4: 69, 5: 76, 6: 83 }

export function rowOfBrick(index: number): number {
    let before = 0
    for (const [row, size] of WONDER_ROWS.entries()) {
        before += size
        if (index < before) return row
    }
    return WONDER_ROWS.length - 1
}

export function startOfRow(row: number): number {
    return WONDER_ROWS.slice(0, row).reduce((sum: number, size) => sum + size, 0)
}

/** In px. */
export interface ScoreTableSize {
    readonly row: number
    readonly head?: number
    readonly column: number
    readonly total: number
    readonly tail?: number
    readonly type: number
    readonly totalType?: number
    readonly mark: number
    readonly dot: number
    readonly block: number
    readonly inline: number
    readonly margin: number
    readonly atHead?: boolean
    readonly place?: { readonly width: number; readonly laurel: number }
    readonly gaps: { readonly mark: number; readonly name: number }
    readonly seat?: { readonly least: number; readonly most: number }
}

/** In px. */
export interface ScoreTableRoom {
    readonly height: number
    readonly rows: number
}

export const ScoreTableBorder = 2

export interface ScoreCell {
    readonly shown: string
    readonly said?: string
    readonly look?: 'lost' | 'none'
}

export interface ScoreTableRow<Column extends string> {
    readonly playerId: string
    readonly cells: Readonly<Record<Column, ScoreCell>>
    readonly total: ScoreCell
    /** R-6.3 Its total is level with another's at the top. */
    readonly level?: boolean
    /** R-6.3 */
    readonly standing?: { readonly place: number; readonly won: boolean }
    /** R-6.3 */
    readonly barrel?: number
    /** R-6.3 None level with it has more. */
    readonly fullest?: boolean
    readonly own?: boolean
}

export function rowsIn(
    { row, head = row, block, margin }: ScoreTableSize,
    { height, rows }: ScoreTableRoom
): { readonly head: number; readonly row: number } {
    const left = height - 2 * (block + ScoreTableBorder + margin)
    const share = left / (head + rows * row)
    return share >= 1
        ? { head, row }
        : { head: Math.floor(head * share), row: Math.floor(row * share) }
}

export interface ScoreColumnView<Column extends string> {
    readonly id: Column
    readonly name: string
    readonly now?: boolean
    readonly pressable?: boolean
}

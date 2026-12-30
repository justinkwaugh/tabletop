type Edges = Pick<DOMRectReadOnly, 'left' | 'right' | 'top' | 'bottom'>

export const TagGap = 4

export function tagTop(
    cell: Edges,
    under: Edges,
    numbers: readonly Edges[],
    tableTop: number
): number {
    const height = under.bottom - under.top
    return coversNumber(under, numbers)
        ? Math.max(-TagGap - height, tableTop - cell.top)
        : under.top - cell.top
}

function coversNumber(under: Edges, numbers: readonly Edges[]): boolean {
    return numbers.some(
        (number) =>
            under.left < number.right &&
            number.left < under.right &&
            under.top < number.bottom &&
            number.top < under.bottom
    )
}

// A sheet of pre-rendered looks, as scripts/render-looks.mjs writes each in this folder. Sizes and
// anchors are in cell widths.
export type PieceLook = {
    // The look's top-left corner from the piece's anchor, and its size.
    x: number
    y: number
    width: number
    height: number
    // Its top-left corner on the sheet.
    sheetX: number
    sheetY: number
}

export type LookSheet = {
    url: string
    width: number
    height: number
    looks: Record<string, PieceLook>
}

export interface OpenStep {
    readonly picks: readonly { readonly target: string }[]
    readonly picked: readonly string[]
    readonly rows: readonly { readonly picked: boolean; readonly press?: unknown }[]
    readonly popup?: object
    readonly asks?: number
    readonly full?: boolean
}

/**
 * Where the last press can't send, the send waits for its own: a press records one Action, and no
 * reactive loop sends one.
 */
export function nothingLeft({ picks, picked, rows, popup, asks = 0, full = false }: OpenStep) {
    return (
        popup === undefined &&
        asks === 0 &&
        (full || picks.every(({ target }) => picked.includes(target))) &&
        rows.every((row) => row.picked || row.press === undefined)
    )
}

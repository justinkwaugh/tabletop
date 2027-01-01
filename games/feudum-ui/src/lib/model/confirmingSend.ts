export interface SendPreview {
    /** R-X.2 */
    readonly revealsInfo?: boolean
}

export const CantBeUndone = "can't be undone"

/** R-X.2 An auto selection never completes a send, and picks whose send failed wait for a press. */
export function sendsOnPress(
    draft: { readonly allManual: boolean; readonly sendFailed?: boolean },
    preview?: SendPreview
): boolean {
    return draft.allManual && !draft.sendFailed && !preview?.revealsInfo
}

/** R-X.2 */
export function primaryLabel(actionName: string, preview?: SendPreview): string {
    return preview?.revealsInfo ? `${actionName} · ${CantBeUndone}` : actionName
}

export interface SendPreview {
    /** R-X.2 */
    readonly revealsInfo?: boolean
}

export const CantBeUndone = "can't be undone"

/** R-X.2 An auto selection never completes a send. */
export function sendsOnPress(
    draft: { readonly allManual: boolean },
    preview?: SendPreview
): boolean {
    return draft.allManual && !preview?.revealsInfo
}

/** R-X.2 */
export function primaryLabel(actionName: string, preview?: SendPreview): string {
    return preview?.revealsInfo ? `${actionName} · ${CantBeUndone}` : actionName
}

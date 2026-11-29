export type TurnLabel =
    | { kind: 'history' }
    | { kind: 'end' }
    | { kind: 'yours' }
    | { kind: 'seat'; playerId: string }
    | { kind: 'none' }

export type TurnView = {
    viewingHistory: boolean
    ended: boolean
    myTurn: boolean
    actingPlayerId: string | undefined
}

// What the turn header names: History View, the end, the viewer's own turn, or whose turn it is.
export function turnLabel(view: TurnView): TurnLabel {
    if (view.viewingHistory) {
        return { kind: 'history' }
    }
    if (view.ended) {
        return { kind: 'end' }
    }
    if (view.myTurn) {
        return { kind: 'yours' }
    }
    return view.actingPlayerId ? { kind: 'seat', playerId: view.actingPlayerId } : { kind: 'none' }
}

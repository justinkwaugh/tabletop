import * as Type from 'typebox'
import type { FocusTrack, HydratedHorselessGameState } from './gameState.js'

export type FocusReport = Type.Static<typeof FocusReport>
export const FocusReport = Type.Object({
    before: Type.Array(Type.String()),
    after: Type.Array(Type.String())
})

/** The most Gantt charts choose first; ties go to the higher engineering focus. */
export function focusOrder(state: HydratedHorselessGameState): string[] {
    return state
        .inEngineeringOrder()
        .toSorted((a, b) => b.gantt - a.gantt)
        .map(({ playerId }) => playerId)
}

export function openFocus(state: HydratedHorselessGameState) {
    state.focus = { slots: state.players.map(() => null), passed: [] }
}

export function focusTrack(state: HydratedHorselessGameState): FocusTrack {
    if (!state.focus) throw Error('Nobody is setting their focus')
    return state.focus
}

// A player who takes a slot gives up their charts, so the order is read from those left to choose.
export function nextToFocus(state: HydratedHorselessGameState): string | undefined {
    const { slots, passed } = focusTrack(state)
    return focusOrder(state).find(
        (playerId) => !slots.includes(playerId) && !passed.includes(playerId)
    )
}

export function settledOrder(state: HydratedHorselessGameState): string[] {
    const { slots } = focusTrack(state)
    const waiting = state.engineeringOrder.filter((playerId) => !slots.includes(playerId))
    return slots.map((playerId) => {
        const settled = playerId ?? waiting.shift()
        if (settled === undefined) throw Error('Every slot goes to a player')
        return settled
    })
}

export function settleFocus(state: HydratedHorselessGameState): FocusReport {
    const before = [...state.engineeringOrder]
    const after = settledOrder(state)
    state.turnManager.turnOrder = after
    state.focus = undefined
    return { before, after: [...after] }
}

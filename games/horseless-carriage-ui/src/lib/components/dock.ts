import { getContext, setContext } from 'svelte'

// Under a board that fills the screen, a step shows less of itself.
const DOCK = Symbol('dock')

export function layDock() {
    setContext(DOCK, true)
}

export function onDock(): boolean {
    return getContext(DOCK) === true
}

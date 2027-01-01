import { getContext, setContext } from 'svelte'

const Key = Symbol('feudum-board-viewport')

type BoardViewport = () => HTMLElement | undefined

export function setBoardViewport(viewport: BoardViewport): void {
    setContext(Key, viewport)
}

/** A table just drawn has none yet, and one with no scaled board has none at all. */
export function getBoardViewport(): BoardViewport {
    return getContext<BoardViewport | undefined>(Key) ?? (() => undefined)
}

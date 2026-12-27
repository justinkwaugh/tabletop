import { getContext, hasContext, setContext, tick } from 'svelte'

/** Where a table keeps its history. */
export interface HistoryPlace {
    /** Whether the player's layout holds the history now. */
    readonly available: boolean
    /** Brings the history to the front of its place, as opening its tab does. */
    open(): void
    /** Something at that place to scroll to, once the history is open. */
    element(): Element | undefined
}

/** Brings a table's history on screen for its controls, which do not know where the table keeps it. */
export class HistoryPanel {
    private place: HistoryPlace | undefined = $state.raw()
    private readonly covers = new Set<() => void>()

    get available(): boolean {
        return this.place?.available ?? false
    }

    /** The table's history is here, until the returned function is called. */
    placeAt(place: HistoryPlace): () => void {
        this.place = place
        return () => {
            if (this.place === place) this.place = undefined
        }
    }

    /** `uncover` clears something that may lie over the history, until the returned function is called. */
    coverWith(uncover: () => void): () => void {
        this.covers.add(uncover)
        return () => {
            this.covers.delete(uncover)
        }
    }

    async show() {
        this.place?.open()
        for (const uncover of this.covers) uncover()
        await tick()
        const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches
        this.place?.element()?.scrollIntoView({
            behavior: still ? 'instant' : 'smooth',
            block: 'nearest',
            inline: 'center'
        })
    }
}

const HISTORY_PANEL = Symbol('history panel')

export function provideHistoryPanel(): HistoryPanel {
    return setContext(HISTORY_PANEL, new HistoryPanel())
}

export function findHistoryPanel(): HistoryPanel | undefined {
    return hasContext(HISTORY_PANEL) ? getContext<HistoryPanel>(HISTORY_PANEL) : undefined
}

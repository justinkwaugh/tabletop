import { goto } from '$app/navigation'
import { seriesFilterSearch, type SeriesFilter } from './seriesLobby'

/** A new tab is a history entry; a changed filter on the same tab replaces it. */
export function showLobbyFilter(next: SeriesFilter, current: SeriesFilter): Promise<void> {
    return goto(seriesFilterSearch(next), {
        replaceState: next.view === current.view,
        noScroll: true,
        keepFocus: true
    })
}

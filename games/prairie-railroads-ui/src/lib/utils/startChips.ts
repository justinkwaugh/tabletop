import { startingCity, type TrackState } from '@tabletop/prairie-railroads'
import type { BoardLayout, StartChipLayout } from './boardLayout.js'

// The start chips the map shows: every chip of a railroad that has not started, and for one that
// has, only its chip at the start city its free first segment left. Each keeps its place.
export function shownStartChips(state: TrackState, layout: BoardLayout): StartChipLayout[] {
    return layout.startChips.filter((chip) => {
        const start = startingCity(state, chip.railroadId)
        return start === undefined || start === chip.cityId
    })
}

import { describe, expect, it } from 'vitest'
import { PRAIRIE_MAP, RailroadId, type TrackState } from '@tabletop/prairie-railroads'
import { boardLayout } from './boardLayout.js'
import { shownStartChips } from './startChips.js'

const layout = boardLayout(PRAIRIE_MAP)

function built(...track: [string, RailroadId][]): TrackState {
    return {
        map: PRAIRIE_MAP,
        track: track.map(([linkId, railroadId]) => ({ linkId, railroadId })),
        westernBuilds: []
    }
}

function names(state: TrackState): string[] {
    return shownStartChips(state, layout)
        .map((chip) => `${chip.railroadId} at ${chip.cityId}`)
        .toSorted()
}

describe('the start chips shown', () => {
    it('are every chip before any railroad starts', () => {
        expect(shownStartChips(built(), layout)).toEqual(layout.startChips)
    })

    it('keep a started railroad’s own chip where it started, and drop its others', () => {
        // KP may start at Leavenworth or Kansas City; it left Kansas City.
        const shown = names(built(['lawrence-kansas-city', RailroadId.KP]))
        expect(shown).toContain('KP at kansas-city')
        expect(shown).not.toContain('KP at leavenworth')
    })

    it('keep every chip of a railroad that has not started', () => {
        const shown = names(built(['lawrence-kansas-city', RailroadId.KP]))
        const mkt = layout.startChips
            .filter((chip) => chip.railroadId === RailroadId.MKT)
            .map((chip) => `${chip.railroadId} at ${chip.cityId}`)
        expect(mkt.length).toBeGreaterThan(1)
        expect(mkt.filter((name) => !shown.includes(name))).toEqual([])
    })

    it('keep the chip where it started, not one where its track reaches another start city', () => {
        // MKT left Kansas City and went on to Paola, another of its start cities.
        const state = built(
            ['ottawa-kansas-city', RailroadId.MKT],
            ['ottawa-paola', RailroadId.MKT]
        )
        const mkt = names(state).filter((name) => name.startsWith('MKT '))
        expect(mkt).toEqual(['MKT at kansas-city'])
    })

    it('stay where they stood when others go', () => {
        const shown = shownStartChips(
            built(['marysville-troy', RailroadId.CRIP], ['lawrence-kansas-city', RailroadId.KP]),
            layout
        )
        for (const chip of shown) {
            expect(layout.startChips).toContainEqual(chip)
        }
    })
})

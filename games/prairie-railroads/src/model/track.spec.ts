import { describe, expect, it } from 'vitest'
import { RailroadId } from '../maps/types.js'
import { built, fixtureMap, trackState } from '../testing/state.js'
import {
    doubleBuilds,
    isDoubleBuild,
    linkOwner,
    railroadCities,
    singleBuilds,
    startingCity,
    trackValue,
    westernBuildBoxes
} from './track.js'

const { CRIP, ATSF, KP } = RailroadId

describe('a single-segment build', () => {
    it('takes an open segment touching a city the railroad’s track reaches', () => {
        const state = trackState(fixtureMap, built(CRIP, 'ash-birch', 'birch-cedar'))
        expect(singleBuilds(state, CRIP).sort()).toEqual(['birch-dogwood', 'cedar-elm'].sort())
    })

    it('takes no second segment at the start city the free first segment left', () => {
        const state = trackState(fixtureMap, built(CRIP, 'ash-birch'))
        expect(startingCity(state, CRIP)).toBe('ash')
        expect(singleBuilds(state, CRIP)).not.toContain('ash-hazel')
        expect(singleBuilds(trackState(fixtureMap, built(KP, 'ash-birch')), KP)).toContain(
            'ash-hazel'
        )
    })

    it('never takes a segment another railroad has built', () => {
        const state = trackState(fixtureMap, [
            ...built(CRIP, 'ash-birch'),
            ...built(ATSF, 'ash-hazel')
        ])
        expect(singleBuilds(state, CRIP)).not.toContain('ash-hazel')
        expect(linkOwner(state, 'ash-hazel')).toBe(ATSF)
    })

    it('builds a one-way segment only from its tail city', () => {
        const atHead = trackState(fixtureMap, built(KP, 'fir-gum'))
        expect(singleBuilds(atHead, KP)).not.toContain('elm-fir')
        expect(singleBuilds(atHead, KP)).not.toContain('gum-hazel')

        const atTail = trackState(fixtureMap, built(KP, 'cedar-elm', 'ash-hazel'))
        expect(singleBuilds(atTail, KP)).toContain('elm-fir')
        expect(singleBuilds(atTail, KP)).toContain('gum-hazel')
    })

    it('needs track to build from', () => {
        expect(singleBuilds(trackState(fixtureMap, []), CRIP)).toEqual([])
    })
})

describe('a double-segment build', () => {
    it('takes two consecutive segments into cities the railroad has not reached', () => {
        const state = trackState(fixtureMap, built(CRIP, 'ash-birch'))
        expect(isDoubleBuild(state, CRIP, ['birch-cedar', 'cedar-elm'])).toBe(true)
        expect(isDoubleBuild(state, CRIP, ['birch-dogwood', 'dogwood-elm'])).toBe(true)
    })

    it('refuses a fork of two segments from one city', () => {
        const state = trackState(fixtureMap, built(CRIP, 'ash-birch'))
        expect(isDoubleBuild(state, CRIP, ['birch-cedar', 'birch-dogwood'])).toBe(false)
        expect(isDoubleBuild(state, CRIP, ['ash-hazel', 'birch-cedar'])).toBe(false)
    })

    it('refuses to end in a city the railroad already reaches', () => {
        const state = trackState(
            fixtureMap,
            built(CRIP, 'ash-birch', 'birch-dogwood', 'dogwood-elm')
        )
        expect(isDoubleBuild(state, CRIP, ['birch-cedar', 'cedar-elm'])).toBe(false)
    })

    it('obeys the arrow of each segment', () => {
        const fromTail = trackState(fixtureMap, built(KP, 'birch-cedar'))
        expect(isDoubleBuild(fromTail, KP, ['cedar-elm', 'elm-fir'])).toBe(true)

        const againstArrow = trackState(fixtureMap, built(KP, 'gum-juniper'))
        expect(isDoubleBuild(againstArrow, KP, ['fir-gum', 'elm-fir'])).toBe(false)
        expect(doubleBuilds(againstArrow, KP).some(([first]) => first === 'gum-hazel')).toBe(false)
    })
})

describe('a Western Build', () => {
    it('is open to the railroad that built its box’s segment', () => {
        expect(westernBuildBoxes(trackState(fixtureMap, built(CRIP, 'ash-birch')), CRIP)).toEqual([
            'west-a'
        ])
        expect(westernBuildBoxes(trackState(fixtureMap, built(CRIP, 'birch-cedar')), CRIP)).toEqual(
            []
        )
    })

    it('is one per railroad', () => {
        const state = trackState(fixtureMap, built(CRIP, 'ash-birch', 'ash-hazel'), [
            { boxId: 'west-a', railroadId: CRIP }
        ])
        expect(westernBuildBoxes(state, CRIP)).toEqual([])
    })
})

describe('a railroad’s value', () => {
    it('is $5 for each segment and $25 for a Western Build', () => {
        const state = trackState(fixtureMap, built(CRIP, 'ash-birch', 'birch-cedar', 'cedar-elm'), [
            { boxId: 'west-a', railroadId: CRIP }
        ])
        expect(trackValue(state, CRIP)).toBe(3 * 5 + 25)
        expect(trackValue(state, ATSF)).toBe(0)
    })
})

describe('a railroad’s network', () => {
    it('is every city its track touches', () => {
        const state = trackState(fixtureMap, built(CRIP, 'ash-birch', 'birch-cedar'))
        expect([...railroadCities(state, CRIP)].sort()).toEqual(['ash', 'birch', 'cedar'])
    })
})

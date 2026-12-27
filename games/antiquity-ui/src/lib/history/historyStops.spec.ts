// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { ActionSource } from '@tabletop/common'
import { isRevealCities, isSetOrderOfPlay, isSufferFamine } from '@tabletop/antiquity'
import { scenarioActions } from '../../testing/scenarios.js'
import { haltsHistory, sinceLastHalt } from './historyStops.js'

const played = scenarioActions('famine-graves')
const passesBy = ({ source }: (typeof played)[number]) => source === ActionSource.System

describe('stepping through a game', () => {
    it('halts where the cities are shown, once the order of play is known', () => {
        const order = played.findIndex(isSetOrderOfPlay)
        expect(haltsHistory(played[order])).toBe(true)
        expect(isRevealCities(played[order - 1])).toBe(true)
        expect(haltsHistory(played[order - 1])).toBe(false)
    })

    it('halts on a famine only when it dug a grave', () => {
        const famines = played.filter(isSufferFamine)
        const dug = famines.filter(({ metadata }) =>
            metadata?.players.some(({ graves }) => graves > 0)
        )
        expect(dug.length).toBeGreaterThan(0)
        expect(dug.length).toBeLessThan(famines.length)
        expect(famines.filter(haltsHistory)).toEqual(dug)
    })

    it('tells every action in exactly one step', () => {
        const passes = (action: (typeof played)[number]) =>
            !haltsHistory(action) && passesBy(action)
        const steps = []
        let rest = played
        while (rest.length > 0) {
            const step = sinceLastHalt(rest, passes)
            steps.unshift(...step)
            rest = rest.slice(0, rest.length - step.length)
        }
        expect(steps).toEqual(played)
    })
})

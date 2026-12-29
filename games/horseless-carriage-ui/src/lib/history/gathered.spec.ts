// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { Dimension, StationType } from '@tabletop/horseless-carriage'
import { gathered } from './gathered.js'

const built = (playerId: string, stations: StationType[], arrows: Dimension[] = []) => ({
    playerId,
    stations,
    arrows,
    expanded: true
})

describe('gathered', () => {
    it('tells what several players built alike once, in whatever order they did', () => {
        const groups = gathered([
            built('a', [StationType.Research, StationType.Planning]),
            built('b', [StationType.Planning, StationType.Research])
        ])
        expect(groups.map(({ playerIds }) => playerIds)).toEqual([['a', 'b']])
    })

    it('has those who only added floor, or nothing, at the end', () => {
        const groups = gathered([
            built('a', []),
            { ...built('b', []), expanded: false },
            built('c', [StationType.Engine]),
            built('d', []),
            built('e', [], [Dimension.Speed])
        ])
        expect(groups.map(({ playerIds }) => playerIds)).toEqual([['c'], ['e'], ['a', 'd'], ['b']])
    })
})

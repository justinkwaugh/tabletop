// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { Dimension, cellKey, vehicleCounts } from '@tabletop/horseless-carriage'
import { scenario } from '../../testing/scenarios.js'
import { changedNiches } from './marketScenes.svelte.js'
import { shuttersBetween } from './garageDoors.svelte.js'
import { slidesBetween } from './trackMarkers.svelte.js'

describe('what moves on the market', () => {
    it('is only where buyers or sparks came or went', () => {
        const before = scenario('selling-year-4')
        const after = scenario('selling-year-4')
        expect(changedNiches(before, after)).toEqual([])
        const [{ x, y }] = after.market
        const niche = after.openNiche(x, y)
        niche.buyers = { ...vehicleCounts(), family: niche.buyers.family + 1 }
        expect(changedNiches(before, after).map(cellKey)).toEqual([cellKey({ x, y })])
    })
})

describe('what slides on the research tracks', () => {
    it('is the marker moved, and those that make room for it', () => {
        const before = scenario('research-year-4')
        const after = scenario('research-year-4')
        expect(slidesBetween(before, after)).toEqual([])
        const [player] = after.players
        player.research = {
            ...player.research,
            [Dimension.Speed]: player.level(Dimension.Speed) + 1
        }
        const keys = slidesBetween(before, after).map(({ key }) => key)
        expect(keys).toContain(`${player.playerId}:${Dimension.Speed}`)
        expect(keys.every((key) => key.endsWith(`:${Dimension.Speed}`))).toBe(true)
    })

    it('is the minimum when it rises', () => {
        const before = scenario('research-year-4')
        const after = scenario('research-year-4')
        after.minimums = { ...after.minimums, [Dimension.Range]: after.minimums.range + 1 }
        expect(slidesBetween(before, after).map(({ key }) => key)).toEqual(['minimum:range'])
    })
})

describe('which garages open or shut', () => {
    it('is the one taken, or given back', () => {
        const before = [null, 'ann', null]
        const after = ['bo', 'ann', null]
        expect(shuttersBetween(before, after)).toEqual([{ slot: 0, opens: true }])
        expect(shuttersBetween(after, before)).toEqual([{ slot: 0, opens: false }])
        expect(shuttersBetween(after, after)).toEqual([])
    })
})

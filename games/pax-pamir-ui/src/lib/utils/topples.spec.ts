import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import type { GameAction } from '@tabletop/common'
import { topplesGone, type PaxGameState } from '@tabletop/pax-pamir'
import { ToppleEnd, toppleEnds } from './topples.js'

function scenario(name: string): { state: PaxGameState; actions: GameAction[] } {
    const file = new URL(`../../scenarios/${name}.json`, import.meta.url)
    return JSON.parse(readFileSync(file, 'utf8'))
}

describe('how the Topples ended', () => {
    it.each(['after-a-failed-topple', 'nation-building', 'game-end', 'game-end-on-stars'])(
        'is told for every one that is gone in %s',
        (name) => {
            const { state, actions } = scenario(name)
            const ends = toppleEnds(actions)
            expect(ends).toHaveLength(topplesGone(state))
            const counted = ends.findLast(({ end }) => end !== ToppleEnd.Lapsed)
            expect(counted?.empire).toBe(state.lastSupreme)
        }
    )

    it('is unknown until the history arrives', () => {
        expect(toppleEnds([])).toEqual([])
    })
})

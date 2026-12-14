import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import type { State1839 } from '@tabletop/1839'
import type { Train } from '@tabletop/18xx'
import { Presentation1839 } from './presentation.js'

// A light red position where L7's R4+1 has run a route and its R5, like MSS's PR2+, has not.
const state: State1839 = JSON.parse(
    readFileSync(new URL('../scenarios/r-train-run.json', import.meta.url), 'utf8')
).state
const train = (id: string): Train => {
    const found = state.trainInventory.trains.find((candidate) => candidate.id === id)
    if (!found) throw new Error(`The position holds ${id}`)
    return found
}
const mark = (id: string) => Presentation1839.trainBadgeMark?.(state, train(id))

describe('1839 train marks', () => {
    it('marks an R train that has not yet run a route (§16.3.2.5)', () => {
        expect(mark('1839/R5/23')).toEqual({
            label: 'not yet run',
            description: 'Not yet run: if it rusts first, it stays until it has run a route'
        })
        expect(mark('1839/PR2+/31')?.label).toBe('not yet run')
    })

    it('leaves an R train that has run unmarked', () => {
        expect(state.ranTrainIds).toContain('1839/R4+1/27')
        expect(mark('1839/R4+1/27')).toBeUndefined()
    })

    it('leaves trains other than R trains unmarked', () => {
        const plain = state.trainInventory.trains.find(
            (candidate) => !candidate.definitionId.includes('R')
        )
        if (!plain) throw new Error('The position holds a train other than an R train')
        expect(Presentation1839.trainBadgeMark?.(state, plain)).toBeUndefined()
    })
})

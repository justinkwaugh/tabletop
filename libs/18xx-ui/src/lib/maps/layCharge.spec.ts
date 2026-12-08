import { expect, it } from 'vitest'
import type { TrackRules } from '@tabletop/18xx'
import { historyStateFixture } from '../table/history.fixture.js'
import { layChargeText, nextLayCharges } from './layCharge.js'

const money = (amount: number) => `$${amount}`
const rules = (
    costs: Readonly<Record<string, number | undefined>>
): Pick<TrackRules, 'availableColors' | 'allowance'> => ({
    availableColors: () => Object.keys(costs),
    allowance: (_state, color) => {
        const cost = costs[color]
        return cost === undefined ? { reason: 'Not this colour' } : { cost }
    }
})
const describe = (costs: Readonly<Record<string, number | undefined>>) =>
    layChargeText(nextLayCharges(historyStateFixture(), rules(costs)), money)

it('names the colour and charge of an extra lay that only takes one colour', () => {
    expect(describe({ yellow: 40, green: undefined })).toBe(
        'This yellow tile costs $40 plus terrain'
    )
})

it('gives one charge when every colour the company may lay costs the same', () => {
    expect(describe({ yellow: 20, green: 20 })).toBe('This tile costs $20 plus terrain')
})

it('prices each colour when the charge depends on the tile', () => {
    expect(describe({ yellow: 10, green: 20, brown: 20 })).toBe(
        'This tile costs $10 if yellow, $20 if green or brown, plus terrain'
    )
})

it('says nothing when no lay is charged or none is left', () => {
    expect(describe({ yellow: 0, green: 0 })).toBeUndefined()
    expect(describe({ yellow: undefined, green: undefined })).toBeUndefined()
})

it('asks the rules about yellow as a lay and later colours as upgrades', () => {
    const asked: [string, boolean | undefined][] = []
    nextLayCharges(historyStateFixture(), {
        availableColors: () => ['yellow', 'green'],
        allowance: (_state, color, upgrade) => {
            asked.push([color, upgrade])
            return { cost: 0 }
        }
    })
    expect(asked).toEqual([
        ['yellow', false],
        ['green', true]
    ])
})

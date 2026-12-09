import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { moneyFormat, type HistoryDescription } from '@tabletop/18xx-ui'
import type { GameAction } from '@tabletop/common'
import { describe1839Action } from './history.js'

// Recorded games keep each Action's creation time as text; Actions carry it as a Date.
const recorded = (name: string): GameAction[] =>
    JSON.parse(
        readFileSync(new URL(`../scenarios/${name}.json`, import.meta.url), 'utf8'),
        (key, value) => (key === 'createdAt' ? new Date(value) : value)
    ).actions
const names = {
    companyName: (id: string) => id,
    playerName: (id: string) => id,
    place: (id: string) => id,
    bankName: 'Bank'
}
const shared = (): HistoryDescription => ({ text: 'Shared' })
const describeFirst = (actions: GameAction[], type: string) => {
    const action = actions.find((entry) => entry.type === type)
    if (!action) throw new Error(`The recorded game holds a ${type}`)
    return describe1839Action(action, names, moneyFormat('ƒ'), shared)
}

describe('1839 history', () => {
    const early = recorded('redeem-pool')
    const late = recorded('purple-phase')

    it('reads a stock round’s redemptions as what the director did', () => {
        expect(describeFirst(late, 'RedeemSoldShares')?.text).toMatch(
            /^Redeemed the \d+ \w+ shares? sold$/
        )
        const declined = describeFirst(late, 'DeclineSoldShares')
        expect(declined?.text).toMatch(/^Let \d+ \w+ shares? go$/)
        expect(declined?.detail).toMatch(/^Price ƒ\d+ → ƒ\d+/)
    })

    it('keeps locals taken and nationalizations with the turn that brought them', () => {
        const local = describeFirst(late, 'TakeLocal')
        expect(local?.text).toMatch(/^Took 40% of L\d for (CO|AB|AV|LP|JJB)$/)
        expect(local?.detail).toMatch(/^Par ƒ25, homes at \w+ and \w+$/)
        expect(local?.consequence).toBe(true)
        expect(describeFirst(late, 'DecideNationalization')?.consequence).toBe(true)
    })

    it('leaves other Actions to the family', () => {
        expect(describeFirst(early, 'LayTile')).toBeUndefined()
    })
})

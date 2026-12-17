import { assertExists } from '@tabletop/common'
import { describe, expect, it } from 'vitest'
import { CraftsmanType } from '../components/craftsmen.js'
import { Resource } from '../components/map.js'
import { craftsman, cultureTable, technology } from '../testing/positions.js'
import type { Table } from '../testing/table.js'
import { opensMore, RaisesLeftOpen } from './raisesLeftOpen.js'
import { Ritual, type Offer } from './ritual.js'

// The player's own potter sells for 1 and reaches the only clay; the other player's wood
// carver sells for 3 and reaches two woods, one of them laid by a Shaman. The level 2 monument needs both goods, so the
// level 1 monument's cheapest good, the clay, leaves it nothing.
function withClayToShare() {
    const setup = cultureTable()
    setup.table.edit((state) => {
        state.monuments = [
            { cell: '0,4', playerId: setup.me, level: 1 },
            { cell: '0,2', playerId: setup.me, level: 2 }
        ]
        state.craftsmen = [
            craftsman(CraftsmanType.Potter, setup.me, '1,4'),
            craftsman(CraftsmanType.WoodCarver, setup.other, '3,3')
        ]
        state.technologies = [
            technology(CraftsmanType.Potter, setup.me, 1),
            technology(CraftsmanType.WoodCarver, setup.other, 3)
        ]
        state.resourceTiles = [{ cell: '4,3', resource: Resource.Wood }]
    })
    return setup
}

function raising(table: Table, playerId: string, cell: string) {
    const state = table.hydrated
    const monument = state.monumentAt(cell)
    assertExists(monument, `A monument stands at ${cell}`)
    const ritual = new Ritual(state, playerId, monument)
    return {
        ritual,
        offers: ritual.offers(),
        open: new RaisesLeftOpen(state, playerId, ritual, monument),
        monumentAt: (at: string) => {
            const other = state.monumentAt(at)
            assertExists(other, `A monument stands at ${at}`)
            return other
        }
    }
}

const makers = (goods: readonly Offer[] | undefined) =>
    goods?.map((offer) => offer.good.craftsmanId)
const cells = (monuments: readonly { cell: string }[]) => monuments.map((each) => each.cell)

describe('goods that leave other monuments raisable', () => {
    it('keeps another monument raisable where the cheapest goods would not', () => {
        const { table, me } = withClayToShare()
        const { ritual, offers, open, monumentAt } = raising(table, me, '0,4')
        const cheapest = ritual.cheapest(offers) ?? []
        expect(makers(cheapest)).toEqual(['potter:1'])
        expect(cells(open.leftOpen(cheapest))).toEqual([])
        expect(open.goodsLeftForIgnoringCattle(cheapest, [monumentAt('0,2')])).toBe(false)
        const kept = open.keepingOpen(offers, []) ?? []
        expect(makers(kept)).toEqual(['woodCarver:1'])
        expect(cells(open.leftOpen(kept))).toEqual(['0,2'])
    })

    it('takes the cheapest goods when they leave as much open', () => {
        const { table, me } = withClayToShare()
        const { ritual, offers, open } = raising(table, me, '0,2')
        expect(makers(open.keepingOpen(offers, []))).toEqual(makers(ritual.cheapest(offers)))
    })

    it('takes the cheapest goods when the cattle they would leave is too little', () => {
        const { table, me } = withClayToShare()
        table.edit((state) => {
            for (const player of state.players) if (player.playerId === me) player.cattle = 6
        })
        const { offers, open, monumentAt } = raising(table, me, '0,4')
        const kept = open.keepingOpen(offers, []) ?? []
        expect(makers(kept)).toEqual(['potter:1'])
        expect(open.goodsLeftForIgnoringCattle(kept, [monumentAt('0,2')])).toBe(false)
    })

    it('says when only cattle holds a monument back', () => {
        const { table, me } = withClayToShare()
        table.edit((state) => {
            state.monuments[1].level = 1
            for (const player of state.players) if (player.playerId === me) player.cattle = 3
        })
        const { ritual, offers, open, monumentAt } = raising(table, me, '0,4')
        const cheapest = ritual.cheapest(offers) ?? []
        expect(cells(open.leftOpen(cheapest))).toEqual([])
        expect(open.goodsLeftForIgnoringCattle(cheapest, [monumentAt('0,2')])).toBe(true)
    })

    it('meets the goods the player asked for, whatever they leave', () => {
        const { table, me } = withClayToShare()
        const { offers, open } = raising(table, me, '0,4')
        const potter = (offer: Offer) => offer.good.craftsmanId === 'potter:1'
        expect(makers(open.keepingOpen(offers, [potter]))).toEqual(['potter:1'])
    })

    it('weighs nothing when the player has no other monument to raise', () => {
        const { table, me } = withClayToShare()
        table.edit((state) => {
            state.monuments = state.monuments.slice(0, 1)
        })
        const { ritual, offers, open } = raising(table, me, '0,4')
        expect(open.anyOthers).toBe(false)
        expect(makers(open.keepingOpen(offers, []))).toEqual(makers(ritual.cheapest(offers)))
    })
})

describe('which goods leave more open', () => {
    const at = (level: number, cell: string) => ({ cell, playerId: 'p', level })
    it('counts the monuments first, then their levels', () => {
        expect(opensMore([at(1, 'a'), at(1, 'b')], [at(4, 'c')])).toBe(true)
        expect(opensMore([at(4, 'c')], [at(3, 'a')])).toBe(true)
        expect(opensMore([at(3, 'a')], [at(3, 'b')])).toBe(false)
    })
})

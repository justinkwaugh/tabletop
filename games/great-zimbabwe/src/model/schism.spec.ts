import { describe, expect, it } from 'vitest'
import { Prng, assertExists } from '@tabletop/common'
import {
    PricingRight,
    chooseSpecialistBlock,
    godBlock,
    pricingRight,
    requirementWithGod
} from '../actions/cards.js'
import { CraftsmanType, technologyCardId } from '../components/craftsmen.js'
import { BASE_GOD_IDS, GodId, SCHISM_GOD_IDS } from '../components/gods.js'
import { Resource } from '../components/map.js'
import { SpecialistId } from '../components/specialists.js'
import { ActionType } from '../definition/actions.js'
import { GodPool } from '../definition/gameConfig.js'
import { MachineState } from '../definition/states.js'
import { craftsman, cultureTable, technology } from '../testing/positions.js'
import { Table } from '../testing/table.js'
import { CraftsmanBlock, SiteBlock, craftsmanBlock, siteBlock } from './craftsmen.js'
import type { HydratedZimbabweGameState } from './gameState.js'
import { buildBlock, monumentSites } from './monuments.js'
import { tableOf } from './range.js'
import { requirementOrder, victoryPoints, victoryRequirement } from './requirements.js'
import { RaiseBlock, Ritual, raiseBlock } from './ritual.js'
import { cattleOnCards, incomeOf } from './rounds.js'

function adore(state: HydratedZimbabweGameState, playerId: string, id: GodId) {
    state.gods.push({ id, playerId, cattle: 0 })
}

function ritualAt(table: Table, playerId: string, cell: string): Ritual {
    const state = table.hydrated
    const monument = state.monumentAt(cell)
    if (!monument) throw new Error('The monument stands')
    return new Ritual(state, playerId, monument)
}

function metadataOf(table: Table): unknown {
    return Reflect.get(table.lastAction(), 'metadata')
}

const pottery = { craftsmanId: 'potter:1', resourceCell: '2,3' }

function withPotter(
    change?: (state: HydratedZimbabweGameState, me: string, other: string) => void
) {
    const position = cultureTable()
    const { table, me, other } = position
    table.edit((state) => {
        state.monuments = [{ cell: '0,4', playerId: me, level: 1 }]
        state.craftsmen = [craftsman(CraftsmanType.Potter, other, '1,4')]
        state.technologies = [technology(CraftsmanType.Potter, other, 2)]
        change?.(state, me, other)
    })
    return position
}

describe('the gods dealt into a game', () => {
    const dealt = (gods?: GodPool) =>
        new Table(3, 11, undefined, gods ? { gods } : {}).state.godsInPlay
    const schism = (ids: readonly GodId[]) => ids.filter((id) => SCHISM_GOD_IDS.includes(id))

    it('are eight of the game’s own twelve unless Schism is asked for', () => {
        expect(dealt()).toHaveLength(8)
        expect(schism(dealt())).toEqual([])
        expect(dealt(GodPool.Base)).toEqual(dealt())
    })

    it('are eight of all twenty-four with Schism', () => {
        const gods = dealt(GodPool.Schism)
        expect(gods).toHaveLength(8)
        expect(new Set(gods).size).toBe(8)
    })

    it('are four and four in a Schism Split, and all of Schism in Schism Only', () => {
        const split = dealt(GodPool.SchismSplit)
        expect(schism(split)).toHaveLength(4)
        expect(split.filter((id) => BASE_GOD_IDS.includes(id))).toHaveLength(4)
        expect(schism(dealt(GodPool.SchismOnly))).toHaveLength(8)
    })
})

describe('Agwu Nsi', () => {
    it('lets a craftsman work any kind of resource in its range', () => {
        const { table, me } = withPotter((state, player) => {
            state.craftsmen = [craftsman(CraftsmanType.Potter, player, '4,1')]
            state.technologies = [technology(CraftsmanType.Potter, player, 2)]
            state.monuments = [{ cell: '4,4', playerId: player, level: 1 }]
        })
        const resources = () =>
            ritualAt(table, me, '4,4')
                .offers()
                .map((offer) => offer.good.resourceCell)
        expect(resources()).toEqual(['2,3'])
        table.edit((state) => adore(state, me, GodId.AgwuNsi))
        expect(resources().sort()).toEqual(['2,3', '3,2', '7,1'])
    })
})

describe('Aja', () => {
    function giving() {
        const table = new Table(3)
        table.playBotUntil(MachineState.Generosity, new Prng({ seed: 3, invocations: 0 }))
        const me = table.active
        table.edit((state) => adore(state, me, GodId.Aja))
        return { table, me }
    }

    it('takes one gift a round on her card, which comes back with the revenues', () => {
        const { table, me } = giving()
        table.act(me, { type: ActionType.Bid, amount: 2, toAja: true })
        const state = table.hydrated
        expect(state.adoredGod(GodId.Aja)?.cattle).toBe(2)
        expect(state.generosity?.plaques.map((plaque) => plaque.cattle)).toEqual([0, 0, 0])
        expect(state.generosity?.nextPlaqueId).toBe(state.generosity?.plaques[0].id)
        expect(state.generosity?.highestGift).toBe(2)
        expect(cattleOnCards(state, me)).toBe(2)
    })

    it('refuses a second gift in the round, and a gift from anyone else', () => {
        const { table, me } = giving()
        const next = table.act(me, { type: ActionType.Bid, amount: 1, toAja: true }) && table.active
        expect(() => table.act(next, { type: ActionType.Bid, amount: 2, toAja: true })).toThrow()
        table.act(next, { type: ActionType.Bid, amount: 2 })
        table.act(table.active, { type: ActionType.PassBid })
        table.edit((state) => {
            state.getPlayerState(me).cattle = 9
        })
        expect(() => table.act(me, { type: ActionType.Bid, amount: 3, toAja: true })).toThrow()
    })
})

describe('Aje-Shaluga', () => {
    const vessel = {
        craftsmanId: 'vesselMaker:1',
        resourceCell: '5,4',
        input: pottery
    }

    function withVesselMaker(ownerOf: (me: string, other: string) => string) {
        return withPotter((state, me, other) => {
            state.resourceTiles = [{ cell: '5,4', resource: Resource.Clay }]
            state.craftsmen.push(craftsman(CraftsmanType.VesselMaker, ownerOf(me, other), '3,3'))
            state.technologies.push(technology(CraftsmanType.VesselMaker, ownerOf(me, other), 3))
            adore(state, me, GodId.AjeShaluga)
        })
    }

    it('pays nothing for the primary good her player’s own craftsman works on', () => {
        const { table, me } = withVesselMaker((mine) => mine)
        expect(ritualAt(table, me, '0,4').assess([vessel])).toMatchObject({ cost: 3 })
        expect(ritualAt(table, me, '0,4').offers()[0].lost).toBe(0)
    })

    it('pays in full when the secondary craftsman is another player’s', () => {
        const { table, me } = withVesselMaker((_mine, other) => other)
        expect(ritualAt(table, me, '0,4').assess([vessel])).toMatchObject({ cost: 5 })
    })
})

describe('Alajire', () => {
    const cards = [
        technologyCardId(CraftsmanType.Potter, 1),
        technologyCardId(CraftsmanType.Potter, 2),
        technologyCardId(CraftsmanType.WoodCarver, 1),
        technologyCardId(CraftsmanType.WoodCarver, 2),
        technologyCardId(CraftsmanType.VesselMaker, 1)
    ]

    function suffering(extraCard?: string) {
        const position = cultureTable()
        const { table, me, other } = position
        table.edit((state) => {
            state.technologies = [...cards, ...(extraCard ? [extraCard] : [])].map((cardId) => ({
                cardId,
                playerId: other,
                price: 1,
                cattle: 0
            }))
        })
        table.act(me, { type: ActionType.ChooseGod, godId: GodId.Alajire })
        return position
    }

    it('adds 5 to every other player’s requirement, and stops at 40', () => {
        const { table, me, other } = suffering()
        const state = table.hydrated
        expect(victoryRequirement(state, me)).toBe(22)
        expect(victoryRequirement(state, other)).toBe(40)
        expect(metadataOf(table)).toMatchObject({
            requirement: { from: 20, to: 22 },
            others: [{ playerId: other, from: 37, to: 40 }]
        })
        expect(requirementOrder(state)).toEqual([other, me])
    })

    it('leaves a marker already at 40 underneath the one that arrives there', () => {
        const { table, me, other } = cultureTable()
        const held = (playerId: string, cardIds: string[]) =>
            cardIds.map((cardId) => ({ cardId, playerId, price: 1 as const, cattle: 0 }))
        table.edit((state) => {
            state.technologies = [
                ...held(other, [...cards, technologyCardId(CraftsmanType.IvoryCarver, 2)]),
                ...held(me, [
                    technologyCardId(CraftsmanType.VesselMaker, 2),
                    technologyCardId(CraftsmanType.ThroneMaker, 1),
                    technologyCardId(CraftsmanType.ThroneMaker, 2),
                    technologyCardId(CraftsmanType.Sculptor, 1),
                    technologyCardId(CraftsmanType.Sculptor, 2)
                ])
            ]
            state.requirementMarkers = [me, other]
        })
        expect(victoryRequirement(table.hydrated, me)).toBe(38)
        expect(victoryRequirement(table.hydrated, other)).toBe(40)
        table.act(me, { type: ActionType.ChooseGod, godId: GodId.Alajire })
        expect(victoryRequirement(table.hydrated, me)).toBe(40)
        expect(requirementOrder(table.hydrated)).toEqual([other, me])
    })

    it('counts a later card from the full requirement', () => {
        const held = suffering()
        expect(requirementWithGod(held.table.hydrated, held.other, GodId.Xango)).toBe(40)
        const more = suffering(technologyCardId(CraftsmanType.DiamondCutter, 1))
        expect(requirementWithGod(more.table.hydrated, more.other, GodId.Xango)).toBe(41)
        more.table.act(more.me, { type: ActionType.EndTurn })
        expect(godBlock(more.table.hydrated, more.other, GodId.Xango)).toBeDefined()
        expect(godBlock(more.table.hydrated, more.other, GodId.Gu)).toBeUndefined()
    })
})

describe('Anyanwu', () => {
    function sunrise(level: number) {
        const position = cultureTable()
        const { table, me } = position
        table.edit((state) => {
            state.monuments = [
                { cell: '0,4', playerId: me, level },
                { cell: '4,4', playerId: me, level: 4 }
            ]
        })
        return position
    }

    it('raises one of his player’s monuments to level 3 as the card is taken', () => {
        const { table, me } = sunrise(1)
        table.act(me, { type: ActionType.ChooseGod, godId: GodId.Anyanwu, cell: '0,4' })
        const state = table.hydrated
        expect(state.monumentAt('0,4')?.level).toBe(3)
        expect(metadataOf(table)).toMatchObject({
            raised: { cell: '0,4', from: 1, victoryPoints: 6 }
        })
        expect(raiseBlock(state, me, state.monumentAt('0,4'))).toBeUndefined()
    })

    it('needs the monument named while one stands below level 3', () => {
        const low = sunrise(2)
        const choose = { type: ActionType.ChooseGod, godId: GodId.Anyanwu }
        expect(() => low.table.act(low.me, choose)).toThrow()
        expect(() => low.table.act(low.me, { ...choose, cell: '4,4' })).toThrow()
        const high = sunrise(3)
        high.table.act(high.me, choose)
        expect(high.table.hydrated.godOf(high.me)).toBe(GodId.Anyanwu)
    })
})

describe('Ekwensu', () => {
    function trade(cattle: number) {
        return withPotter((state, me, other) => {
            adore(state, other, GodId.Ekwensu)
            state.ekwensuPlaque = 12
            state.getPlayerState(me).cattle = cattle
        })
    }

    it('sets out a plaque of 12 cattle when he is taken', () => {
        const { table, me } = cultureTable()
        table.act(me, { type: ActionType.ChooseGod, godId: GodId.Ekwensu })
        expect(table.state.ekwensuPlaque).toBe(12)
    })

    it('lets the other players pay his player’s craftsmen from the plaque', () => {
        const { table, me, other } = trade(0)
        const ritual = ritualAt(table, me, '0,4')
        const offers = ritual.cheapest()
        expect(offers).toHaveLength(1)
        expect(ritual.plaqueShare(offers ?? [])).toBe(2)
        table.act(me, {
            type: ActionType.RaiseMonument,
            cell: '0,4',
            goods: [pottery],
            fromPlaque: 2
        })
        const state = table.hydrated
        expect(state.ekwensuPlaque).toBe(10)
        expect(state.cattle(me)).toBe(0)
        expect(cattleOnCards(state, other)).toBe(2)
    })

    it('pays no more than the craftsmen are owed, and nothing for his own player', () => {
        const { table, me } = trade(5)
        const raise = { type: ActionType.RaiseMonument, cell: '0,4', goods: [pottery] }
        expect(() => table.act(me, { ...raise, fromPlaque: 3 })).toThrow()
        table.act(me, raise)
        expect(table.state.ekwensuPlaque).toBe(12)

        const own = withPotter((state, player) => {
            adore(state, player, GodId.Ekwensu)
            state.ekwensuPlaque = 12
            for (const held of state.craftsmen) held.playerId = player
            for (const held of state.technologies) held.playerId = player
        })
        expect(() => own.table.act(own.me, { ...raise, fromPlaque: 1 })).toThrow()
    })
})

describe('Ogun', () => {
    function forge() {
        const position = cultureTable()
        position.table.act(position.me, { type: ActionType.ChooseGod, godId: GodId.Ogun })
        return position
    }

    const smithy = {
        type: ActionType.PlaceCraftsman,
        craftsmanType: CraftsmanType.Blacksmith,
        cell: '0,3',
        turned: false
    }

    it('brings the Blacksmith technology, not priced yet, to his player alone', () => {
        const { table, me, other } = forge()
        const state = table.hydrated
        expect(state.technologiesOf(me)).toEqual([
            { cardId: 'blacksmith:1', playerId: me, cattle: 0 }
        ])
        expect(pricingRight(state, me)).toBeUndefined()
        expect(victoryRequirement(state, me)).toBe(23)
        expect(craftsmanBlock(state, me, CraftsmanType.Blacksmith)).toBeUndefined()
        table.act(me, { type: ActionType.EndTurn })
        expect(craftsmanBlock(table.hydrated, other, CraftsmanType.Blacksmith)).toBe(
            CraftsmanBlock.NoTechnology
        )
    })

    it('has the first Blacksmith set the price, which then only goes up', () => {
        const { table, me } = forge()
        const reprice = (price: number) => ({
            type: ActionType.SetPrices,
            prices: [{ cardId: 'blacksmith:1', price }]
        })
        expect(() => table.act(me, reprice(3))).toThrow()
        expect(() => table.act(me, smithy)).toThrow()
        table.act(me, { ...smithy, price: 2 })
        expect(table.hydrated.technology('blacksmith:1').price).toBe(2)
        expect(() => table.act(me, reprice(1))).toThrow()
        table.act(me, reprice(3))
        expect(table.hydrated.technology('blacksmith:1').price).toBe(3)
    })

    it('leaves the price open in a game that priced the card as it was taken', () => {
        const priced = () => {
            const position = cultureTable()
            position.table.act(position.me, {
                type: ActionType.ChooseGod,
                godId: GodId.Ogun,
                price: 3
            })
            return position
        }
        const lowered = priced()
        lowered.table.act(lowered.me, { ...smithy, price: 1 })
        expect(lowered.table.hydrated.technology('blacksmith:1').price).toBe(1)
        const recorded = priced()
        recorded.table.act(recorded.me, smithy)
        expect(recorded.table.hydrated.technology('blacksmith:1').price).toBe(3)
    })

    it('still raises a price set as the card was taken, before any Blacksmith', () => {
        const { table, me } = cultureTable()
        table.act(me, { type: ActionType.ChooseGod, godId: GodId.Ogun, price: 1 })
        expect(pricingRight(table.hydrated, me)).toBe(PricingRight.Raise)
        table.act(me, {
            type: ActionType.SetPrices,
            prices: [{ cardId: 'blacksmith:1', price: 2 }]
        })
        expect(table.hydrated.technology('blacksmith:1').price).toBe(2)
    })

    it('places a Blacksmith where two kinds of resource are free of other Blacksmiths', () => {
        const { table, me } = forge()
        expect(siteBlock(table.hydrated, CraftsmanType.Blacksmith, '0,3', false)).toBeUndefined()
        table.act(me, { ...smithy, price: 2 })
        expect(siteBlock(table.hydrated, CraftsmanType.Blacksmith, '3,3', false)).toBe(
            SiteBlock.NoResource
        )
        expect(victoryPoints(table.hydrated, me)).toBe(1)
    })

    it('makes a ritual knife from two resources of different kinds', () => {
        const { table, me } = forge()
        table.edit((state) => {
            state.monuments = [{ cell: '4,4', playerId: me, level: 1 }]
            state.craftsmen = [craftsman(CraftsmanType.Blacksmith, me, '0,3')]
            state.technologies = [technology(CraftsmanType.Blacksmith, me)]
            state.resourceTiles = [{ cell: '2,5', resource: Resource.Clay }]
        })
        const knives = ritualAt(table, me, '4,4')
            .offers()
            .map((offer) => [offer.good.resourceCell, offer.good.secondResourceCell])
        expect(knives).toEqual([
            ['2,3', '3,2'],
            ['2,5', '3,2']
        ])
        const knife = { craftsmanId: 'blacksmith:1', resourceCell: '2,3' }
        const raise = { type: ActionType.RaiseMonument, cell: '4,4' }
        expect(() => table.act(me, { ...raise, goods: [knife] })).toThrow()
        expect(() =>
            table.act(me, { ...raise, goods: [{ ...knife, secondResourceCell: '2,5' }] })
        ).toThrow()
        table.act(me, { ...raise, goods: [{ ...knife, secondResourceCell: '3,2' }] })
        expect(table.state.used).toEqual({ '2,3': 1, '3,2': 1 })
        expect(table.state.monuments[0].level).toBe(2)
    })
})

describe('Ovia', () => {
    it('takes the first head paid to each craftsman onto her card', () => {
        const { table, me, other } = withPotter((state, player) => adore(state, player, GodId.Ovia))
        expect(ritualAt(table, me, '0,4').offers()[0]).toMatchObject({ cost: 2, lost: 1 })
        table.act(me, { type: ActionType.RaiseMonument, cell: '0,4', goods: [pottery] })
        const state = table.hydrated
        expect(state.adoredGod(GodId.Ovia)?.cattle).toBe(1)
        expect(cattleOnCards(state, other)).toBe(1)
        expect(metadataOf(table)).toMatchObject({ cost: 2, toOvia: 1 })
    })
})

describe('Oya', () => {
    it('lets her player build one monument after raising, which ends the raising', () => {
        const { table, me } = withPotter((state, player, other) => {
            adore(state, player, GodId.Oya)
            state.monuments.push({ cell: '4,4', playerId: player, level: 1 })
            state.craftsmen.push(craftsman(CraftsmanType.WoodCarver, other, '4,1'))
            state.technologies.push(technology(CraftsmanType.WoodCarver, other, 1))
        })
        expect(buildBlock(table.hydrated, me)).toBeUndefined()
        table.act(me, { type: ActionType.RaiseMonument, cell: '0,4', goods: [pottery] })
        expect(buildBlock(table.hydrated, me)).toBeUndefined()
        table.act(me, { type: ActionType.BuildMonument, cell: '11,5' })
        const state = table.hydrated
        expect(buildBlock(state, me)).toBeDefined()
        expect(raiseBlock(state, me, state.monumentAt('4,4'))).toBe(RaiseBlock.OtherAction)
    })

    it('lets her player take the Nomads after raising, for the monument still to build', () => {
        const { table, me } = withPotter((state, player) => adore(state, player, GodId.Oya))
        table.act(me, { type: ActionType.RaiseMonument, cell: '0,4', goods: [pottery] })
        expect(chooseSpecialistBlock(table.hydrated, me, SpecialistId.Nomads)).toBeUndefined()
        const apart = monumentSites(table.hydrated)
        table.act(me, { type: ActionType.ChooseSpecialist, specialistId: SpecialistId.Nomads })
        const beside = monumentSites(table.hydrated).find((cell) => !apart.includes(cell))
        assertExists(beside, 'The Nomads open a square beside a monument')
        table.act(me, { type: ActionType.BuildMonument, cell: beside })
        expect(table.hydrated.monumentAt(beside)?.playerId).toBe(me)
    })

    it('gives no monument to a player who has not raised one', () => {
        const { table, me } = withPotter((state, player) => adore(state, player, GodId.Oya))
        table.act(me, { type: ActionType.BuildMonument, cell: '11,5' })
        expect(buildBlock(table.hydrated, me)).toBeDefined()
    })
})

describe('Simbi', () => {
    it('crosses craftsmen and resources that touch along a side as one step, on his turn', () => {
        const { table, me, other } = cultureTable()
        table.edit((state) => {
            state.craftsmen = [craftsman(CraftsmanType.Potter, other, '3,3')]
            adore(state, other, GodId.Simbi)
        })
        const reaches = () => tableOf(table.hydrated).transport.inRange(['0,1'], ['3,4'], 2)
        expect(reaches()).toBe(false)
        table.act(me, { type: ActionType.EndTurn })
        expect(table.active).toBe(other)
        expect(reaches()).toBe(true)
        const { transport } = tableOf(table.hydrated)
        expect(transport.legPath(['0,1'], ['3,4'], 2, true)).toEqual(['0,1', '1,2', '2,3', '3,4'])
    })
})

describe('Tiurakh', () => {
    it('takes one good fewer for a monument of level 2 or more', () => {
        const { table, me } = withPotter((state, player) => adore(state, player, GodId.Tiurakh))
        const needed = (level: number) => {
            table.edit((state) => {
                state.monuments[0].level = level
            })
            return ritualAt(table, me, '0,4').goodsNeeded
        }
        expect([1, 2, 3, 4].map(needed)).toEqual([1, 1, 2, 3])
    })
})

describe('Yemoja', () => {
    it('raises another player’s monument and scores the level added', () => {
        const { table, me, other } = withPotter((state, player, rival) => {
            adore(state, player, GodId.Yemoja)
            state.monuments = [{ cell: '0,4', playerId: rival, level: 1 }]
        })
        table.act(me, { type: ActionType.RaiseMonument, cell: '0,4', goods: [pottery] })
        const state = table.hydrated
        expect(state.monumentAt('0,4')).toEqual({
            cell: '0,4',
            playerId: other,
            level: 2,
            guestLevels: [2]
        })
        expect(victoryPoints(state, me)).toBe(2)
        expect(victoryPoints(state, other)).toBe(1 + 1)
        expect(incomeOf(state, other)).toBe(2)
        expect(metadataOf(table)).toMatchObject({ victoryPoints: 2, ownerId: other })
    })

    it('leaves the owner the levels they added themselves', () => {
        const { table, me, other } = withPotter((state, player, rival) => {
            adore(state, player, GodId.Yemoja)
            state.craftsmen = []
            state.monuments = [{ cell: '0,4', playerId: rival, level: 4, guestLevels: [3] }]
        })
        expect(victoryPoints(table.hydrated, other)).toBe(9)
        expect(victoryPoints(table.hydrated, me)).toBe(4)
    })

    it('keeps other players’ monuments from everyone else', () => {
        const { table, me } = withPotter((state, _player, rival) => {
            state.monuments = [{ cell: '0,4', playerId: rival, level: 1 }]
        })
        const state = table.hydrated
        expect(raiseBlock(state, me, state.monumentAt('0,4'))).toBe(RaiseBlock.NotYours)
    })
})

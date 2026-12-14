import { describe, expect, it } from 'vitest'
import { Prng } from '@tabletop/common'
import { isPlaceCraftsman } from '../actions/building.js'
import {
    PricingRight,
    chooseSpecialistBlock,
    godBlock,
    pricingRight,
    requirementWithGod
} from '../actions/cards.js'
import { CraftsmanType, technologyCardId } from '../components/craftsmen.js'
import { isPassBid } from '../actions/generosity.js'
import { GodId } from '../components/gods.js'
import { Resource } from '../components/map.js'
import { SpecialistId } from '../components/specialists.js'
import { ActionType } from '../definition/actions.js'
import { MachineState } from '../definition/states.js'
import { craftsman, cultureTable, technology } from '../testing/positions.js'
import { Table } from '../testing/table.js'
import {
    CraftsmanBlock,
    SiteBlock,
    craftsmanBlock,
    reachedResources,
    siteBlock
} from './craftsmen.js'
import { MainAction, type HydratedZimbabweGameState } from './gameState.js'
import {
    cattleAfterGift,
    distributeGift,
    plaqueShare,
    generosityOf,
    givingPlayers,
    playOrderSoFar,
    startGenerosity
} from './generosity.js'
import { buildBlock, monumentSites } from './monuments.js'
import { tableOf, transportRange } from './range.js'
import { requirementOrder, victoryRequirement, winnerOf } from './requirements.js'
import { Ritual, usableInRitual, type Offer } from './ritual.js'

describe('range', () => {
    it('counts a whole body of water as one step, in and out', () => {
        const { table } = cultureTable()
        const { transport } = tableOf(table.hydrated)
        expect(transport.inRange(['7,1'], ['10,1'], 2)).toBe(true)
        expect(transport.inRange(['7,1'], ['10,1'], 1)).toBe(false)
        expect(transport.inRange(['6,3'], ['9,3'], 2)).toBe(false)
    })

    it('counts every square under a craftsman tile', () => {
        const { table, me } = cultureTable()
        table.edit((state) => {
            state.craftsmen = [craftsman(CraftsmanType.Potter, me, '1,3')]
        })
        const { transport } = tableOf(table.hydrated)
        expect(transport.inRange(['0,3'], ['4,3'], 3)).toBe(false)
        expect(transport.inRange(['0,3'], ['3,3'], 3)).toBe(true)
    })

    it('is Eshu’s 6 on his player’s own turn only, placing craftsmen included', () => {
        const { table, me, other } = cultureTable()
        const adoredBy = (playerId: string) => {
            table.edit((state) => {
                state.gods = [{ id: GodId.Eshu, playerId, cattle: 0 }]
            })
            return table.hydrated
        }
        const theirs = adoredBy(other)
        expect(transportRange(theirs)).toBe(3)
        expect(siteBlock(theirs, CraftsmanType.Potter, '6,4', false)).toBe(SiteBlock.NoResource)
        const mine = adoredBy(me)
        expect(transportRange(mine)).toBe(6)
        expect(siteBlock(mine, CraftsmanType.Potter, '6,4', false)).toBeUndefined()
    })
})

describe('the squares a leg steps through', () => {
    it('goes straight when nothing is in the way', () => {
        const { table } = cultureTable()
        const { transport } = tableOf(table.hydrated)
        expect(transport.legPath(['0,3'], ['3,3'], 3, true)).toEqual(['0,3', '1,3', '2,3', '3,3'])
        expect(transport.legPath(['0,3'], ['4,3'], 3, true)).toBeUndefined()
    })

    it('crosses a body of water square by square within the one step', () => {
        const { table } = cultureTable()
        const { transport } = tableOf(table.hydrated)
        expect(transport.legPath(['7,1'], ['10,1'], 2, true)).toEqual(['7,1', '8,1', '9,1', '10,1'])
        expect(transport.legPath(['7,1'], ['10,1'], 1, true)).toBeUndefined()
    })

    it('goes around a monument it has no need of, and ends at one it reaches', () => {
        const { table, me } = cultureTable()
        table.edit((state) => {
            state.monuments = [{ cell: '1,1', playerId: me, level: 1 }]
        })
        const { transport } = tableOf(table.hydrated)
        const around = transport.legPath(['0,1'], ['3,1'], 3, true)
        expect(around).toHaveLength(4)
        expect(around).not.toContain('1,1')
        expect(transport.legPath(['0,1'], ['1,1'], 3, true)).toEqual(['0,1', '1,1'])
        expect(transport.legPath(['0,1'], ['3,1'], 3, false)).toEqual(['0,1', '1,1', '2,1', '3,1'])
    })

    it('starts from the square of a craftsman tile nearest the way', () => {
        const { table } = cultureTable()
        const { transport } = tableOf(table.hydrated)
        expect(transport.legPath(['1,3', '2,3'], ['4,3'], 3, true)).toEqual(['2,3', '3,3', '4,3'])
    })
})

describe('hubs', () => {
    it('chains monuments, each hop within range', () => {
        const { table, me } = cultureTable()
        table.edit((state) => {
            state.monuments = [
                { cell: '0,3', playerId: me, level: 1 },
                { cell: '0,1', playerId: me, level: 1 }
            ]
        })
        const { transport } = tableOf(table.hydrated)
        expect(transport.hubRoute(['0,1'], ['0,5'], 3)).toEqual({ hubs: ['0,3'] })
        expect(transport.hubRoute(['0,1'], ['4,5'], 3)).toBeUndefined()
    })

    it('owes no fee when a path within range avoids the monument', () => {
        const { table, me } = cultureTable()
        table.edit((state) => {
            state.monuments = [{ cell: '1,1', playerId: me, level: 1 }]
        })
        const { transport } = tableOf(table.hydrated)
        expect(transport.hubRoute(['0,1'], ['3,1'], 3)).toEqual({ hubs: [] })
    })

    it('forces the hub when every path within range crosses the monument', () => {
        const { table, me } = cultureTable()
        table.edit((state) => {
            state.monuments = [{ cell: '1,1', playerId: me, level: 1 }]
        })
        const { transport } = tableOf(table.hydrated)
        expect(transport.hubRoute(['0,0'], ['3,3'], 3)).toEqual({ hubs: ['1,1'] })
    })

    it('lets a craftsman reach its resource across a monument, free', () => {
        const { table, me } = cultureTable()
        table.edit((state) => {
            state.monuments = [{ cell: '1,1', playerId: me, level: 1 }]
        })
        const { transport } = tableOf(table.hydrated)
        expect(transport.inRange(['0,0'], ['3,3'], 3)).toBe(true)
    })
})

describe('placing craftsmen', () => {
    it('needs a resource no craftsman of the same type reaches', () => {
        const { table, me } = cultureTable()
        table.edit((state) => {
            state.craftsmen = [craftsman(CraftsmanType.Potter, me, '1,4')]
            state.technologies = [technology(CraftsmanType.Potter, me)]
        })
        const state = table.hydrated
        expect(siteBlock(state, CraftsmanType.Potter, '4,3', false)).toBe(SiteBlock.NoResource)
        expect(siteBlock(state, CraftsmanType.Potter, '11,2', false)).toBeUndefined()
    })

    it('names the resources a tile reaches, and those another of its type reaches too', () => {
        const { table, me } = cultureTable()
        table.edit((state) => {
            state.craftsmen = [craftsman(CraftsmanType.Potter, me, '1,4')]
            state.technologies = [technology(CraftsmanType.Potter, me)]
        })
        const state = table.hydrated
        const reached = (cell: string) =>
            reachedResources(state, tableOf(state), CraftsmanType.Potter, [cell])
        expect(reached('4,3')).toEqual([{ cell: '2,3', resource: Resource.Clay, shared: true }])
        expect(reached('11,2')).toEqual([{ cell: '10,1', resource: Resource.Clay, shared: false }])
        expect(reached('6,5')).toEqual([])
    })

    it('lets a different craftsman share the same resource', () => {
        const { table, me } = cultureTable()
        table.edit((state) => {
            state.craftsmen = [craftsman(CraftsmanType.Potter, me, '1,4')]
            state.technologies = [technology(CraftsmanType.Potter, me)]
        })
        expect(siteBlock(table.hydrated, CraftsmanType.VesselMaker, '3,3', false)).toBeUndefined()
    })

    it('keeps a first primary craftsman and its secondary out of the same turn', () => {
        const { table, me } = cultureTable()
        table.edit((state) => {
            state.craftsmen = [craftsman(CraftsmanType.Potter, me, '1,4')]
            state.technologies = [technology(CraftsmanType.Potter, me)]
            state.cultureTurn().craftsmenPlaced = ['potter:1']
        })
        expect(craftsmanBlock(table.hydrated, me, CraftsmanType.VesselMaker)).toBe(
            CraftsmanBlock.NoPrimary
        )
        table.edit((state) => {
            state.cultureTurn().craftsmenPlaced = []
        })
        expect(craftsmanBlock(table.hydrated, me, CraftsmanType.VesselMaker)).toBeUndefined()
    })

    it('never treats a starting area as empty land', () => {
        const { table } = cultureTable()
        const state = table.hydrated
        expect(monumentSites(state)).not.toContain('2,0')
        expect(siteBlock(state, CraftsmanType.Potter, '2,0', false)).toBe(SiteBlock.NotEmpty)
    })

    it('lets a secondary craftsman reach its primary through a hub, and owes no fee for it', () => {
        const { table, me, other } = cultureTable()
        table.edit((state) => {
            state.craftsmen = [craftsman(CraftsmanType.Potter, other, '1,4')]
            state.technologies = [technology(CraftsmanType.Potter, other)]
        })
        expect(siteBlock(table.hydrated, CraftsmanType.VesselMaker, '5,1', false)).toBe(
            SiteBlock.NoPrimary
        )
        table.edit((state) => {
            state.monuments = [{ cell: '3,3', playerId: other, level: 1 }]
        })
        expect(siteBlock(table.hydrated, CraftsmanType.VesselMaker, '5,1', false)).toBeUndefined()
        table.act(me, {
            type: ActionType.PlaceCraftsman,
            craftsmanType: CraftsmanType.VesselMaker,
            cell: '5,1',
            turned: false,
            price: 2
        })
        expect(table.hydrated.cattle(me)).toBe(16)
    })
})

describe('rituals', () => {
    function withPotterAndVesselMaker() {
        const setup = cultureTable()
        setup.table.edit((state) => {
            state.monuments = [{ cell: '0,4', playerId: setup.me, level: 1 }]
            state.craftsmen = [
                craftsman(CraftsmanType.Potter, setup.other, '1,4'),
                craftsman(CraftsmanType.VesselMaker, setup.other, '3,3')
            ]
            state.technologies = [
                technology(CraftsmanType.Potter, setup.other, 2),
                technology(CraftsmanType.VesselMaker, setup.other, 3)
            ]
        })
        return setup
    }

    const vessel = {
        craftsmanId: 'vesselMaker:1',
        resourceCell: '2,3',
        input: { craftsmanId: 'potter:1', resourceCell: '2,3' }
    }

    it('bars a primary good once its secondary craftsman stands anywhere', () => {
        const { table, me } = withPotterAndVesselMaker()
        const state = table.hydrated
        expect(usableInRitual(state, CraftsmanType.Potter)).toBe(false)
        const monument = state.monumentAt('0,4')
        if (!monument) throw new Error('The monument stands')
        const pottery = [{ craftsmanId: 'potter:1', resourceCell: '2,3' }]
        expect(new Ritual(state, me, monument).assess(pottery)).toHaveProperty('problem')
    })

    it('needs a resource for each craftsman of a secondary good', () => {
        const { table, me } = withPotterAndVesselMaker()
        const state = table.hydrated
        const monument = state.monumentAt('0,4')
        if (!monument) throw new Error('The monument stands')
        expect(new Ritual(state, me, monument).assess([vessel])).toHaveProperty('problem')
        expect(new Ritual(state, me, monument).cheapest()).toBeUndefined()
    })

    it('lets Atete use the one resource twice, and pays both craftsmen', () => {
        const { table, me } = withPotterAndVesselMaker()
        table.edit((state) => {
            state.gods = [{ id: GodId.Atete, playerId: me, cattle: 0 }]
        })
        const state = table.hydrated
        const monument = state.monumentAt('0,4')
        if (!monument) throw new Error('The monument stands')
        expect(new Ritual(state, me, monument).assess([vessel])).toMatchObject({
            cost: 5,
            hubFees: 0
        })
    })

    it('charges a head for each hub a good passes, on top of its price', () => {
        const { table, me, other } = cultureTable()
        table.edit((state) => {
            state.monuments = [
                { cell: '1,5', playerId: me, level: 1 },
                { cell: '1,3', playerId: other, level: 1 }
            ]
            state.craftsmen = [craftsman(CraftsmanType.Potter, other, '1,0')]
            state.technologies = [technology(CraftsmanType.Potter, other, 2)]
        })
        const state = table.hydrated
        const monument = state.monumentAt('1,5')
        if (!monument) throw new Error('The monument stands')
        const pottery = [{ craftsmanId: 'potter:1', resourceCell: '2,3' }]
        expect(new Ritual(state, me, monument).assess(pottery)).toMatchObject({
            cost: 3,
            hubFees: 1
        })
    })

    it('finds the cheapest goods that take in what is asked for, if the player can pay', () => {
        const { table, me, other } = cultureTable()
        table.edit((state) => {
            state.monuments = [{ cell: '0,4', playerId: me, level: 1 }]
            state.craftsmen = [
                craftsman(CraftsmanType.Potter, other, '1,4'),
                craftsman(CraftsmanType.WoodCarver, me, '3,3')
            ]
            state.technologies = [
                technology(CraftsmanType.Potter, other, 3),
                technology(CraftsmanType.WoodCarver, me, 1)
            ]
        })
        const monument = table.hydrated.monumentAt('0,4')
        if (!monument) throw new Error('The monument stands')
        const ritual = new Ritual(table.hydrated, me, monument)
        const makers = (offers?: Offer[]) => offers?.map((offer) => offer.good.craftsmanId)
        const by = (craftsmanId: string) => (offer: Offer) => offer.good.craftsmanId === craftsmanId
        expect(makers(ritual.cheapest())).toEqual(['woodCarver:1'])
        expect(makers(ritual.cheapest(ritual.offers(), [by('potter:1')]))).toEqual(['potter:1'])
        expect(
            ritual.cheapest(ritual.offers(), [by('potter:1'), by('woodCarver:1')])
        ).toBeUndefined()

        table.edit((state) => {
            for (const player of state.players) player.cattle = 2
        })
        const poorer = new Ritual(table.hydrated, me, monument)
        expect(makers(poorer.cheapest())).toEqual(['woodCarver:1'])
        expect(poorer.cheapest(poorer.offers(), [by('potter:1')])).toBeUndefined()
    })

    it('charges Anansi one head for each craftsman, whatever the price', () => {
        const { table, me } = withPotterAndVesselMaker()
        table.edit((state) => {
            state.gods = [{ id: GodId.Anansi, playerId: me, cattle: 0 }]
            state.resourceTiles = [{ cell: '5,4', resource: Resource.Clay }]
        })
        const state = table.hydrated
        const monument = state.monumentAt('0,4')
        if (!monument) throw new Error('The monument stands')
        const good = { ...vessel, resourceCell: '5,4' }
        expect(new Ritual(state, me, monument).assess([good])).toMatchObject({ cost: 2 })
    })

    it('takes the same good twice for Tsui-Goab’s player only', () => {
        const { table, me, other } = cultureTable()
        table.edit((state) => {
            state.monuments = [{ cell: '0,4', playerId: me, level: 2 }]
            state.craftsmen = [craftsman(CraftsmanType.Potter, other, '1,4')]
            state.technologies = [technology(CraftsmanType.Potter, other, 2)]
            state.resourceTiles = [{ cell: '2,5', resource: Resource.Clay }]
        })
        const potteryTwice = [
            { craftsmanId: 'potter:1', resourceCell: '2,3' },
            { craftsmanId: 'potter:1', resourceCell: '2,5' }
        ]
        const assessed = () => {
            const state = table.hydrated
            const monument = state.monumentAt('0,4')
            if (!monument) throw new Error('The monument stands')
            return new Ritual(state, me, monument).assess(potteryTwice)
        }
        expect(assessed()).toHaveProperty('problem')
        table.edit((state) => {
            state.gods = [{ id: GodId.TsuiGoab, playerId: me, cattle: 0 }]
        })
        expect(assessed()).toMatchObject({ cost: 4, hubFees: 0 })
    })
})

describe('gifts', () => {
    it('deals each gift a head at a time, on from where the last one stopped', () => {
        const table = new Table(3)
        table.playBotUntil(MachineState.Generosity, new Prng({ seed: 3, invocations: 0 }))
        const generosity = startGenerosity(table.hydrated)
        expect(distributeGift(generosity, 4)).toEqual([2, 1, 1])
        expect(distributeGift(generosity, 3)).toEqual([1, 1, 1])
        expect(distributeGift(generosity, 1)).toEqual([0, 1, 0])
    })

    it('tells what a gift would lay on each plaque before it is given', () => {
        const table = new Table(3)
        table.playBotUntil(MachineState.Generosity, new Prng({ seed: 3, invocations: 0 }))
        const generosity = startGenerosity(table.hydrated)
        distributeGift(generosity, 4)
        for (const amount of [0, 1, 2, 3, 7, 11]) {
            const foretold = generosity.plaques.map((plaque) =>
                plaqueShare(generosity, plaque.id, amount)
            )
            expect(foretold).toEqual(distributeGift(structuredClone(generosity), amount))
        }
    })

    it('tells what a giver would hold once the plaques are paid out', () => {
        const table = new Table(3)
        table.playBotUntil(MachineState.Generosity, new Prng({ seed: 3, invocations: 0 }))
        const giver = table.active
        const passing = cattleAfterGift(table.hydrated, giver, 0)
        expect(passing).toBe(table.hydrated.cattle(giver))
        const foretold = cattleAfterGift(table.hydrated, giver, 2)
        expect(foretold).toBe(passing - 1)
        table.act(giver, { type: ActionType.Bid, amount: 2 })
        table.act(table.active, { type: ActionType.PassBid })
        table.act(table.active, { type: ActionType.PassBid })
        expect(table.state.machineState).toBe(MachineState.ReligionAndCulture)
        expect(table.hydrated.cattle(giver)).toBe(foretold)
    })

    it('ends when one player is left, who plays first without giving', () => {
        const table = new Table(3)
        table.playBotUntil(MachineState.Generosity, new Prng({ seed: 3, invocations: 0 }))
        const first = table.active
        table.act(first, { type: ActionType.PassBid })
        const second = table.active
        table.act(second, { type: ActionType.PassBid })
        expect(table.state.machineState).toBe(MachineState.ReligionAndCulture)
        const [last] = table.state.turnManager.turnOrder
        expect([first, second]).not.toContain(last)
        expect(table.state.turnManager.turnOrder).toEqual([last, second, first])
    })
    it('records what Shadipinyi’s plaque paid apart from its player’s own plaque', () => {
        const table = new Table(3)
        table.playBotUntil(MachineState.Generosity, new Prng({ seed: 3, invocations: 0 }))
        const giver = table.active
        const [, adorer] = givingPlayers(generosityOf(table.hydrated))
        table.edit((state) => {
            state.gods = [{ id: GodId.Shadipinyi, playerId: adorer, cattle: 0 }]
            for (const player of state.players) player.cattle = 10
            startGenerosity(state)
        })
        const held = table.hydrated.cattle(adorer)
        table.act(giver, { type: ActionType.Bid, amount: 5 })
        table.act(table.active, { type: ActionType.PassBid })
        const [last] = table.act(table.active, { type: ActionType.PassBid })
        expect(isPassBid(last) && last.metadata?.payouts).toEqual(
            table.state.players.flatMap(({ playerId }) => [
                { playerId, cattle: 1 },
                ...(playerId === adorer ? [{ playerId, cattle: 2, shadipinyiPlaque: true }] : [])
            ])
        )
        expect(table.hydrated.cattle(adorer)).toBe(held + 3)
    })

    it('knows each passer’s place at once: behind those still giving, ahead of earlier passers', () => {
        const table = new Table(4)
        table.playBotUntil(MachineState.Generosity, new Prng({ seed: 3, invocations: 0 }))
        const queue = givingPlayers(generosityOf(table.hydrated))
        const first = table.active
        table.act(first, { type: ActionType.PassBid })
        const stillGiving = queue.filter((playerId) => playerId !== first)
        expect(playOrderSoFar(generosityOf(table.hydrated))).toEqual([...stillGiving, first])
        const second = table.active
        table.act(second, { type: ActionType.PassBid })
        expect(playOrderSoFar(generosityOf(table.hydrated))).toEqual([
            ...stillGiving.filter((playerId) => playerId !== second),
            second,
            first
        ])
    })
})

describe('cards', () => {
    it('marks every technology down to 1 before Gu adds his own requirement', () => {
        const { table, me } = cultureTable()
        table.edit((state) => {
            state.technologies = [
                technology(CraftsmanType.Potter, me),
                technology(CraftsmanType.IvoryCarver, me)
            ]
        })
        const state = table.hydrated
        expect(victoryRequirement(state, me)).toBe(25)
        expect(requirementWithGod(state, me, GodId.Gu)).toBe(26)
    })

    it('keeps Dziva from changing prices in the turn she is taken', () => {
        const { table, me } = cultureTable()
        table.edit((state) => {
            state.technologies = [technology(CraftsmanType.Potter, me, 3)]
            state.godsInPlay = [GodId.Dziva]
        })
        table.act(me, { type: ActionType.ChooseGod, godId: GodId.Dziva })
        expect(pricingRight(table.hydrated, me)).toBeUndefined()
    })

    it('refuses a specialist the player cannot pay for', () => {
        const { table, me } = cultureTable()
        table.edit((state) => {
            state.getPlayerState(me).cattle = 1
        })
        expect(chooseSpecialistBlock(table.hydrated, me, SpecialistId.Herd)).toBeDefined()
    })

    it('allows one card a turn, a god or a specialist', () => {
        const holdingSpecialist = cultureTable()
        const withSpecialist = () =>
            godBlock(holdingSpecialist.table.hydrated, holdingSpecialist.me, GodId.Xango)
        expect(withSpecialist()).toBeUndefined()
        holdingSpecialist.table.act(holdingSpecialist.me, {
            type: ActionType.ChooseSpecialist,
            specialistId: SpecialistId.Nomads
        })
        expect(withSpecialist()).toBeDefined()

        const holdingGod = cultureTable()
        const withGod = () =>
            chooseSpecialistBlock(holdingGod.table.hydrated, holdingGod.me, SpecialistId.Nomads)
        expect(withGod()).toBeUndefined()
        holdingGod.table.act(holdingGod.me, { type: ActionType.ChooseGod, godId: GodId.Xango })
        expect(withGod()).toBeDefined()
    })

    it('refuses a card that would take the requirement past 40', () => {
        const { table, me } = cultureTable()
        table.edit((state) => {
            state.technologies = [
                technologyCardId(CraftsmanType.Potter, 1),
                technologyCardId(CraftsmanType.Potter, 2),
                technologyCardId(CraftsmanType.WoodCarver, 1),
                technologyCardId(CraftsmanType.WoodCarver, 2),
                technologyCardId(CraftsmanType.IvoryCarver, 1),
                technologyCardId(CraftsmanType.DiamondCutter, 2)
            ].map((cardId) => ({ cardId, playerId: me, price: 1, cattle: 0 }))
        })
        const state = table.hydrated
        expect(victoryRequirement(state, me)).toBe(38)
        expect(chooseSpecialistBlock(state, me, SpecialistId.Builder)).toBeUndefined()
        expect(chooseSpecialistBlock(state, me, SpecialistId.Shaman)).toBeDefined()
        expect(godBlock(state, me, GodId.Qamata)).toBeUndefined()
        expect(godBlock(state, me, GodId.Eshu)).toBeDefined()
        expect(craftsmanBlock(state, me, CraftsmanType.VesselMaker)).toBe(
            CraftsmanBlock.Requirement
        )
    })

    it('lays a requirement marker on top of those it joins, so the earlier one stays ahead', () => {
        const { table, me, other } = cultureTable()
        table.edit((state) => {
            state.requirementMarkers = [other, me]
        })
        expect(requirementOrder(table.hydrated)).toEqual([other, me])
        table.act(me, { type: ActionType.ChooseSpecialist, specialistId: SpecialistId.Nomads })
        table.act(me, { type: ActionType.EndTurn })
        table.act(other, {
            type: ActionType.ChooseSpecialist,
            specialistId: SpecialistId.RainCeremony,
            cells: ['6,2', '7,2']
        })
        const state = table.hydrated
        expect(victoryRequirement(state, other)).toBe(victoryRequirement(state, me))
        expect(requirementOrder(state)).toEqual([me, other])
    })

    it('sends the first 2 cattle of each craftsman placed to the Builder’s card', () => {
        const { table, me, other } = cultureTable()
        table.edit((state) => {
            state.craftsmen = [craftsman(CraftsmanType.Potter, other, '1,4')]
            state.technologies = [technology(CraftsmanType.Potter, other)]
            state.specialists = [{ id: SpecialistId.Builder, playerId: me, cattle: 0 }]
        })
        table.act(me, { type: ActionType.UseSpecialist, specialistId: SpecialistId.Builder })
        table.act(me, {
            type: ActionType.PlaceCraftsman,
            craftsmanType: CraftsmanType.VesselMaker,
            cell: '3,3',
            turned: false,
            price: 2
        })
        table.act(me, {
            type: ActionType.PlaceCraftsman,
            craftsmanType: CraftsmanType.WoodCarver,
            cell: '7,2',
            turned: false,
            price: 2
        })
        const state = table.hydrated
        expect(state.specialist(SpecialistId.Builder)?.cattle).toBe(2 + 2 + 2)
        expect(state.cattle(me)).toBe(20 - 2 - 4 - 2)
    })

    it('names a craftsman by its kind and its square, whatever order the tiles are laid in', () => {
        const sites = ['7,2', '3,3']
        const namesBySite = (order: readonly string[]) => {
            const { table, me } = cultureTable()
            order.forEach((cell, index) => {
                const [placed] = table.act(me, {
                    type: ActionType.PlaceCraftsman,
                    craftsmanType: CraftsmanType.WoodCarver,
                    cell,
                    turned: false,
                    ...(index === 0 ? { price: 2 } : {})
                })
                expect(isPlaceCraftsman(placed) && placed.metadata?.craftsmanId).toBe(
                    `woodCarver@${cell}`
                )
            })
            const { craftsmen } = table.hydrated
            return sites.map((cell) => craftsmen.find((held) => held.cell === cell)?.id)
        }
        expect(namesBySite(sites)).toEqual(['woodCarver@7,2', 'woodCarver@3,3'])
        expect(namesBySite(sites.toReversed())).toEqual(namesBySite(sites))
    })

    it('pays the Nomads once for every monument built that turn', () => {
        const { table, me, other } = cultureTable()
        table.edit((state) => {
            state.monuments = [{ cell: '3,3', playerId: other, level: 1 }]
            state.gods = [{ id: GodId.Obatala, playerId: me, cattle: 0 }]
            state.specialists = [{ id: SpecialistId.Nomads, playerId: me, cattle: 0 }]
        })
        expect(monumentSites(table.hydrated)).not.toContain('2,2')
        table.act(me, { type: ActionType.UseSpecialist, specialistId: SpecialistId.Nomads })
        table.act(me, { type: ActionType.BuildMonument, cell: '2,2' })
        table.act(me, { type: ActionType.BuildMonument, cell: '4,4' })
        const state = table.hydrated
        expect(state.monuments.map((monument) => monument.cell)).toEqual(['3,3', '2,2', '4,4'])
        expect(state.cattle(me)).toBe(18)
    })

    it('lets the Nomads be taken and paid in a turn that builds no monument', () => {
        const { table, me, other } = cultureTable()
        table.edit((state) => {
            state.cultureTurn().mainAction = MainAction.Craftsmen
        })
        expect(chooseSpecialistBlock(table.hydrated, me, SpecialistId.Nomads)).toBeUndefined()
        table.act(me, { type: ActionType.ChooseSpecialist, specialistId: SpecialistId.Nomads })
        expect(buildBlock(table.hydrated, me)).toBeDefined()
        table.act(me, { type: ActionType.EndTurn })
        expect(table.active).toBe(other)
        expect(table.hydrated.specialist(SpecialistId.Nomads)?.playerId).toBe(me)
    })

    it('lets prices go up only, as the turn’s craftsmen action though no craftsman is placed', () => {
        const { table, me } = cultureTable()
        table.edit((state) => {
            state.technologies = [technology(CraftsmanType.Potter, me, 2)]
        })
        const cardId = technologyCardId(CraftsmanType.Potter, 1)
        expect(pricingRight(table.hydrated, me)).toBe(PricingRight.Raise)
        expect(() =>
            table.act(me, { type: ActionType.SetPrices, prices: [{ cardId, price: 1 }] })
        ).toThrow()
        table.act(me, { type: ActionType.SetPrices, prices: [{ cardId, price: 3 }] })
        const state = table.hydrated
        expect(state.technology(cardId).price).toBe(3)
        expect(state.cultureTurn().mainAction).toBe(MainAction.Craftsmen)
        expect(buildBlock(state, me)).toBeDefined()
    })

    it('does not limit monuments by a count of discs', () => {
        const { table, me } = cultureTable()
        table.edit((state) => {
            state.monuments = ['0,1', '2,1', '4,1', '0,4', '4,4'].map((cell) => ({
                cell,
                playerId: me,
                level: 5
            }))
        })
        expect(buildBlock(table.hydrated, me)).toBeUndefined()
    })
})

describe('the winner', () => {
    function finish(change: (state: HydratedZimbabweGameState, me: string, other: string) => void) {
        const { table, me, other } = cultureTable()
        table.edit((state) => change(state, me, other))
        return { winner: winnerOf(table.hydrated), me, other }
    }

    it('is whoever is furthest past their requirement', () => {
        const { winner, other } = finish((state, me, other) => {
            state.monuments = [
                { cell: '0,1', playerId: me, level: 5 },
                { cell: '2,1', playerId: other, level: 5 },
                { cell: '4,1', playerId: other, level: 1 }
            ]
        })
        expect(winner).toBe(other)
    })

    it('is Xango’s player only when level with another', () => {
        const level = finish((state, me, other) => {
            state.gods = [{ id: GodId.Xango, playerId: me, cattle: 0 }]
            state.monuments = [
                { cell: '0,1', playerId: me, level: 5 },
                { cell: '2,1', playerId: other, level: 5 },
                { cell: '4,1', playerId: other, level: 1 },
                { cell: '0,4', playerId: other, level: 1 }
            ]
            state.turnManager.turnOrder = [other, me]
        })
        expect(level.winner).toBe(level.me)
        const behind = finish((state, me, other) => {
            state.gods = [{ id: GodId.Xango, playerId: me, cattle: 0 }]
            state.monuments = [
                { cell: '0,1', playerId: me, level: 5 },
                { cell: '2,1', playerId: other, level: 5 },
                { cell: '4,1', playerId: other, level: 2 }
            ]
        })
        expect(behind.winner).toBe(behind.other)
    })

    it('is nobody while everyone is short of their requirement', () => {
        expect(finish(() => undefined).winner).toBeUndefined()
    })
})

import { describe, expect, it } from 'vitest'
import {
    ActionType,
    Connection,
    Empire,
    PieceKind,
    Region,
    SpyPost,
    TargetKind,
    cardDefinition,
    type Target
} from '@tabletop/pax-pamir'
import { lay, openTable, spy } from '@tabletop/pax-pamir/testing'
import {
    campaignPlan,
    campaignState,
    commercePlan,
    consolidatePlan,
    exposurePlan,
    travelPlan,
    type CampaignPlan
} from './plans.js'
import { PressKind, type Press } from './selection.js'

const { British, Russian, Afghan } = Empire
const army: Target = { kind: TargetKind.Army }

const pressRegion = (region: Region) => ({ kind: PressKind.Region, region }) as const

describe('planning a campaign', () => {
    function field(regions: Partial<Record<Region, number>> = { [Region.Persia]: 3 }) {
        const table = openTable([British, Russian])
        const [me = '', rival = ''] = table.state.turnManager.turnOrder
        table.edit((state) => {
            lay(state, me, 25)
            for (const region of Object.values(Region)) {
                const count = regions[region]
                if (count) state.addArmies(region, British, count)
            }
            state.addArmies(Region.Herat, Russian, 1)
            state.addRoads(Connection.PersiaHerat, British, 1)
            state.addTribes(Region.Herat, rival, 1)
        })
        const plan = (...presses: Press[]) =>
            campaignPlan(table.hydrated, me, { cardId: 25 }, false, presses)
        return { table, me, rival, plan }
    }
    const send = ({ from, to, armies, defender, targets }: CampaignPlan) => ({
        type: ActionType.Campaign,
        cardId: 25,
        from,
        to,
        armies,
        defender,
        targets
    })

    it('starts from the only region with armies, and marches with all of them', () => {
        const { plan } = field()
        expect(plan().from).toBe(Region.Persia)
        expect(plan(pressRegion(Region.Herat))).toMatchObject({
            to: Region.Herat,
            armies: 3,
            baggage: 0,
            defender: Russian
        })
    })

    it('strikes once more for each Badal token spent', () => {
        const { table, me } = field()
        const hits = (badal: number) =>
            campaignPlan(table.hydrated, me, { cardId: 25, badal }, false, [
                pressRegion(Region.Herat)
            ]).battle?.hits
        const plain = hits(0) ?? 0
        expect(plain).toBe(cardDefinition(25).rank)
        expect(hits(1)).toBe(plain + 1)
    })

    it('takes the march back when its goal is pressed again', () => {
        const { plan } = field()
        const herat = pressRegion(Region.Herat)
        expect(plan(herat, herat).to).toBeUndefined()
    })

    it('asks for baggage where no road of the empire leads', () => {
        const { plan } = field()
        expect(plan(pressRegion(Region.Transcaspian)).baggage).toBe(2)
    })

    it('chooses between regions with armies, and sets out anew from another', () => {
        const { plan } = field({ [Region.Persia]: 1, [Region.Punjab]: 1 })
        expect(plan().from).toBeUndefined()
        const moved = plan(pressRegion(Region.Persia), pressRegion(Region.Punjab))
        expect(moved.from).toBe(Region.Punjab)
        expect(moved.to).toBeUndefined()
    })

    it('sets out from a neighbor once the first region is let go', () => {
        const { plan } = field({ [Region.Persia]: 1, [Region.Herat]: 1 })
        const persia = pressRegion(Region.Persia)
        expect(plan(persia, persia).from).toBeUndefined()
        const moved = plan(persia, persia, pressRegion(Region.Herat))
        expect(moved.from).toBe(Region.Herat)
        expect(moved.to).toBeUndefined()
    })

    it('shows the map as the Action leaves it', () => {
        const { table, me, plan } = field()
        const planned = plan(pressRegion(Region.Herat), { kind: PressKind.Strike, target: army })
        expect(planned.targets).toEqual([army])
        const shown = campaignState(table.hydrated, me, planned)
        table.act(me, send(planned))
        const { units } = table.hydrated
        expect(shown.armies(Region.Herat, British)).toBe(2)
        for (const region of Object.values(Region)) {
            for (const empire of [British, Russian, Afghan]) {
                expect(shown.armies(region, empire)).toBe(table.hydrated.armies(region, empire))
            }
        }
        expect(shown.units.tribes).toEqual(units.tribes)
    })
})

describe('planning spies’ travels', () => {
    it('counts the steps of every leg, and drops the spy pressed again', () => {
        const table = openTable([British, Russian])
        const [me = '', other = ''] = table.state.turnManager.turnOrder
        table.edit((state) => {
            lay(state, me, 3, 25)
            lay(state, other, 2)
            spy(state, me, 3)
        })
        const at = (cardId: number) => ({ cardId, post: SpyPost.Card })
        const pick: Press = { kind: PressKind.PickSpy, place: at(3) }
        const plan = (...presses: Press[]) => travelPlan(table.hydrated, me, 2, presses)
        expect(plan(pick, pick).held).toBeUndefined()
        const stepped = plan(pick, { kind: PressKind.PostSpy, place: at(25) })
        expect(stepped).toMatchObject({ legs: [{ from: at(3), to: at(25) }], stepsLeft: 1 })
        expect(stepped.state.tableauCard(25).spies).toEqual([{ playerId: me, post: SpyPost.Card }])
        expect(table.hydrated.tableauCard(25).spies).toEqual([])
    })
})

describe('planning Counter-Espionage and Commerce', () => {
    it('removes spies only where the player has one, up to the rank', () => {
        const table = openTable([British, Russian])
        const [me = '', other = ''] = table.state.turnManager.turnOrder
        table.edit((state) => {
            lay(state, me, 3, 25)
            spy(state, me, 3)
            spy(state, other, 3)
            spy(state, other, 3)
            spy(state, other, 25)
        })
        const found = exposurePlan(table.hydrated, me, 1, [])
        const theirs = { cardId: 3, playerId: other, post: SpyPost.Card }
        expect(found.exposed).toEqual([{ spy: theirs, count: 2 }])
        const done = exposurePlan(table.hydrated, me, 1, [
            { kind: PressKind.ExposeSpy, spy: theirs }
        ])
        expect(done).toMatchObject({ left: 0, exposed: [] })
    })

    it('takes a rupee a press', () => {
        const table = openTable([British, Russian])
        table.edit((state) => {
            const card = state.market[0]?.[0]
            if (card) card.rupees = 2
        })
        const press: Press = { kind: PressKind.Rupee, source: { cardId: 2 } }
        expect(commercePlan(table.hydrated, 3, [press, press])).toMatchObject({
            takings: [{ cardId: 2, rupees: 2 }],
            taken: 2,
            left: 1,
            sources: [{ rupees: 0, taken: 2 }]
        })
    })
})

describe('buying units with a Wazir', () => {
    // Ghaem Magham Farahani, three stars in Persia.
    const HOST = 4
    const tribe = {
        kind: PressKind.Unit,
        unit: { kind: PieceKind.Tribe, region: Region.Punjab }
    } as const
    const army = {
        kind: PressKind.Unit,
        unit: { kind: PieceKind.Army, region: Region.Punjab }
    } as const

    function plan(rupees: number, presses: Press[], { gap = false } = {}) {
        const table = openTable([British, Russian])
        const [me = ''] = table.state.turnManager.turnOrder
        table.edit((state) => {
            const [top] = state.market
            if (gap && top) top[top.length - 1] = null
            state.addTribes(Region.Punjab, me, 1)
            lay(state, me, HOST)
            state.getPlayerState(me).rupees = rupees
        })
        const tool = { rank: 3, wazir: Region.Punjab }
        return { me, ...consolidatePlan(table.hydrated, me, tool, presses) }
    }

    it('stands every unit bought on the map, and counts its price', () => {
        const { me, state, cost, left, places, problem } = plan(12, [tribe, tribe, army])
        expect(cost).toBe(6)
        expect(left).toBe(0)
        expect(problem).toBe('That is a unit for every star of the card')
        expect(state.tribes(Region.Punjab, me)).toBe(3)
        expect(state.armies(Region.Punjab, British)).toBe(1)
        expect(places.filter(({ bought }) => bought > 0).map(({ bought }) => bought)).toEqual([
            2, 1
        ])
    })

    it('says when the next unit cannot be paid for', () => {
        expect(plan(3, []).problem).toBeUndefined()
        expect(plan(3, [tribe]).problem).toBeDefined()
    })

    it('forgets who takes the last rupee once another unit moves it along', () => {
        // With one card fewer in a row, an even price ends between two level cards.
        const { payees } = plan(12, [tribe], { gap: true })
        expect(payees).toHaveLength(2)
        const [cardId = 0] = payees
        const chosen = { kind: PressKind.Payee, cardId } as const
        expect(plan(12, [tribe, chosen], { gap: true }).payeeId).toBe(cardId)
        expect(plan(12, [tribe, chosen, tribe], { gap: true }).payeeId).toBeUndefined()
    })
})

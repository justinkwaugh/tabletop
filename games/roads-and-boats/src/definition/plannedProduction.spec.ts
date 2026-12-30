import {
    PlanStanding,
    actionTiming,
    assertExists,
    foreseePlan,
    nextPlanMove,
    planProgress,
    playPlans,
    type GameAction
} from '@tabletop/common'
import { describe, expect, it } from 'vitest'
import { BuildingType } from '../components/buildings.js'
import { Good, countIn, goodsOf } from '../components/goods.js'
import { Module } from '../components/modules.js'
import { Subject } from '../components/research.js'
import { TransporterKind as Kind } from '../components/transporters.js'
import { undecidedOn } from '../model/conflicts.js'
import { countedAs } from '../model/fleet.js'
import {
    HydratedRoadsAndBoatsGameState,
    type RoadsAndBoatsProjectedState
} from '../model/gameState.js'
import { Phase } from '../model/phases.js'
import { lastIdlePhase } from '../model/planning.js'
import { contextOf, end, endPlan, foreseen, goes, loads, plan, planned } from '../testing/plans.js'
import { Position, from, type Counts } from '../testing/position.js'
import { engine, type Move } from '../testing/table.js'
import { ActionType } from './actions.js'

const SHARED = '1,0/0'
const ASIDE = '7,0/0'
const PASTURE = '4,0/0'

// Ann comes first where ben produces too, and cleo produces where nobody else is.
function workshop(factory = BuildingType.Sawmill, goods: Counts = {}) {
    const rows: [[number, string]] = [[0, 'p p p p p p p p']]
    const config = { [Module.Management]: true }
    const position = new Position({ rows, phase: Phase.Production, config }, 3)
    const ann = position.transporter('ann', Kind.Donkey, SHARED)
    const ben = position.transporter('ben', Kind.Donkey, SHARED)
    position.transporter('cleo', Kind.Donkey, ASIDE)
    const buildingId = position.building(factory, SHARED)
    position.building(BuildingType.Sawmill, ASIDE)
    position.drop(SHARED, goods).drop(ASIDE, { trunks: 2 })
    return { table: position.table, position, ann, ben, buildingId }
}

const saw = (buildingId: string, to: string): Move => ({
    type: ActionType.Produce,
    buildingId,
    good: Good.Boards,
    payment: [from(SHARED, { trunks: 1 })],
    to
})
const makeWagon = (buildingId: string, donkeyId: string, place: string): Move => ({
    type: ActionType.MakeTransporter,
    buildingId,
    payment: [from(place, { boards: 2 })],
    donkeyId
})
function onGround({ ground }: RoadsAndBoatsProjectedState, place: string, good: Good): number {
    return countIn(ground[place] ?? [], good)
}

describe('planning the production', () => {
    it.each<[string, Parameters<typeof workshop>, (shop: ReturnType<typeof workshop>) => Move]>([
        [
            'goods',
            [BuildingType.Sawmill, { trunks: 1 }],
            ({ buildingId, ben }) => saw(buildingId, ben)
        ],
        [
            'a transporter',
            [BuildingType.WagonFactory, { boards: 2 }],
            ({ buildingId, ben }) => makeWagon(buildingId, ben, SHARED)
        ],
        [
            'research',
            [BuildingType.Sawmill, { goose: 2, paper: 1 }],
            () => ({
                type: ActionType.Research,
                place: SHARED,
                subject: Subject.OilRigs,
                payment: [from(SHARED, { goose: 2, paper: 1 })]
            })
        ],
        [
            'a better factory',
            [BuildingType.WagonFactory, { boards: 2 }],
            ({ buildingId, table }) => {
                table.edit((state) => {
                    state.getPlayerState('ben').freshResearch = [Subject.Trucks]
                })
                return {
                    type: ActionType.UpgradeFactory,
                    buildingId,
                    to: BuildingType.TruckFactory
                }
            }
        ],
        [
            'a young donkey, for one given up there',
            [BuildingType.WagonFactory, { boards: 2 }],
            ({ position, ben }) => {
                position.transporter('ben', Kind.Donkey, PASTURE)
                position.transporter('ben', Kind.Donkey, PASTURE)
                return { type: ActionType.BreedDonkeys, tile: '4,0', retireId: ben }
            }
        ]
    ])('plans %s where somebody ahead still produces', (_what, shop, moveOf) => {
        const setting = workshop(...shop)
        const { table } = setting
        const step = planned(table, 'ben', moveOf(setting))
        expect(actionTiming(contextOf(table, 'ben'), [], step)).toBe('planned')
        table.act('ben', plan)
        expect(planProgress(contextOf(table, 'ben'), [step]).kind).toBe('held')
        table.act('ann', end(Phase.Production))
        expect(planProgress(contextOf(table, 'ben'), [step]).kind).toBe('play')
    })

    it('leaves what others hold up to them, and plays the rest at once', () => {
        const { table } = workshop()
        const aside = table.hydrated.buildingsOn('7,0')[0]
        assertExists(aside, 'Cleo has a sawmill')
        const free = planned(table, 'cleo', {
            type: ActionType.Produce,
            buildingId: aside.id,
            good: Good.Boards,
            payment: [from(ASIDE, { trunks: 1 })],
            to: ASIDE
        })
        expect(actionTiming(contextOf(table, 'cleo'), [], free)).toBe('now')
    })

    // Cleo's sawmill cuts what they leave there, and ben is the last to leave their own.
    it('counts on what the factories make of what the others leave', () => {
        const { table } = workshop(BuildingType.Sawmill, { trunks: 1 })
        const before = foreseen(table, 'ben')
        expect(onGround(before, ASIDE, Good.Boards)).toBe(4)
        expect(onGround(before, ASIDE, Good.Trunks)).toBe(0)
        expect(onGround(before, SHARED, Good.Trunks)).toBe(1)
        const after = foreseen(table, 'ben', [planned(table, 'ben', end(Phase.Production))])
        expect(onGround(after, SHARED, Good.Boards)).toBe(2)
        expect(after.players.map(({ phase }) => phase)).toEqual([
            Phase.Production,
            Phase.Movement,
            Phase.Production
        ])
    })

    it('counts on it for a player who has left the production behind too', () => {
        const { table } = workshop()
        table.act('ann', end(Phase.Production))
        expect(table.player('ben').phase).toBe(Phase.Movement)
        expect(onGround(foreseen(table, 'ben'), ASIDE, Good.Boards)).toBe(4)
    })

    it('comes to the same as foreseen once the others are done', () => {
        const { table, buildingId, ben } = workshop(BuildingType.Sawmill, { trunks: 2 })
        const turn = [
            planned(table, 'ben', saw(buildingId, ben)),
            planned(table, 'ben', end(Phase.Production)),
            planned(table, 'ben', goes(ben, '2,0/0')),
            planned(table, 'ben', end(Phase.Movement))
        ]
        const { transporters, ground } = foreseen(table, 'ben', turn)
        table.act('ben', plan)
        table.act('ann', end(Phase.Production))
        table.act('cleo', end(Phase.Production))
        const { game, state } = table
        const played = playPlans({ engine, game, state }, { playerIds: ['ben'] }, () => turn)
        expect(played?.left.get('ben')).toEqual([])
        expect(played?.result.updatedState).toMatchObject({ transporters, ground })
    })

    it('gives the turn back when somebody else has used up the goods', () => {
        const { table, buildingId, ann, ben } = workshop(BuildingType.Sawmill, { trunks: 1 })
        const step = planned(table, 'ben', saw(buildingId, ben))
        table.act('ben', plan)
        table.act('ann', saw(buildingId, ann))
        table.act('ann', end(Phase.Production))
        const move = nextPlanMove(contextOf(table, 'ben'), [step])
        expect(move?.action).toMatchObject({ type: ActionType.EndPlan, failed: true })
        table.act('ben', { ...endPlan, failed: true })
        // With nothing left to make there the phase would end by itself.
        expect(table.player('ben')).toMatchObject({
            phase: Phase.Production,
            plansAhead: PlanStanding.CalledBack
        })
        expect(table.state.activePlayerIds).toContain('ben')
    })

    it('keeps the rest of the plan when only what no longer works is left out', () => {
        const { table, ben } = workshop(BuildingType.Sawmill, { stone: 1 })
        const load = planned(table, 'ben', loads(ben, SHARED, { stone: 1 }))
        const turn = [planned(table, 'ben', end(Phase.Production)), load]
        table.act('ben', plan)
        table.act('ben', { ...endPlan, failed: true })
        table.act('ben', end(Phase.Production))
        expect(table.player('ben')).toMatchObject({
            phase: Phase.Movement,
            plansAhead: PlanStanding.CalledBack,
            acceptsOrder: false
        })
        expect(planProgress(contextOf(table, 'ben'), turn).kind).toBe('held')
        table.act('ben', { ...plan, goesOn: true })
        table.act('ann', end(Phase.Production))
        table.act('ann', end(Phase.Movement))
        expect(nextPlanMove(contextOf(table, 'ben'), turn)?.action.id).toBe(load.id)
    })

    it('knows new transporters by names that do not depend on each other', () => {
        const { table, position, ben, buildingId } = workshop(BuildingType.WagonFactory, {
            boards: 2
        })
        const other = position.transporter('ben', Kind.Donkey, PASTURE)
        const pastureId = position.building(BuildingType.WagonFactory, PASTURE)
        position.drop(PASTURE, { boards: 2 })
        const first = planned(table, 'ben', makeWagon(buildingId, ben, SHARED))
        const second = planned(table, 'ben', makeWagon(pastureId, other, PASTURE))
        // So the second does not have to wait for the first either.
        expect(actionTiming(contextOf(table, 'ben'), [first], second)).toBe('now')
        const wagons = (steps: GameAction[]) =>
            foreseen(table, 'ben', steps)
                .transporters.filter(({ kind }) => kind === Kind.Wagon)
                .map(({ id }) => id)
        const [one, two] = wagons([first, second])
        expect(wagons([first])).toEqual([one])
        expect(wagons([second])).toEqual([two])
    })

    it('knows the second of a factory by its name when the first is not made', () => {
        const { table, position, ben, buildingId } = workshop(BuildingType.WagonFactory, {
            boards: 4,
            manager: 1
        })
        const other = position.transporter('ben', Kind.Donkey, SHARED)
        table.edit((state) => {
            state.building(buildingId).batchesMade = -1
        })
        const first = planned(table, 'ben', makeWagon(buildingId, ben, SHARED))
        const second = planned(table, 'ben', {
            ...makeWagon(buildingId, other, SHARED),
            ...countedAs(
                new HydratedRoadsAndBoatsGameState(foreseen(table, 'ben', [first])),
                'ben',
                buildingId
            )
        })
        const wagons = (steps: GameAction[]) =>
            foreseen(table, 'ben', steps)
                .transporters.filter(({ kind }) => kind === Kind.Wagon)
                .map(({ id }) => id)
        const [, two] = wagons([first, second])
        expect(wagons([second])).toEqual([two])
    })

    it.each<[string, Subject, Subject]>([
        ['earlier', Subject.Trucks, Subject.OilRigs],
        ['later', Subject.OilRigs, Subject.Trucks]
    ])('does research that nobody holds up beside a plan for some %s one', (_, held, free) => {
        const { table, position } = workshop(BuildingType.Sawmill, { goose: 2, paper: 1 })
        position.transporter('ben', Kind.Donkey, PASTURE)
        position.drop(PASTURE, { goose: 2, paper: 1 })
        const research = (place: string, subject: Subject) =>
            planned(table, 'ben', {
                type: ActionType.Research,
                place,
                subject,
                payment: [from(place, { goose: 2, paper: 1 })]
            })
        const step = research(SHARED, held)
        expect(actionTiming(contextOf(table, 'ben'), [], step)).toBe('planned')
        expect(actionTiming(contextOf(table, 'ben'), [step], research(PASTURE, free))).toBe('now')
    })

    it('drops what somebody asks of a transporter that it uses up', () => {
        const { table, ann, ben, buildingId } = workshop(BuildingType.WagonFactory, { boards: 2 })
        const step = planned(table, 'ben', makeWagon(buildingId, ben, SHARED))
        table.act('ben', plan)
        table.edit((state) => {
            state.exchanges.push({
                id: 'asked',
                fromId: 'ann',
                toId: 'ben',
                transporterId: ann,
                otherId: ben,
                handovers: []
            })
        })
        expect(foreseen(table, 'ben', []).exchanges).toHaveLength(1)
        expect(foreseen(table, 'ben', [step]).exchanges).toEqual([])
    })

    it('shows beforehand what the factories will make beside the player', () => {
        const { table } = workshop(BuildingType.Sawmill, { trunks: 1 })
        const preview = () => engine.runtime.planning?.previewState?.(table.state, 'ben')
        expect(preview()).toBeUndefined()
        table.act('ben', end(Phase.Production))
        const shown = preview()
        assertExists(shown, 'Ben stands where ann still produces')
        expect(onGround(shown, SHARED, Good.Boards)).toBe(2)
        // Elsewhere it is as it is, and the turn too.
        expect(onGround(shown, ASIDE, Good.Trunks)).toBe(2)
        expect(shown.planner).toBeUndefined()
        table.act('ann', end(Phase.Production))
        expect(preview()).toBeUndefined()
    })

    it('ends no phase by itself, and says how far a plan goes instead', () => {
        const { table } = workshop()
        const first = planned(table, 'ben', end(Phase.Production))
        const moving = foreseen(table, 'ben', [first])
        const ben = moving.players.find(({ playerId }) => playerId === 'ben')
        expect(ben?.phase).toBe(Phase.Movement)

        table.edit((state) => {
            state.transporters = state.transporters.filter(({ playerId }) => playerId !== 'ben')
        })
        const { start } = foreseePlan(contextOf(table, 'ben'), []) ?? {}
        assertExists(start, 'Ben can plan')
        const through = lastIdlePhase(new HydratedRoadsAndBoatsGameState(start), 'ben')
        expect(through).toBe(Phase.Building)
        expect(() => table.act('ben', { ...end(Phase.Production), through })).toThrow('Only a plan')
        table.act('ben', plan)
        table.act('ben', { ...end(Phase.Production), through })
        expect(table.player('ben').phase).toBe(Phase.Wonder)
    })

    it('stops where somebody has brought something to build with after all', () => {
        const { table, position, ben } = workshop(BuildingType.Sawmill, { trunks: 1 })
        table.act('ben', plan)
        table.act('ann', end(Phase.Production))
        table.act('ben', end(Phase.Production))
        table.act('ben', goes(ben, '2,0/0'))
        position.drop('2,0/0', { boards: 1, stone: 1 })
        table.act('ben', { ...end(Phase.Movement), through: Phase.Building })
        expect(table.player('ben').phase).toBe(Phase.Building)
    })
})

describe('whoever plans their production', () => {
    function withManager() {
        const shop = workshop(BuildingType.Sawmill, { trunks: 1 })
        shop.table.edit((state) => {
            state.transporter(shop.ben).cargo = [...goodsOf({ manager: 1 })]
        })
        return shop
    }

    it('says first whether their manager works', () => {
        const { table } = withManager()
        expect(foreseePlan(contextOf(table, 'ben'), [])).toBeUndefined()
        expect(() => table.act('ben', plan)).toThrow('whether your manager works')
        table.act('ben', { type: ActionType.LeaveManager, tile: '1,0' })
        table.act('ben', plan)
        expect(table.player('ben').plansAhead).toBe(PlanStanding.Waits)
    })

    it('has nobody left to say that to in the plan itself', () => {
        const goods = { trunks: 1, manager: 1 }
        const { table, ben, buildingId } = workshop(BuildingType.Sawmill, goods)
        const after = foreseen(table, 'ben', [
            planned(table, 'ben', loads(ben, SHARED, { manager: 1 })),
            planned(table, 'ben', saw(buildingId, SHARED))
        ])
        expect(onGround(after, SHARED, Good.Boards)).toBe(2)
    })

    it('is asked about their manager again once a new order stands', () => {
        const { table } = withManager()
        table.act('ben', { type: ActionType.LeaveManager, tile: '1,0' })
        table.act('ben', plan)
        table.edit((state) => {
            state.idleManagers = []
        })
        table.act('cleo', end(Phase.Production))
        expect(table.state.activePlayerIds).toContain('ben')
        expect(planProgress(contextOf(table, 'ben'), [])).toEqual({ kind: 'paused' })
        table.act('ben', { type: ActionType.UseManager, tile: '1,0' })
        expect(table.state.activePlayerIds).not.toContain('ben')
    })

    it('accepts the order of the production, but not yet that of the movement', () => {
        const { table } = workshop()
        table.edit((state) => {
            state.getPlayerState('ben').acceptsOrder = false
        })
        table.act('ben', plan)
        expect(undecidedOn(table.hydrated, Phase.Production)).not.toContain('ben')
        expect(undecidedOn(table.hydrated, Phase.Movement)).toContain('ben')
        table.act('ben', endPlan)
        const { plansAhead, phase } = table.player('ben')
        expect([plansAhead, phase]).toEqual([undefined, Phase.Movement])
        table.act('ben', { type: ActionType.CallForOrder })
        expect(table.state.calls).toEqual([{ callerId: 'ben', phase: Phase.Movement }])
    })

    it('is bound to no later order by a plan that has not got past the production', () => {
        const { table } = workshop()
        table.act('ben', plan)
        table.act('ben', { ...endPlan, failed: true })
        table.act('ben', end(Phase.Production))
        table.act('ben', end(Phase.Movement))
        expect(undecidedOn(table.hydrated, Phase.Building)).toContain('ben')
    })
})

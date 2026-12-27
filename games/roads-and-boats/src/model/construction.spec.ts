import { describe, expect, it } from 'vitest'
import { BuildingType, SchoolSite } from '../components/buildings.js'
import { Mixture } from '../components/mines.js'
import { Module } from '../components/modules.js'
import { Subject } from '../components/research.js'
import { TransporterKind as Kind } from '../components/transporters.js'
import { ActionType } from '../definition/actions.js'
import { Position, from, type Counts, type Spot } from '../testing/position.js'
import { WorkKind, openSchoolSites, worksFrom } from './construction.js'
import { Phase } from './phases.js'

const IRRIGATED = 45

function site(rows: Spot['rows'], config: Spot['config'] = {}): Position {
    return new Position({ rows, phase: Phase.Building, config })
}

function build(
    position: Position,
    building: BuildingType,
    place: string,
    counts: Counts,
    extra: object = {}
) {
    position.table.act('ann', {
        type: ActionType.Build,
        building,
        place,
        payment: [from(place, counts)],
        ...extra
    })
}

describe('buildings', () => {
    it('takes its price from the tile, on the right land, one to a tile', () => {
        const position = site([[0, 'w p']]).drop('0,0/0', { boards: 3, stone: 1 })
        position.transporter('ann', Kind.Donkey, '0,0/0')
        expect(() => build(position, BuildingType.Quarry, '0,0/0', { boards: 2 })).toThrow('rock')
        expect(() => build(position, BuildingType.Woodcutter, '0,0/0', { boards: 2 })).toThrow(
            'not the price'
        )
        build(position, BuildingType.Woodcutter, '0,0/0', { boards: 1 })
        expect(() =>
            build(position, BuildingType.Sawmill, '0,0/0', { boards: 2, stone: 1 })
        ).toThrow('built on')
        expect(position.on('0,0/0')).toEqual({ boards: 2, stone: 1 })
    })

    it('uses only what lies on the same bank, unless a bridge joins them', () => {
        const position = site([[0, 'w14 p']]).drop('0,0/1', { boards: 1 })
        position.transporter('ann', Kind.Donkey, '0,0/0')
        const wood = [from('0,0/1', { boards: 1 })]
        const cut = () => build(position, BuildingType.Woodcutter, '0,0/0', {}, { payment: wood })
        expect(() => cut()).toThrow('not at hand')
        position.edit((state) => state.bridges.push(state.land().bridgeSites('0,0')[0].id))
        cut()
        expect(position.state.buildings).toHaveLength(1)
    })

    it('waits for irrigation in a desert', () => {
        const position = site([[0, 'd p']]).drop('0,0/0', { boards: 3 })
        position.transporter('ann', Kind.Donkey, '0,0/0')
        const burn = () => build(position, BuildingType.CoalBurner, '0,0/0', { boards: 3 })
        expect(() => burn()).toThrow('desert')
        position.edit((state) => {
            state.wonder = Array.from({ length: IRRIGATED }, () => null)
        })
        burn()
        expect(position.state.buildings).toHaveLength(1)
    })

    it('needs a shore for a clay pit, and a transporter that is there', () => {
        const position = site([[0, 's p p']]).drop('2,0/0', { boards: 3 })
        position.transporter('ann', Kind.Donkey, '2,0/0')
        expect(() => build(position, BuildingType.ClayPit, '2,0/0', { boards: 3 })).toThrow('shore')
        position.drop('1,0/0', { boards: 3 })
        expect(() => build(position, BuildingType.ClayPit, '1,0/0', { boards: 3 })).toThrow(
            'no transporter'
        )
    })

    it('puts up an oil rig from boats that hold everything', () => {
        const position = site([[0, 's s']])
        const raft = position.transporter('ann', Kind.Raft, '0,0/0', { cargo: { boards: 3 } })
        const other = position.transporter('ann', Kind.Raft, '0,0/0', { cargo: { stone: 1 } })
        const payment = [from(raft, { boards: 3 }), from(other, { stone: 1 })]
        const drill = () => build(position, BuildingType.OilRig, '0,0/0', {}, { payment })
        expect(() => drill()).toThrow('researched')
        position.edit((state) => state.getPlayerState('ann').research.push(Subject.OilRigs))
        drill()
        expect(position.state.buildings[0].type).toBe(BuildingType.OilRig)
    })

    it('fills a mine, and digs it deeper', () => {
        const position = site([[0, 'm p']]).drop('0,0/0', { boards: 3, stone: 1, iron: 1, fuel: 1 })
        position.transporter('ann', Kind.Donkey, '0,0/0')
        const price = { boards: 3, stone: 1 }
        const big = { mixture: Mixture.Big }
        expect(() => build(position, BuildingType.Mine, '0,0/0', price, big)).toThrow('that way')
        build(position, BuildingType.Mine, '0,0/0', price)
        const [mine] = position.state.buildings
        expect(mine.ore).toEqual({ gold: 3, iron: 3 })
        position.edit((state) => {
            state.getPlayerState('ann').research.push(Subject.NewShafts, Subject.SpecializedMines)
        })
        position.table.act('ann', {
            type: ActionType.DigShaft,
            buildingId: mine.id,
            mixture: Mixture.AllGold,
            payment: [from('0,0/0', { iron: 1, fuel: 1 })]
        })
        expect(position.state.building(mine.id).ore).toEqual({ gold: 7, iron: 3 })
    })

    it('has one business school for each kind of land', () => {
        const position = site([[0, 'w w']], { [Module.Management]: true }).drop('0,0/0', {
            boards: 2
        })
        position.building(BuildingType.BusinessSchool, '1,0/0', { school: SchoolSite.Woods })
        position.transporter('ann', Kind.Donkey, '0,0/0')
        const found = () => build(position, BuildingType.BusinessSchool, '0,0/0', { boards: 2 })
        expect(() => found()).toThrow('has its business school')
        position.edit((state) => (state.buildings = []))
        found()
        expect(position.state.buildings[0].school).toBe(SchoolSite.Woods)
    })

    it('is put up by a transporter that carries another', () => {
        const position = site([[0, 'w p']]).drop('0,0/0', { boards: 1 })
        const wagon = position.transporter('ann', Kind.Wagon, '0,0/0')
        const donkey = position.transporter('ann', Kind.Donkey, '0,0/0')
        position.edit((state) => (state.transporter(donkey).aboard = wagon))
        build(position, BuildingType.Woodcutter, '0,0/0', { boards: 1 })
        expect(position.state.buildings).toHaveLength(1)
    })

    it('keeps the color a watered desert was printed in for its school', () => {
        const position = site([[0, 'd p']], { [Module.Management]: true }).edit((state) => {
            state.wonder = Array.from({ length: IRRIGATED }, () => null)
        })
        expect(openSchoolSites(position.state, position.state.land(), '0,0')).toEqual([
            SchoolSite.Desert
        ])
    })

    it('asks for the kind of school or ore where there is a choice', () => {
        const position = site([[0, 'w s']], { [Module.Management]: true }).drop('0,0/0', {
            boards: 2
        })
        position.transporter('ann', Kind.Donkey, '0,0/0')
        const found = (extra = {}) =>
            build(position, BuildingType.BusinessSchool, '0,0/0', { boards: 2 }, extra)
        expect(() => found()).toThrow('more than one way')
        found({ school: SchoolSite.Shore })
        expect(position.state.buildings[0].school).toBe(SchoolSite.Shore)
    })
})

describe('roads and bridges', () => {
    const road = (position: Position, lane: string, place: string) =>
        position.table.act('ann', {
            type: ActionType.BuildRoad,
            lane,
            from: place,
            payment: [from(place, { stone: 1 })]
        })

    it('joins two land tiles for a stone from either end', () => {
        const position = site([[0, 'p d s']]).drop('1,0/0', { stone: 3 })
        position.transporter('ann', Kind.Donkey, '1,0/0')
        road(position, '0,0:0', '1,0/0')
        expect(position.state.roads).toEqual(['0,0:0'])
        expect(() => road(position, '0,0:0', '1,0/0')).toThrow('There is a road')
        expect(() => road(position, '1,0:0', '1,0/0')).toThrow('over land')
    })

    it('leaves a city over a bridge', () => {
        const position = site([[0, 'c p']]).drop('0,0/0', { stone: 2 })
        position.transporter('ann', Kind.Donkey, '0,0/0')
        expect(() => road(position, '0,0:0', '0,0/0')).toThrow('moat')
        position.table.act('ann', {
            type: ActionType.BuildBridge,
            bridge: '0,0/m0',
            from: '0,0/0',
            payment: [from('0,0/0', { stone: 1 })]
        })
        road(position, '0,0:0', '0,0/0')
        expect(position.state.roads).toHaveLength(1)
    })

    it('crosses no desert river before it is watered', () => {
        const position = site([[0, 'p d03 p']]).drop('1,0/0', { stone: 1 })
        position.transporter('ann', Kind.Donkey, '1,0/0')
        const [{ id: bridge }] = position.state.land().bridgeSites('1,0')
        const cross = () =>
            position.table.act('ann', {
                type: ActionType.BuildBridge,
                bridge,
                from: '1,0/0',
                payment: [from('1,0/0', { stone: 1 })]
            })
        expect(() => cross()).toThrow('desert')
        position.edit((state) => {
            state.wonder = Array.from({ length: IRRIGATED }, () => null)
        })
        cross()
        expect(position.state.bridges).toEqual([bridge])
    })

    it('leads no bridge out to sea', () => {
        const position = site([[0, 's c p']]).drop('1,0/0', { stone: 1 })
        position.transporter('ann', Kind.Donkey, '1,0/0')
        const cross = (side: number) =>
            position.table.act('ann', {
                type: ActionType.BuildBridge,
                bridge: `1,0/m${side}`,
                from: '1,0/0',
                payment: [from('1,0/0', { stone: 1 })]
            })
        expect(() => cross(3)).toThrow('out to sea')
        cross(0)
        expect(position.state.bridges).toEqual(['1,0/m0'])
    })
})

describe('walls', () => {
    const wall = (position: Position, playerId: string, place: string, stone: number) =>
        position.table.act(playerId, {
            type: ActionType.BuildWall,
            edge: '0,0:0',
            from: place,
            payment: [from(place, { stone })]
        })
    const wreck = (position: Position, playerId: string, place: string, boards: number) =>
        position.table.act(playerId, {
            type: ActionType.BreakWall,
            edge: '0,0:0',
            from: place,
            payment: [from(place, { boards })]
        })

    it('costs a stone more for each time it gets stronger', () => {
        const position = site([[0, 'p p']]).drop('0,0/0', { stone: 6 })
        position.transporter('ann', Kind.Donkey, '0,0/0')
        for (const price of [1, 2, 3]) wall(position, 'ann', '0,0/0', price)
        expect(position.state.walls).toEqual([{ edge: '0,0:0', strength: 3, ownerId: 'ann' }])
        expect(position.on('0,0/0')).toEqual({})
    })

    it('is broken for boards, and can then be taken over', () => {
        const position = site([[0, 'p p']]).drop('1,0/0', { boards: 3, stone: 3 })
        position.edit((state) => state.walls.push({ edge: '0,0:0', strength: 2, ownerId: 'ben' }))
        position.transporter('ann', Kind.Donkey, '1,0/0')
        expect(() => wall(position, 'ann', '1,0/0', 3)).toThrow('not yours')
        wreck(position, 'ann', '1,0/0', 3)
        expect(position.state.walls).toEqual([{ edge: '0,0:0', strength: 2 }])
        wall(position, 'ann', '1,0/0', 3)
        expect(position.state.walls).toEqual([{ edge: '0,0:0', strength: 3, ownerId: 'ann' }])
    })

    it('costs two more from the sea', () => {
        const position = site([[0, 's p']])
        const raft = position.transporter('ann', Kind.Raft, '0,0/0', { cargo: { stone: 3 } })
        position.table.act('ann', {
            type: ActionType.BuildWall,
            edge: '0,0:0',
            from: '0,0/0',
            payment: [from(raft, { stone: 3 })]
        })
        expect(position.state.walls).toHaveLength(1)
    })

    it('puts a boat docked there back at sea', () => {
        const position = site([[0, 's p']]).drop('1,0/0', { stone: 1 })
        position.transporter('ann', Kind.Donkey, '1,0/0')
        const raft = position.transporter('ben', Kind.Raft, '1,0/0', { dock: 3 })
        const own = position.transporter('ann', Kind.Raft, '1,0/0', { dock: 3 })
        wall(position, 'ann', '1,0/0', 1)
        expect(position.find(raft)).toMatchObject({ place: '0,0/0' })
        expect(position.find(raft).dock).toBeUndefined()
        expect(position.find(own)).toMatchObject({ place: '1,0/0', dock: 3 })
    })

    it('stands on no edge between two seas', () => {
        const position = site([[0, 's s']])
        const raft = position.transporter('ann', Kind.Raft, '0,0/0', { cargo: { stone: 3 } })
        expect(() =>
            position.table.act('ann', {
                type: ActionType.BuildWall,
                edge: '0,0:0',
                from: '0,0/0',
                payment: [from(raft, { stone: 3 })]
            })
        ).toThrow('No wall stands')
    })

    it('needs no bridge over a moat with a boat of the builder in it', () => {
        const position = site([[0, 'c p']]).drop('0,0/0', { stone: 1 })
        const donkey = position.transporter('ann', Kind.Donkey, '0,0/0')
        expect(() => wall(position, 'ann', '0,0/0', 1)).toThrow('moat')
        position.edit((state) => {
            state.transporters = state.transporters.filter(({ id }) => id !== donkey)
        })
        const raft = position.transporter('ann', Kind.Raft, '0,0/r0', { cargo: { stone: 1 } })
        position.table.act('ann', {
            type: ActionType.BuildWall,
            edge: '0,0:0',
            from: '0,0/r0',
            payment: [from(raft, { stone: 1 })]
        })
        expect(position.state.walls).toHaveLength(1)
    })
})

describe('bombs', () => {
    const config = { [Module.Bombs]: true }

    it('destroys everything on the tile that was not strengthened', () => {
        const position = site([[0, 'c p']], config).drop('0,0/0', { bomb: 1, stone: 1 })
        const sawmill = position.building(BuildingType.Sawmill, '0,0/0')
        const mint = position.building(BuildingType.Mint, '0,0/0')
        position.transporter('ann', Kind.Donkey, '0,0/0')
        position.table.act('ann', {
            type: ActionType.Strengthen,
            buildingId: mint,
            payment: [from('0,0/0', { stone: 1 })]
        })
        const bomb = (buildingId: string) =>
            position.table.act('ann', {
                type: ActionType.BombBuilding,
                buildingId,
                payment: [from('0,0/0', { bomb: 1 })]
            })
        expect(() => bomb(mint)).toThrow('bomb-proof')
        bomb(sawmill)
        expect(position.state.buildings.map(({ id }) => id)).toEqual([mint])
    })
})

describe('what can be built from here', () => {
    it('lists only what can be paid for', () => {
        const position = site([[0, 'w p']]).drop('0,0/0', { boards: 1, stone: 1 })
        const donkey = position.transporter('ann', Kind.Donkey, '0,0/0')
        const works = worksFrom(position.state, position.find(donkey))
        const names = works.map((work) =>
            work.kind === WorkKind.Building ? work.building : work.kind
        )
        expect(names).toEqual([
            BuildingType.Woodcutter,
            BuildingType.Papermill,
            WorkKind.Road,
            WorkKind.Wall
        ])
    })
})

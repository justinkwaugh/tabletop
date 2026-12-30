// @vitest-environment node
import { describe, expect, it } from 'vitest'
import {
    ActionType,
    BuildingType,
    Good,
    Phase,
    Terrain,
    TransporterKind,
    isMove,
    isStartTurn
} from '@tabletop/roads-and-boats'
import { recordedAction } from '../../testing/actions.js'
import { scenarioActions, scenarioFiles } from '../../testing/scenarios.js'
import { gathered, withDeed, type Deed, type Trip } from './deeds.js'
import {
    historyEntries,
    type EntryKind,
    type EntryOf,
    type HistoryEntry
} from './historyEntries.js'

const actions = scenarioActions('turn-five')
const entries = historyEntries(actions)
const isWork = (entry: HistoryEntry): entry is EntryOf<'work'> => entry.kind === 'work'

describe('the history of a game', () => {
    it('goes turn by turn after the homes', () => {
        expect(entries[0].kind).toBe('homes')
        expect(entries.flatMap((entry) => (entry.kind === 'turn' ? [entry.turn] : []))).toEqual(
            actions.filter(isStartTurn).map((_, index) => index + 1)
        )
    })

    it('gathers what a player does in a phase in one entry, whoever comes in between', () => {
        const keys = new Set<string>()
        let turn = 0
        for (const entry of entries) {
            if (entry.kind === 'turn') turn = entry.turn
            if (!isWork(entry)) continue
            const key = `${turn} ${entry.playerId} ${entry.phase}`
            expect(keys.has(key), key).toBe(false)
            keys.add(key)
        }
        expect(keys.size).toBeGreaterThan(8)
    })

    it('takes up in the phase the players are in when it begins in between', () => {
        const built = recordedAction(ActionType.BuildRoad, 'ann')
        const inBuilding = new Map([['ann', Phase.Building]])
        expect(historyEntries([built], inBuilding)).toMatchObject([
            { kind: 'work', phase: Phase.Building }
        ])
    })

    it.each([
        [Phase.Building, 'the last phase that one Done has ended', { through: Phase.Movement }],
        [Phase.Movement, 'the phase that it stopped in', {}]
    ])('goes on in the %s phase, after %s', (phase, _what, got) => {
        const ended = recordedAction(ActionType.EndPhase, 'ann', {
            phase: Phase.Production,
            through: Phase.Movement,
            metadata: { made: [], wasted: [], ...got }
        })
        const built = recordedAction(ActionType.BuildRoad, 'ann')
        expect(historyEntries([ended, built])).toMatchObject([{ kind: 'work', phase }])
    })

    it('counts every step of every transporter', () => {
        const steps = actions.filter(isMove).reduce((sum, { path }) => sum + path.length, 0)
        const told = entries
            .filter(isWork)
            .flatMap(({ deeds }) => deeds)
            .reduce((sum, deed) => sum + (deed.kind === 'trip' ? deed.steps : 0), 0)
        expect(told).toBe(steps)
    })

    it.each(scenarioFiles)('names every entry of %s once', (_, { actions: recorded }) => {
        const told = historyEntries(recorded)
        expect(new Set(told.map(({ id }) => id)).size).toBe(told.length)
    })
})

const trip = (transporterId: string, details: Partial<Trip> = {}): Trip => ({
    kind: 'trip',
    transporterId,
    mover: TransporterKind.Donkey,
    load: [],
    to: '0,1/0',
    ground: Terrain.Woods,
    dropped: [],
    steps: 2,
    by: 'way',
    count: 1,
    actionIds: [],
    ...details
})

describe('deeds that belong together', () => {
    const cargo = (loaded: number, unloaded: number, place = '0,0/0', of = 'wagon'): Deed => ({
        kind: 'cargo',
        transporterId: of,
        place,
        loaded: loaded > 0 ? [{ good: Good.Boards, count: loaded }] : [],
        unloaded: unloaded > 0 ? [{ good: Good.Boards, count: unloaded }] : [],
        actionIds: []
    })
    const drive = trip('wagon')

    it('keeps only what stayed on board', () => {
        const [deed, ...others] = withDeed(withDeed([], cargo(3, 0)), cargo(0, 1))
        expect(others).toEqual([])
        expect(deed).toEqual(cargo(2, 0))
    })

    it('tells what was brought to another place', () => {
        const deeds = [cargo(3, 0), drive, cargo(0, 3, '0,1/0'), drive]
        expect(deeds.reduce<Deed[]>(withDeed, [])).toEqual(deeds)
    })

    it('tells the end of a trip on which more was loaded', () => {
        const deeds = [drive, cargo(1, 0, '0,1/0'), { ...drive, to: '0,2/0' }]
        expect(deeds.reduce<Deed[]>(withDeed, [])).toEqual([
            cargo(1, 0, '0,1/0'),
            { ...drive, to: '0,2/0', steps: 4 }
        ])
    })

    it('does not set the load of one transporter against that of another', () => {
        const deeds = [cargo(0, 2), cargo(2, 0, '0,0/0', 'truck')]
        const told = deeds.reduce<Deed[]>(withDeed, [])
        expect(told).toEqual(deeds)
        expect(gathered(told)).toEqual([cargo(2, 2)])
    })

    it('adds up the roads of a phase, and keeps the bridges apart', () => {
        const line = (kind: 'road' | 'bridge'): Deed => ({
            kind: 'line',
            line: kind,
            count: 1,
            actionIds: []
        })
        const deeds = [line('road'), line('bridge'), line('road')].reduce<Deed[]>(withDeed, [])
        expect(deeds).toEqual([{ ...line('road'), count: 2 }, line('bridge')])
    })
})

describe('trips told together', () => {
    const stone = [{ good: Good.Stone, count: 1 }]

    it('are those of the same kind with the same load to the same ground', () => {
        const [together, ...others] = gathered([trip('ann:1'), trip('ann:2', { to: '0,2/0' })])
        expect(others).toEqual([])
        expect(together).toMatchObject({ count: 2, steps: 4, to: '0,1/0' })
    })

    it('are apart when anything about them differs', () => {
        const trips = [
            trip('ann:1'),
            trip('ann:2', { ground: Terrain.Rock }),
            trip('ann:3', { mover: TransporterKind.Wagon }),
            trip('ann:4', { load: stone }),
            trip('ann:5', { dropped: stone })
        ]
        expect(gathered(trips)).toEqual(trips)
    })

    it('leave what was done in between in its place', () => {
        const making: Deed = {
            kind: 'made',
            goods: [{ good: Good.Boards, count: 2 }],
            actionIds: []
        }
        const told = gathered([trip('ann:1'), making, trip('ann:2')])
        expect(told.map(({ kind }) => kind)).toEqual(['trip', 'made'])
    })
})

describe('a turn told', () => {
    const { AcceptExchange, AnswerPrayer, CallForOrder, ChooseSlot, EndPhase } = ActionType
    const nothing = { made: [], wasted: [] }
    const report = (turn: number, more: object = {}) => ({
        turn,
        burned: [],
        output: [],
        bred: [],
        unattended: [],
        wasted: [],
        ...more
    })
    const only = (kind: EntryKind, told: readonly HistoryEntry[]) =>
        told.filter((entry) => entry.kind === kind)
    const endPhase = (playerId: string, phase: Phase, metadata: object = nothing) =>
        recordedAction(EndPhase, playerId, { phase, metadata })
    const travel = {
        transporterId: 'ann:1',
        geese: 0,
        metadata: {
            kind: TransporterKind.Donkey,
            from: '0,0/0',
            ground: Terrain.Desert,
            load: []
        }
    }

    it('tells every trip of a player under movement', () => {
        const move = () =>
            recordedAction(ActionType.Move, 'ann', { ...travel, path: [{ place: '0,1/0' }] })
        const told = historyEntries([
            endPhase('ann', Phase.Production),
            move(),
            endPhase('ben', Phase.Production),
            move()
        ])
        expect(told).toHaveLength(1)
        expect(told[0]).toMatchObject({
            playerId: 'ann',
            phase: Phase.Movement,
            deeds: [{ kind: 'trip', steps: 2, ground: Terrain.Desert }]
        })
    })

    it('tells what a plane dropped apart from what it landed with', () => {
        const [gold, stone] = [Good.Gold, Good.Stone].map((good) => ({ good, count: 1 }))
        const { transporterId } = travel
        const goose = { good: Good.Goose, count: 1 }
        const [laden, unladen] = [
            [{ ...gold, count: 2 }, stone],
            [gold, goose]
        ].map((load) => ({ ...travel.metadata, load }))
        const drop = (goods: object[], geese = 0) =>
            recordedAction(ActionType.DropGoods, 'ann', {
                transporterId,
                to: '1,0/0',
                goods,
                geese
            })
        const flight = [
            recordedAction(ActionType.Fly, 'ann', {
                transporterId,
                to: '1,0',
                geese: 2,
                metadata: laden
            }),
            drop([gold]),
            drop([], 1),
            drop([stone])
        ]
        const dropped = [stone, gold, goose]
        const isFlight = { kind: 'trip', load: [gold, goose], dropped }
        expect(historyEntries(flight)).toMatchObject([{ deeds: [{ ...isFlight, by: 'above' }] }])
        const landing = recordedAction(ActionType.LandPlane, 'ann', {
            transporterId,
            to: '1,0/0',
            metadata: unladen
        })
        expect(historyEntries([...flight, landing])).toMatchObject([
            { deeds: [{ ...isFlight, by: 'air' }] }
        ])
    })

    it('tells what was used up for nothing where a player leaves production', () => {
        const wasted = [
            {
                type: BuildingType.Mint,
                place: '0,0/0',
                goods: [{ good: Good.Gold, count: 1 }]
            }
        ]
        const [told] = historyEntries([endPhase('ann', Phase.Production, { made: [], wasted })])
        expect(told).toMatchObject({
            phase: Phase.Production,
            deeds: [{ kind: 'wasted', goods: [{ good: Good.Gold, count: 1 }] }]
        })
    })

    it('tells the fires of the power plants under the turn they are lit for', () => {
        const told = historyEntries([
            recordedAction(ActionType.EndTurn),
            recordedAction(ActionType.FirePlant, 'ann', { good: Good.Fuel }),
            recordedAction(ActionType.StartTurn, undefined, {
                metadata: report(2)
            })
        ])
        expect(told.map(({ kind }) => kind)).toEqual(['turn', 'fires'])
    })

    it('adds up what the land yields as a turn begins, by kind of building', () => {
        const run = (type: BuildingType, place: string, good: Good) => ({
            buildingId: `${type} ${place}`,
            type,
            place,
            goods: [{ good, count: 1 }]
        })
        const [turn, land] = historyEntries([
            recordedAction(ActionType.StartTurn, undefined, {
                metadata: report(4, {
                    output: [
                        run(BuildingType.Woodcutter, '0,0/0', Good.Trunks),
                        run(BuildingType.Quarry, '1,0/0', Good.Stone),
                        run(BuildingType.Woodcutter, '2,0/0', Good.Trunks)
                    ],
                    unattended: [run(BuildingType.Quarry, '3,0/0', Good.Stone)],
                    bred: ['0,0', '4,0'],
                    wasted: [run(BuildingType.Mint, '5,0/0', Good.Gold)]
                })
            })
        ])
        expect(turn).toMatchObject({ kind: 'turn', turn: 4 })
        expect(land).toMatchObject({
            kind: 'land',
            yields: [
                { type: BuildingType.Woodcutter, goods: [{ good: Good.Trunks, count: 2 }] },
                { type: BuildingType.Quarry, goods: [{ good: Good.Stone, count: 2 }] }
            ],
            geese: 2,
            wasted: [{ good: Good.Gold, count: 1 }]
        })
    })

    it('tells what the power plants burned of their own accord', () => {
        const burned = ['1,3/0', '2,0/0'].map((place) => ({ place, good: Good.Trunks }))
        const [, land] = historyEntries([
            recordedAction(ActionType.StartTurn, undefined, { metadata: report(4, { burned }) })
        ])
        expect(land).toMatchObject({
            kind: 'land',
            burned: [{ good: Good.Trunks, count: 2 }]
        })
    })

    it('says nothing of a land that yields nothing', () => {
        const told = historyEntries([
            recordedAction(ActionType.StartTurn, undefined, { metadata: report(4) })
        ])
        expect(told.map(({ kind }) => kind)).toEqual(['turn'])
    })

    it('keeps the fires of one turn apart from those of the next', () => {
        const turn = (number: number) =>
            recordedAction(ActionType.StartTurn, undefined, {
                metadata: report(number)
            })
        const fire = (playerId: string) =>
            recordedAction(ActionType.FirePlant, playerId, { good: Good.Fuel })
        const told = historyEntries([fire('ann'), fire('ben'), turn(2), fire('cleo'), turn(3)])
        expect(told).toMatchObject([
            { kind: 'turn', turn: 2 },
            { kind: 'fires', fires: [{ playerId: 'ann' }, { playerId: 'ben' }] },
            { kind: 'turn', turn: 3 },
            { kind: 'fires', fires: [{ playerId: 'cleo' }] }
        ])
    })

    it('tells which boats were given up when a sea dried up, and nothing of those kept', () => {
        const giveUp = (playerId: string, ...kinds: TransporterKind[]) =>
            recordedAction(ActionType.GiveUpBoats, playerId, {
                transporterIds: [],
                metadata: { boats: kinds.map((kind) => ({ kind, place: '2,2/0' })) }
            })
        expect(historyEntries([giveUp('ann', TransporterKind.Raft), giveUp('ben')])).toMatchObject([
            {
                kind: 'work',
                playerId: 'ann',
                deeds: [{ kind: 'gaveUp', boats: [TransporterKind.Raft] }]
            }
        ])
    })

    it('gives each order to the call it answers, the earliest phase first', () => {
        const call = (playerId: string, phase: Phase) =>
            recordedAction(CallForOrder, playerId, { metadata: { phase } })
        const slot = (order: string[]) =>
            recordedAction(ChooseSlot, order[0], { slot: 0, metadata: { order } })
        const told = historyEntries([
            call('ann', Phase.Building),
            call('ben', Phase.Movement),
            recordedAction(AnswerPrayer, 'cleo', { stays: false }),
            slot(['ben', 'cleo', 'ann']),
            slot(['cleo', 'ann', 'ben'])
        ])
        expect(only('order', told)).toMatchObject([
            { callerId: 'ann', gaveUp: [], order: ['cleo', 'ann', 'ben'] },
            { callerId: 'ben', gaveUp: ['cleo'], order: ['ben', 'cleo', 'ann'] }
        ])
    })

    it('tells who gave, took and ferried what in an exchange', () => {
        const goods = [{ good: Good.Boards, count: 1 }]
        const exchange = {
            id: 'ann#1',
            fromId: 'ann',
            toId: 'ben',
            transporterId: 'ann:1',
            otherId: 'ben:1',
            handovers: [
                { from: 'ann:1', to: 'ben:1', goods },
                { from: '0,0/0', to: 'ann:1', goods },
                { from: '0,0/0', to: '0,0/1', goods }
            ]
        }
        const told = historyEntries([
            recordedAction(AcceptExchange, 'ben', { offerId: 'ann#1', metadata: { exchange } })
        ])
        expect(told).toMatchObject([
            {
                kind: 'deal',
                bargain: { fromId: 'ann', toId: 'ben', give: goods, take: [] },
                passed: [
                    { playerId: 'ann', verb: 'took' },
                    { playerId: 'ben', verb: 'ferried' }
                ]
            }
        ])
    })

    it('tells who fled the flood, and what the sea took after that', () => {
        const report = {
            transporters: [{ playerId: 'ben', kind: TransporterKind.Wagon }],
            goods: [{ good: Good.Trunks, count: 2 }],
            buildings: [BuildingType.Woodcutter]
        }
        const told = historyEntries([
            endPhase('ann', Phase.Building),
            recordedAction(ActionType.Flee, 'ann', { ...travel, to: { place: '0,1/0' } }),
            recordedAction(ActionType.MoveHome, 'ann', { to: '0,1/0' }),
            recordedAction(ActionType.SinkLand, undefined, { metadata: report })
        ])
        expect(told).toMatchObject([
            {
                kind: 'work',
                phase: Phase.Wonder,
                deeds: [{ kind: 'trip', by: 'refuge' }, { kind: 'home' }]
            },
            { kind: 'flood', report }
        ])
    })
})

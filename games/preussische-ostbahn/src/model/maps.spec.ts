import { describe, expect, it } from 'vitest'
import { ActionType } from '../definition/actions.js'
import { MachineState } from '../definition/states.js'
import { readMapId } from '../definition/setup.js'
import { MapId } from '../components/mapId.js'
import { boardMap } from '../components/maps.js'
import { PARIS } from '../components/maps/franceRails.js'
import { RailroadId } from '../components/railroads.js'
import { planExpansion } from '../testing/expansionPlan.js'
import { Table } from '../testing/table.js'
import { reachableCities } from './endCheck.js'
import { canEnter } from './expansion.js'
import { HydratedOstbahnGameState } from './gameState.js'
import { paysDividends, railroadIncome } from './network.js'
import type { RailroadState } from './railroadState.js'

const FRANCE = boardMap(MapId.FranceRails)
const SPAIN = boardMap(MapId.SpainRails)

function board(mapId: MapId, tracks: Partial<Record<RailroadId, string[]>> = {}): RailroadState[] {
    return boardMap(mapId).railroads.map((railroad) => ({
        id: railroad.id,
        treasury: 100,
        owners: ['p0'],
        track: tracks[railroad.id] ?? (railroad.homeSpaceId ? [railroad.homeSpaceId] : [])
    }))
}

function costs(mapId: MapId, railroads: RailroadState[], id: RailroadId, spaceIds: string[]) {
    return planExpansion(boardMap(mapId), railroads, id, spaceIds)?.costs
}

describe('choosing the map', () => {
    it('plays Preußische Ostbahn unless another map is chosen', () => {
        expect(readMapId({})).toBe(MapId.PreussischeOstbahn)
        expect(readMapId({ map: MapId.SpainRails })).toBe(MapId.SpainRails)
        expect(() => readMapId({ map: 'Atlantis' })).toThrow()
    })

    it('records the chosen map and sets out its railroads in auction order', () => {
        const table = new Table(4, 11, MapId.FranceRails)
        expect(table.state.mapId).toBe(MapId.FranceRails)
        expect(table.state.railroads.map((railroad) => railroad.id)).toEqual(FRANCE.railroadIds)
        expect(FRANCE.railroads.map((railroad) => railroad.track)).toEqual([
            20, 17, 14, 16, 12, 11, 13, 15
        ])
        expect(table.state.shareAuction?.railroadId).toBe(RailroadId.Bordeaux)
    })

    it('plays Preußische Ostbahn for a game stored before the map choice', () => {
        const table = new Table(4)
        const { mapId: _, ...stored } = table.state
        expect(new HydratedOstbahnGameState(stored).map.id).toBe(MapId.PreussischeOstbahn)
    })
})

describe('France Rails', () => {
    it('reads the printed map', () => {
        expect(FRANCE.cityValue(PARIS)).toBe(3)
        expect(FRANCE.cityValue('lyon')).toBe(2)
        expect(FRANCE.cityValue('bordeaux')).toBe(2)
        expect(FRANCE.neighbors(PARIS).map((id) => FRANCE.space(id).kind)).toEqual(
            Array(6).fill('Approach')
        )
    })

    it('blocks track across the impassable hexsides', () => {
        expect(FRANCE.neighbors('caen')).not.toContain('leHavre')
        expect(FRANCE.neighbors('r12c9')).toEqual(['bordeaux', 'r13c8'])
    })

    it('starts each railroad at the income of its home city', () => {
        const incomes = board(MapId.FranceRails).map((railroad) => railroadIncome(FRANCE, railroad))
        expect(incomes).toEqual([2, 1, 1, 1, 1, 1, 1, 1])
    })

    it('adds a dollar of Marseille income for every three cities', () => {
        const income = (track: string[]) =>
            railroadIncome(FRANCE, { id: RailroadId.Marseille, treasury: 0, owners: [], track })
        expect(income(['marseille', 'toulon'])).toBe(2)
        expect(income(['marseille', 'toulon', 'r16c29', 'avignon'])).toBe(3 + 1)
        expect(income(['marseille', 'toulon', 'avignon', 'nimes'])).toBe(4 + 1)
        expect(income(['marseille', 'toulon', 'avignon', 'nimes', 'lyon', 'macon'])).toBe(7 + 2)
    })

    it('builds a dollar cheaper in hills and mountains for St Étienne', () => {
        expect(
            costs(MapId.FranceRails, board(MapId.FranceRails), RailroadId.StEtienne, [
                'r12c21',
                'r12c25'
            ])
        ).toEqual([2, 2])
    })

    it('builds a dollar dearer for Rouen', () => {
        expect(
            costs(MapId.FranceRails, board(MapId.FranceRails), RailroadId.Rouen, [
                'r3c18',
                'dieppe'
            ])
        ).toEqual([3, 3])
    })

    it('allows one Paris approach per railroad', () => {
        const railroads = board(MapId.FranceRails, {
            [RailroadId.Rouen]: ['rouen', 'r4c17']
        })
        expect(canEnter(FRANCE, railroads, ['rouen', 'r4c17'], 'r4c19')).toBe(false)
        expect(canEnter(FRANCE, railroads, ['rouen', 'r4c17'], PARIS)).toBe(true)
    })

    it('pays no Rennes dividends until Rennes reaches Paris', () => {
        const rennes = (track: string[]) => ({
            id: RailroadId.Rennes,
            treasury: 0,
            owners: [],
            track
        })
        expect(paysDividends(rennes(['rennes', 'r5c10', 'alencon']))).toBe(false)
        expect(paysDividends(rennes(['rennes', 'r6c15', 'r5c16', PARIS]))).toBe(true)
    })
})

describe('Spain Rails', () => {
    it('reads the printed map', () => {
        expect(SPAIN.cityValue('madrid')).toBe(3)
        expect(
            ['bilbao', 'barcelona', 'valencia', 'sevilla'].map((id) => SPAIN.cityValue(id))
        ).toEqual([2, 2, 2, 2])
        expect(SPAIN.startCityIds).toHaveLength(13)
    })

    it('lets two railroads share a rural hex, at no extra cost', () => {
        const railroads = board(MapId.SpainRails, {
            [RailroadId.Naranja]: ['madrid'],
            [RailroadId.Morado]: ['toledo', 'r8c16'],
            [RailroadId.Verde]: ['avila', 'r8c16']
        })
        expect(costs(MapId.SpainRails, railroads, RailroadId.Naranja, ['r8c18'])).toEqual([2])
        expect(canEnter(SPAIN, railroads, ['madrid'], 'r8c16')).toBe(false)
        railroads[2].track = ['avila']
        expect(costs(MapId.SpainRails, railroads, RailroadId.Naranja, ['r8c16'])).toEqual([2])
    })

    it('lets three railroads into a city, the later ones paying the City Penalty', () => {
        const railroads = board(MapId.SpainRails, {
            [RailroadId.Naranja]: ['madrid'],
            [RailroadId.Morado]: ['r8c16'],
            [RailroadId.Verde]: ['r8c18'],
            [RailroadId.Amarillo]: ['r7c19']
        })
        expect(costs(MapId.SpainRails, railroads, RailroadId.Morado, ['madrid'])).toEqual([3])
        railroads[1].track.push('madrid')
        expect(costs(MapId.SpainRails, railroads, RailroadId.Verde, ['madrid'])).toEqual([4])
        railroads[2].track.push('madrid')
        expect(canEnter(SPAIN, railroads, railroads[3].track, 'madrid')).toBe(false)
    })

    it('closes a full city to the end-of-game reach', () => {
        const railroads = board(MapId.SpainRails, {
            [RailroadId.Naranja]: ['madrid'],
            [RailroadId.Morado]: ['segovia', 'madrid'],
            [RailroadId.Verde]: ['toledo'],
            [RailroadId.Amarillo]: ['avila']
        })
        expect(reachableCities(SPAIN, railroads, railroads[2])).toContain('madrid')
        railroads[3].track.push('madrid')
        expect(reachableCities(SPAIN, railroads, railroads[2])).not.toContain('madrid')
    })

    describe('the opening', () => {
        it('has each first buyer place their railroad in an empty start city', () => {
            const table = new Table(4, 11, MapId.SpainRails)
            expect(table.state.railroads.every((railroad) => railroad.track.length === 0)).toBe(
                true
            )
            const opener = table.active
            table.act(opener, { type: ActionType.PlaceBid, amount: 1 })
            while (table.state.machineState === MachineState.ShareBidding) {
                table.act(table.active, { type: ActionType.PassBid })
            }
            expect(table.state.machineState).toBe(MachineState.ChoosingStart)
            expect(table.active).toBe(opener)
            expect(() =>
                table.act(opener, {
                    type: ActionType.ChooseStart,
                    railroadId: RailroadId.Naranja,
                    spaceId: 'toledo'
                })
            ).toThrow()
            table.act(opener, {
                type: ActionType.ChooseStart,
                railroadId: RailroadId.Naranja,
                spaceId: 'madrid'
            })
            expect(table.hydrated.railroad(RailroadId.Naranja).track).toEqual(['madrid'])
            expect(table.hydrated.income(RailroadId.Naranja)).toBe(3)
            expect(table.state.shareAuction?.railroadId).toBe(RailroadId.Morado)
            expect(table.state.shareAuction?.bidding.auctioneerId).toBe(opener)
            expect(table.hydrated.startChoices()).not.toContain('madrid')
        })

        it('lets only the buyer place the start', () => {
            const table = new Table(4, 11, MapId.SpainRails)
            const opener = table.active
            table.act(opener, { type: ActionType.PlaceBid, amount: 1 })
            while (table.state.machineState === MachineState.ShareBidding) {
                table.act(table.active, { type: ActionType.PassBid })
            }
            const other = table.state.players.find((player) => player.playerId !== opener)
            expect(() =>
                table.act(other?.playerId ?? '', {
                    type: ActionType.ChooseStart,
                    railroadId: RailroadId.Naranja,
                    spaceId: 'madrid'
                })
            ).toThrow()
        })

        it('starts every railroad before the first turn order draw', () => {
            const table = new Table(3, 11, MapId.SpainRails)
            table.playInitialAuctions({}, { [RailroadId.Negro]: 'malaga' })
            expect(table.state.machineState).toBe(MachineState.DeterminingOrder)
            expect(table.state.railroads.map((railroad) => railroad.track.length)).toEqual(
                Array(8).fill(1)
            )
            expect(table.hydrated.railroad(RailroadId.Negro).track).toEqual(['malaga'])
        })
    })
})

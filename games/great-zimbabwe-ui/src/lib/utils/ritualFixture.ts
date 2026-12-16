import { Prng } from '@tabletop/common'
import {
    CraftsmanType,
    MachineState,
    RaisesLeftOpen,
    Resource,
    Ritual,
    technologyCardId
} from '@tabletop/great-zimbabwe'
import { Table } from '@tabletop/great-zimbabwe/testing'

// The start tile prints wood at 3,2 and clay at 2,3.
export function ritualFixture() {
    const table = new Table(2)
    table.playBotUntil(MachineState.ReligionAndCulture, new Prng({ seed: 3, invocations: 0 }))
    const me = table.active
    const other = table.state.players.map((player) => player.playerId).find((id) => id !== me)
    table.edit((state) => {
        state.tiles = [{ tileId: 'start', rotation: 0, column: 0, row: 0 }]
        state.monuments = [{ cell: '0,4', playerId: me, level: 1 }]
        state.craftsmen = [
            {
                id: 'potter:1',
                type: CraftsmanType.Potter,
                playerId: other ?? me,
                cell: '1,4',
                turned: false
            },
            {
                id: 'woodCarver:1',
                type: CraftsmanType.WoodCarver,
                playerId: me,
                cell: '3,3',
                turned: false
            }
        ]
        state.technologies = [
            {
                cardId: technologyCardId(CraftsmanType.Potter, 1),
                playerId: other ?? me,
                price: 3,
                cattle: 0
            },
            {
                cardId: technologyCardId(CraftsmanType.WoodCarver, 1),
                playerId: me,
                price: 1,
                cattle: 0
            }
        ]
        state.waterTiles = []
        state.resourceTiles = []
        state.specialists = []
        state.gods = []
        state.used = {}
        for (const player of state.players) player.cattle = 20
    })
    const state = table.hydrated
    const monument = state.monumentAt('0,4')
    if (!monument) throw new Error('The monument stands')
    const rite = new Ritual(state, me, monument)
    return { state, rite, offers: rite.offers() }
}

// The player's own potter sells for 1 and reaches the only clay, 2,3; the other player's wood
// carver sells for 3 and reaches the wood at 3,2 and a Shaman's wood at 4,3. The level 2
// monument needs both goods, so the level 1 monument's cheapest good leaves it nothing.
export function sharedClayFixture() {
    const table = new Table(2)
    table.playBotUntil(MachineState.ReligionAndCulture, new Prng({ seed: 3, invocations: 0 }))
    const me = table.active
    const other = table.state.players.map((player) => player.playerId).find((id) => id !== me)
    table.edit((state) => {
        state.tiles = [{ tileId: 'start', rotation: 0, column: 0, row: 0 }]
        state.monuments = [
            { cell: '0,4', playerId: me, level: 1 },
            { cell: '0,2', playerId: me, level: 2 }
        ]
        state.craftsmen = [
            {
                id: 'potter:1',
                type: CraftsmanType.Potter,
                playerId: me,
                cell: '1,4',
                turned: false
            },
            {
                id: 'woodCarver:1',
                type: CraftsmanType.WoodCarver,
                playerId: other ?? me,
                cell: '3,3',
                turned: false
            }
        ]
        state.technologies = [
            {
                cardId: technologyCardId(CraftsmanType.Potter, 1),
                playerId: me,
                price: 1,
                cattle: 0
            },
            {
                cardId: technologyCardId(CraftsmanType.WoodCarver, 1),
                playerId: other ?? me,
                price: 3,
                cattle: 0
            }
        ]
        state.waterTiles = []
        state.resourceTiles = [{ cell: '4,3', resource: Resource.Wood }]
        state.specialists = []
        state.gods = []
        state.used = {}
        for (const player of state.players) player.cattle = 20
    })
    const state = table.hydrated
    const monument = state.monumentAt('0,4')
    if (!monument) throw new Error('The monument stands')
    const rite = new Ritual(state, me, monument)
    return { rite, offers: rite.offers(), raises: new RaisesLeftOpen(state, me, rite, monument) }
}

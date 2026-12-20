import { Prng } from '@tabletop/common'
import { technologyCardId, type CraftsmanType, type Price } from '../components/craftsmen.js'
import { GOD_IDS } from '../components/gods.js'
import { MachineState } from '../definition/states.js'
import type { HydratedZimbabweGameState } from '../model/gameState.js'
import { Table } from './table.js'

// The starting tile beside tile 1, both as printed:
//   ..s..s ..~~..      wood at 3,2 7,1 and 10,4
//   ...... .w~~c.      clay at 2,3 and 10,1
//   s..w.. ......      water at 8,0 9,0 8,1 9,1
//   ..c..s ......
//   ...... ....w.
//   s..s.. ......
export function emptyMap(state: HydratedZimbabweGameState) {
    state.tiles = [
        { tileId: 'start', rotation: 0, column: 0, row: 0 },
        { tileId: 't1', rotation: 0, column: 1, row: 0 }
    ]
    state.monuments = []
    state.craftsmen = []
    state.waterTiles = []
    state.resourceTiles = []
    state.technologies = []
    state.specialists = []
    state.gods = []
    state.godsInPlay = [...GOD_IDS]
    state.ekwensuPlaque = undefined
    state.used = {}
    for (const player of state.players) player.cattle = 20
}

export function cultureTable(): { table: Table; me: string; other: string } {
    const table = new Table(2)
    table.playBotUntil(MachineState.ReligionAndCulture, new Prng({ seed: 3, invocations: 0 }))
    table.edit(emptyMap)
    const me = table.active
    const other = table.state.players.map((player) => player.playerId).find((id) => id !== me)
    return { table, me, other: other ?? me }
}

export function craftsman(
    type: CraftsmanType,
    playerId: string,
    cell: string,
    turned = false,
    copy = 1
) {
    return { id: `${type}:${copy}`, type, playerId, cell, turned }
}

export function technology(type: CraftsmanType, playerId: string, price: Price = 2) {
    return { cardId: technologyCardId(type, 1), playerId, price, cattle: 0 }
}

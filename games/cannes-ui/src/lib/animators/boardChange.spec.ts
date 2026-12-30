// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { ActionType } from '@tabletop/cannes'
import { Table } from '@tabletop/cannes/testing'
import { boardChange, rodKey, tileKey } from './boardChange.js'

describe('what changed on the board', () => {
    const table = new Table()
    const before = table.hydrated
    const player = table.actor
    const [tileId] = before.getPlayerState(player).hand ?? []
    const [hex] = before.town().openHexes()
    const [turns] = before.town().turnsAllowed(tileId, hex)
    table.act(ActionType.LayTile, { tileId, hex, turns })
    const laid = table.hydrated

    it('is the tile just laid', () => {
        expect(boardChange(before, laid).placed.map(({ key }) => key)).toEqual([tileKey(tileId)])
    })

    it('is the rod just placed, and nothing when it is taken back', () => {
        const [link] = laid.rodPlaces(player)
        table.act(ActionType.PlaceRod, { link })
        const placed = boardChange(laid, table.hydrated)
        expect(placed.placed.map(({ key }) => key)).toEqual([rodKey(player, link)])
        expect(placed.sailed).toBeUndefined()
        expect(boardChange(table.hydrated, laid).placed).toEqual([])
    })
})

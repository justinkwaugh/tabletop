import { describe, expect, it } from 'vitest'
import { CraftsmanType } from '../components/craftsmen.js'
import { GodId } from '../components/gods.js'
import { ActionType } from '../definition/actions.js'
import { craftsman, cultureTable, technology } from '../testing/positions.js'
import type { Table } from '../testing/table.js'
import type { HydratedZimbabweGameState } from './gameState.js'

const pottery = { craftsmanId: 'potter:1', resourceCell: '2,3' }

function withPotter(
    cell: string,
    change?: (state: HydratedZimbabweGameState, me: string, other: string) => void
) {
    const position = cultureTable()
    const { table, me, other } = position
    table.edit((state) => {
        state.monuments = [{ cell: '0,4', playerId: me, level: 1 }]
        state.craftsmen = [craftsman(CraftsmanType.Potter, other, cell)]
        state.technologies = [technology(CraftsmanType.Potter, other, 3)]
        change?.(state, me, other)
    })
    return position
}

function raise(table: Table, playerId: string, fromPlaque?: number): unknown {
    table.act(playerId, {
        type: ActionType.RaiseMonument,
        cell: '0,4',
        goods: [pottery],
        ...(fromPlaque ? { fromPlaque } : {})
    })
    return Reflect.get(Reflect.get(table.lastAction(), 'metadata') ?? {}, 'powers')
}

describe('the cards at work in a ritual', () => {
    it('are none when no god changes it', () => {
        const { table, me } = withPotter('1,4')
        expect(raise(table, me)).toEqual([])
    })

    it('name Anansi with what he saves, and not when the price is 1 already', () => {
        const { table, me } = withPotter('1,4', (state, player) => {
            state.gods = [{ id: GodId.Anansi, playerId: player, cattle: 0 }]
        })
        expect(raise(table, me)).toEqual([{ godId: GodId.Anansi, playerId: me, cattle: 2 }])

        const cheap = withPotter('1,4', (state, player) => {
            state.gods = [{ id: GodId.Anansi, playerId: player, cattle: 0 }]
            state.technologies[0].price = 1
        })
        expect(raise(cheap.table, cheap.me)).toEqual([])
    })

    it('name Eshu only when the goods come from beyond three steps', () => {
        const eshu = (state: HydratedZimbabweGameState, player: string) => {
            state.gods = [{ id: GodId.Eshu, playerId: player, cattle: 0 }]
        }
        const near = withPotter('1,4', eshu)
        expect(raise(near.table, near.me)).toEqual([])
        const far = withPotter('4,4', eshu)
        expect(raise(far.table, far.me)).toEqual([{ godId: GodId.Eshu, playerId: far.me }])
    })

    it('name Atete when a resource serves a second time', () => {
        const { table, me } = withPotter('1,4', (state, player) => {
            state.gods = [{ id: GodId.Atete, playerId: player, cattle: 0 }]
            state.used = { '2,3': 1 }
        })
        expect(raise(table, me)).toEqual([{ godId: GodId.Atete, playerId: me }])
    })

    it('name another player’s card with the cattle it takes or pays', () => {
        const ovia = withPotter('1,4', (state, player) => {
            state.gods = [{ id: GodId.Ovia, playerId: player, cattle: 0 }]
        })
        expect(raise(ovia.table, ovia.me)).toEqual([
            { godId: GodId.Ovia, playerId: ovia.me, cattle: 1 }
        ])
        const ekwensu = withPotter('1,4', (state, _player, other) => {
            state.gods = [{ id: GodId.Ekwensu, playerId: other, cattle: 0 }]
            state.ekwensuPlaque = 12
        })
        expect(raise(ekwensu.table, ekwensu.me, 3)).toEqual([
            { godId: GodId.Ekwensu, playerId: ekwensu.other, cattle: 3 }
        ])
    })
})

describe('the cards at work in building', () => {
    it('name Obatala for the second monument of a turn, not the first', () => {
        const { table, me } = cultureTable()
        table.edit((state) => {
            state.gods = [{ id: GodId.Obatala, playerId: me, cattle: 0 }]
        })
        const powers = () =>
            Reflect.get(Reflect.get(table.lastAction(), 'metadata') ?? {}, 'powers')
        table.act(me, { type: ActionType.BuildMonument, cell: '0,0' })
        expect(powers()).toEqual([])
        table.act(me, { type: ActionType.BuildMonument, cell: '5,5' })
        expect(powers()).toEqual([{ godId: GodId.Obatala, playerId: me }])
    })
})

import { describe, expect, it } from 'vitest'
import { ActionSource } from '@tabletop/common'
import { GodId } from '../components/gods.js'
import { SpecialistId } from '../components/specialists.js'
import { ActionType } from '../definition/actions.js'
import { monumentSites } from '../model/monuments.js'
import { cultureTable } from '../testing/positions.js'

describe('a turn of Religion and Culture with nothing left to do', () => {
    it('ends by itself once the card is taken and the monument built', () => {
        const { table, me, other } = cultureTable()
        const chosen = table.act(me, { type: ActionType.ChooseGod, godId: GodId.Anansi })
        expect(chosen.map((action) => action.type)).toEqual([ActionType.ChooseGod])
        expect(table.active).toBe(me)

        const [cell] = monumentSites(table.hydrated)
        const built = table.act(me, { type: ActionType.BuildMonument, cell })
        expect(built.map((action) => [action.type, action.source])).toEqual([
            [ActionType.BuildMonument, ActionSource.User],
            [ActionType.EndTurn, ActionSource.System]
        ])
        expect(built[1].playerId).toBe(me)
        expect(table.active).toBe(other)
    })

    it('is not kept open by a specialist that could only be paid for nothing', () => {
        const { table, me, other } = cultureTable()
        table.edit((state) => {
            state.specialists = [
                { id: SpecialistId.Builder, playerId: me, cattle: 0 },
                { id: SpecialistId.Nomads, playerId: me, cattle: 0 }
            ]
        })
        table.act(me, { type: ActionType.ChooseGod, godId: GodId.Anansi })
        const [cell] = monumentSites(table.hydrated)
        const built = table.act(me, { type: ActionType.BuildMonument, cell })
        expect(built.map((action) => action.type)).toEqual([
            ActionType.BuildMonument,
            ActionType.EndTurn
        ])
        expect(table.active).toBe(other)
    })

    it('stays open while a specialist held can still do something', () => {
        const { table, me } = cultureTable()
        table.edit((state) => {
            state.specialists = [{ id: SpecialistId.Herd, playerId: me, cattle: 0 }]
        })
        table.act(me, { type: ActionType.ChooseGod, godId: GodId.Anansi })
        const [cell] = monumentSites(table.hydrated)
        expect(table.act(me, { type: ActionType.BuildMonument, cell })).toHaveLength(1)
        expect(table.active).toBe(me)
    })

    it('stays open while a card may still be taken', () => {
        const { table, me } = cultureTable()
        const [cell] = monumentSites(table.hydrated)
        const built = table.act(me, { type: ActionType.BuildMonument, cell })
        expect(built).toHaveLength(1)
        expect(table.active).toBe(me)
        table.act(me, { type: ActionType.EndTurn })
        expect(table.active).not.toBe(me)
    })
})

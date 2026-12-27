import { describe, expect, it } from 'vitest'
import { BuildingType } from '../components/buildings.js'
import { Good } from '../components/goods.js'
import { Module } from '../components/modules.js'
import { TransporterKind as Kind } from '../components/transporters.js'
import { ActionType } from '../definition/actions.js'
import { Position, from } from '../testing/position.js'
import { Phase } from './phases.js'
import { openProduction } from './turn.js'

const config = { [Module.Management]: true }

// Ann stands first in the order, and ben has the manager.
function sharedPit() {
    const position = new Position({ rows: [[0, 'p p']], phase: Phase.Production, config }).drop(
        '0,0/0',
        { clay: 12 }
    )
    const buildingId = position.building(BuildingType.StoneFactory, '0,0/0', { batchesMade: 1 })
    position.transporter('ann', Kind.Donkey, '0,0/0')
    position.transporter('ben', Kind.Donkey, '0,0/0', { cargo: { manager: 1 } })
    const produce = () =>
        position.table.act('ann', {
            type: ActionType.Produce,
            buildingId,
            good: Good.Stone,
            times: 1,
            payment: [from('0,0/0', { clay: 1 })],
            to: '0,0/0'
        })
    const say = (type: ActionType) => position.table.act('ben', { type, tile: '0,0' })
    return { position, produce, say }
}

describe('a manager on a tile that players share', () => {
    it('is announced before anybody uses the factories there', () => {
        const { produce, say } = sharedPit()
        expect(() => produce()).toThrow('ahead of you')
        say(ActionType.UseManager)
        expect(() => produce()).not.toThrow()
    })

    it('can stay idle for the turn', () => {
        const { position, produce, say } = sharedPit()
        say(ActionType.LeaveManager)
        expect(position.state.managed).toEqual([])
        expect(() => produce()).not.toThrow()
        expect(() => say(ActionType.UseManager)).toThrow('does not work there')
    })

    it('has to be spoken for before its owner waits or ends the phase', () => {
        const { position } = sharedPit()
        const waits = () => position.table.act('ben', { type: ActionType.Wait })
        expect(waits).toThrow('your manager works there')
    })
})

describe('a new manager', () => {
    it('works from the next turn on, also where another player has an old one', () => {
        const position = new Position({ rows: [[0, 'p p']], phase: Phase.Production, config })
        const school = position.building(BuildingType.BusinessSchool, '0,0/0')
        const wagon = position.transporter('ann', Kind.Wagon, '0,0/0', { cargo: { gold: 3 } })
        position.transporter('ben', Kind.Donkey, '0,0/0', { cargo: { manager: 1 } })
        position.table.act('ben', { type: ActionType.LeaveManager, tile: '0,0' })
        position.table.act('ann', {
            type: ActionType.Produce,
            buildingId: school,
            good: Good.Manager,
            times: 1,
            payment: [from(wagon, { gold: 1 })],
            to: wagon
        })
        const use = () => position.table.act('ann', { type: ActionType.UseManager, tile: '0,0' })
        expect(use).toThrow('from the next turn')
        position.edit((state) => openProduction(state))
        expect(use).not.toThrow()
    })
})

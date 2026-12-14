import { describe, expect, it } from 'vitest'
import { CraftsmanType, tableOf } from '@tabletop/great-zimbabwe'
import { craftsmenInReach } from './monumentReach.js'
import { ritualFixture } from './ritualFixture.js'

describe('the craftsmen a monument on a square could use', () => {
    it('lists those in range with no hub, and leaves out one too far', () => {
        const { state } = ritualFixture()
        expect(craftsmenInReach(state, tableOf(state), '5,0')).toEqual([
            { craftsmanId: 'woodCarver:1', hubs: 0 }
        ])
        expect(craftsmenInReach(state, tableOf(state), '2,2')).toEqual([
            { craftsmanId: 'potter:1', hubs: 0 },
            { craftsmanId: 'woodCarver:1', hubs: 0 }
        ])
    })

    it('counts the hubs on the way to one out of range', () => {
        const { state } = ritualFixture()
        state.monuments.push({ cell: '3,1', playerId: state.monuments[0].playerId, level: 1 })
        expect(craftsmenInReach(state, tableOf(state), '5,0')).toEqual([
            { craftsmanId: 'potter:1', hubs: 1 },
            { craftsmanId: 'woodCarver:1', hubs: 0 }
        ])
    })

    it('leaves out a primary craftsman whose good a secondary now works on', () => {
        const { state } = ritualFixture()
        state.craftsmen.push({
            id: 'vesselMaker:1',
            type: CraftsmanType.VesselMaker,
            playerId: state.monuments[0].playerId,
            cell: '4,0',
            turned: false
        })
        expect(
            craftsmenInReach(state, tableOf(state), '2,2').map((reached) => reached.craftsmanId)
        ).toEqual(['woodCarver:1', 'vesselMaker:1'])
    })

    it('leaves out a secondary craftsman with no primary in its own reach', () => {
        const { state } = ritualFixture()
        state.craftsmen = state.craftsmen.filter(
            (craftsman) => craftsman.type !== CraftsmanType.Potter
        )
        state.craftsmen.push({
            id: 'vesselMaker:1',
            type: CraftsmanType.VesselMaker,
            playerId: state.monuments[0].playerId,
            cell: '4,0',
            turned: false
        })
        expect(
            craftsmenInReach(state, tableOf(state), '2,2').map((reached) => reached.craftsmanId)
        ).toEqual(['woodCarver:1'])
    })
})

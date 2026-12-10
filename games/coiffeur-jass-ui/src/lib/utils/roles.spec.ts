import { describe, expect, it } from 'vitest'
import { MachineState } from '@tabletop/coiffeur-jass'
import { roleOf } from './roles.js'

describe('player roles', () => {
    it('marks the declarer and the two defenders while the hand is played', () => {
        const table = { machineState: MachineState.Playing, declarerId: 'p1' }
        expect(['p0', 'p1', 'p2'].map((id) => roleOf(table, id))).toEqual([
            'Defender',
            'Declarer',
            'Defender'
        ])
    })

    it('marks nobody while the contract is chosen or once the game is over', () => {
        expect(roleOf({ machineState: MachineState.ChoosingContract }, 'p0')).toBeUndefined()
        expect(
            roleOf({ machineState: MachineState.EndOfGame, declarerId: 'p0' }, 'p0')
        ).toBeUndefined()
    })
})

import { Prng } from '@tabletop/common'
import { describe, expect, it } from 'vitest'
import { neighbours } from '../components/map.js'
import { NationId } from '../components/nations.js'
import { ActionType } from '../definition/actions.js'
import { MachineState } from '../definition/states.js'
import { pathBlock } from '../model/canals.js'
import { currentKingdomId, placementBlock } from '../model/development.js'
import { WaterworkKind } from '../components/eras.js'
import { NationStatus } from '../model/gameState.js'
import { Table } from '../testing/table.js'
import { BARAHSHUM_SEAT, calahSites } from './development.js'

function playUntil(table: Table, machineState: MachineState): Table {
    return table.playBotUntil(machineState, new Prng({ seed: 3, invocations: 0 }))
}

describe('Barahshum in settlement', () => {
    it('is dissolved without using up the turn (9.2, 4.6)', () => {
        const table = playUntil(new Table(3), MachineState.Settlement)
        const owner = table.active
        table.edit((state) => {
            const barahshum = state.nation(NationId.Barahshum)
            barahshum.status = NationStatus.Independent
            barahshum.ownerPlayerId = owner
            delete barahshum.ownerKingdomId
        })
        const hexId = neighbours(BARAHSHUM_SEAT).find(
            (id) =>
                pathBlock(table.hydrated, [BARAHSHUM_SEAT, id], { kind: 'barahshum' }) === undefined
        )
        if (!hexId) throw new Error('Barahshum has nowhere to dig')
        table.act(owner, { type: ActionType.DissolveBarahshum, hexId })

        expect(table.hydrated.nation(NationId.Barahshum).status).toBe(NationStatus.Dissolved)
        expect(table.state.settlement?.turn.acted).toBe(false)
        // The player may still pass, which a bought or sold turn could not.
        table.act(owner, { type: ActionType.PassSettlement })
        expect(table.active).not.toBe(owner)
    })
})

describe('Calah', () => {
    // A state turn in which the state owns Calah and could put its pump on another player's land.
    function askingForPermission() {
        const table = playUntil(new Table(3), MachineState.StateTurn)
        const monarch = table.active
        const kingdomId = currentKingdomId(table.hydrated)
        if (!kingdomId) throw new Error('No state is taking its turn')
        const landowner = table.state.players.find(
            (player) => player.playerId !== monarch
        )!.playerId
        table.edit((state) => {
            const calah = state.nation(NationId.Calah)
            calah.status = NationStatus.Assimilated
            calah.ownerKingdomId = kingdomId
            delete calah.ownerPlayerId
        })
        const hexId = calahSites().find((id) => {
            const probe = table.hydrated
            probe.land[id] = { playerId: landowner, flipped: false }
            return placementBlock(probe, kingdomId, WaterworkKind.Pump, id) === undefined
        })
        if (!hexId) throw new Error('Calah has no site for a pump')
        table.edit((state) => {
            state.land[hexId] = { playerId: landowner, flipped: false }
        })
        table.act(monarch, { type: ActionType.DissolveCalah, kind: WaterworkKind.Pump, hexId })
        expect(table.active).toBe(landowner)
        return { table, landowner, hexId }
    }

    it('stays the state’s when the landowner refuses the pump (9.3)', () => {
        const { table, landowner, hexId } = askingForPermission()
        table.act(landowner, { type: ActionType.AnswerRequest, accept: false })

        expect(table.hydrated.nation(NationId.Calah).status).toBe(NationStatus.Assimilated)
        expect(table.state.waterworks.some((waterwork) => waterwork.hexId === hexId)).toBe(false)
    })

    it('is dissolved once the landowner lets the pump be built', () => {
        const { table, landowner, hexId } = askingForPermission()
        table.act(landowner, { type: ActionType.AnswerRequest, accept: true })

        expect(table.hydrated.nation(NationId.Calah).status).toBe(NationStatus.Dissolved)
        expect(table.state.waterworks.some((waterwork) => waterwork.hexId === hexId)).toBe(true)
    })
})

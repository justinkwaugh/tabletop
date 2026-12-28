import { beforeEach, describe, expect, it } from 'vitest'
import { isGiveUpBoats } from '../actions/drought.js'
import { goodsOf } from '../components/goods.js'
import { TransporterKind as Kind } from '../components/transporters.js'
import { IRRIGATION_BRICK } from '../components/wonder.js'
import { ActionType } from '../definition/actions.js'
import { MachineState } from '../definition/states.js'
import { countsOf, type Counts } from '../testing/position.js'
import { Table } from '../testing/table.js'
import { addTransporter } from './fleet.js'
import type { HydratedRoadsAndBoatsGameState } from './gameState.js'
import { Phase } from './phases.js'
import { addStacks } from './stacks.js'
import type { Position } from './transporter.js'

const AT_SEA = '2,2/0'
const RIVER_MOUTH = '1,5/0'

describe('the boats on the Aral', () => {
    let table: Table

    beforeEach(() => {
        table = new Table(3, 11, { map: 'aral' })
        edit((state) => {
            state.machineState = MachineState.Working
            state.turn = 9
            state.transporters = []
            state.ground = {}
            for (const player of state.players) player.startTurn(Phase.Building)
            state.activePlayerIds = state.players.map(({ playerId }) => playerId)
            state.wonder = Array.from({ length: IRRIGATION_BRICK - 1 }, () => 'ann')
        })
    })

    function edit(change: (state: HydratedRoadsAndBoatsGameState) => void) {
        table.edit(change)
    }

    function transporter(playerId: string, kind: Kind, at: Position, cargo: Counts = {}): string {
        let id = ''
        edit((state) => {
            const made = addTransporter(state, playerId, kind, at)
            addStacks(made.cargo, goodsOf(cargo))
            id = made.id
        })
        return id
    }

    function dryUp() {
        while (table.state.machineState === MachineState.Working && table.state.turn === 9) {
            const { active } = table
            const { phase } = table.player(active)
            table.act(
                active,
                phase === Phase.Wonder
                    ? { type: ActionType.LetOrderStand }
                    : { type: ActionType.EndPhase, phase, skipWonder: true }
            )
        }
    }

    const giveUp = (playerId: string, ...transporterIds: string[]) =>
        table.act(playerId, { type: ActionType.GiveUpBoats, transporterIds })

    it('can be given up when the sea dries up, player by player', () => {
        const raft = transporter('ann', Kind.Raft, { place: AT_SEA }, { gold: 1 })
        const kept = transporter('ann', Kind.Raft, { place: AT_SEA })
        const steamer = transporter('cleo', Kind.Steamer, { place: AT_SEA })
        const afloat = transporter('ben', Kind.Raft, { place: RIVER_MOUTH })
        dryUp()
        expect(table.state.machineState).toBe(MachineState.GivingUpBoats)
        expect(table.state.activePlayerIds).toEqual(['ann'])
        expect(() => giveUp('ann', steamer)).toThrow('not out of the water')
        giveUp('ann', raft)
        expect(table.last(isGiveUpBoats).metadata).toEqual({
            boats: [{ kind: Kind.Raft, place: AT_SEA }]
        })
        expect(countsOf(table.hydrated.goodsAt(AT_SEA))).toEqual({ gold: 1 })
        expect(table.state.activePlayerIds).toEqual(['cleo'])
        giveUp('cleo')
        const { state } = table
        expect(state.stranded).toBeUndefined()
        expect(state.turn).toBe(10)
        expect(state.transporters.map(({ id }) => id)).toEqual([kept, steamer, afloat])
    })

    it('are out of the water at a dry coast too, and set down what they carry', () => {
        const [docked] = table.hydrated
            .land()
            .lanes('2,2')
            .filter(({ to }) => !table.hydrated.land().isSea(to.split('/')[0]))
        const dock = { place: docked.to, dock: (docked.side + 3) % 6 }
        const raft = transporter('ann', Kind.Raft, dock)
        const donkey = transporter('ann', Kind.Donkey, { place: docked.to })
        edit((state) => (state.transporter(donkey).aboard = raft))
        dryUp()
        giveUp('ann', raft)
        expect(table.hydrated.transporter(donkey)).toMatchObject({ place: docked.to })
        expect(table.hydrated.transporter(donkey).aboard).toBeUndefined()
    })

    it('are nobody’s business while the sea is there', () => {
        transporter('ann', Kind.Raft, { place: AT_SEA })
        edit((state) => state.wonder.pop())
        dryUp()
        expect(table.state.machineState).not.toBe(MachineState.GivingUpBoats)
    })
})

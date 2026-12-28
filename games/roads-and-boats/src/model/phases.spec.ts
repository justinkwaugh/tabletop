import { describe, expect, it } from 'vitest'
import { isSkipPhase } from '../actions/phases.js'
import { BuildingType } from '../components/buildings.js'
import { Good } from '../components/goods.js'
import { SUBJECTS } from '../components/research.js'
import { TransporterKind as Kind } from '../components/transporters.js'
import { ActionType } from '../definition/actions.js'
import { Position, from } from '../testing/position.js'
import { Phase } from './phases.js'

const FIELD = [[0, 'p m p p p p']] as const

function starting(rows: ConstructorParameters<typeof Position>[0]['rows'] = FIELD) {
    return new Position({ rows, phase: Phase.Building })
}

// Both seats end their building phase, which starts the next turn.
function phaseOf(position: Position, playerId: string): Phase {
    position.endBuilding()
    return position.state.getPlayerState(playerId).phase
}

describe('the production phase', () => {
    it('is kept for goods that somebody ahead could come for', () => {
        const position = starting()
        position.building(BuildingType.Mine, '1,0/0', { ore: { gold: 1, iron: 0 } })
        position.transporter('ann', Kind.Donkey, '0,0/0')
        const ben = position.transporter('ben', Kind.Donkey, '1,0/0')
        expect(phaseOf(position, 'ben')).toBe(Phase.Production)
        position.table.act('ben', {
            type: ActionType.MoveGoods,
            transporterId: ben,
            from: '1,0/0',
            to: ben,
            goods: from('', { gold: 1 }).goods
        })
        expect(position.cargo(ben)).toEqual({ gold: 1 })
    })

    it('is kept for geese and paper that would go into useless research', () => {
        const position = starting().drop('0,0/0', { goose: 2, paper: 1 })
        position.edit((state) => {
            state.getPlayerState('ann').research = [...SUBJECTS]
        })
        const donkey = position.transporter('ann', Kind.Donkey, '0,0/0')
        position.transporter('ben', Kind.Donkey, '5,0/0')
        expect(phaseOf(position, 'ann')).toBe(Phase.Production)
        position.table.act('ann', {
            type: ActionType.MoveGoods,
            transporterId: donkey,
            from: '0,0/0',
            to: donkey,
            goods: from('', { paper: 1 }).goods
        })
        expect(position.state.getPlayerState('ann').phase).toBe(Phase.Movement)
        expect(position.on('0,0/0')).toEqual({ goose: 2 })
    })

    it('is kept for a boat that a donkey can take on', () => {
        const position = starting([[0, 's p p p']])
        position.transporter('ann', Kind.Donkey, '1,0/0')
        position.transporter('ann', Kind.Raft, '1,0/0', { dock: 3 })
        position.transporter('ben', Kind.Donkey, '3,0/0')
        expect(phaseOf(position, 'ann')).toBe(Phase.Production)
        expect(position.state.getPlayerState('ben').phase).toBe(Phase.Movement)
    })

    it('is skipped, and says so, for a player with nothing to do in it', () => {
        const position = starting()
        position.transporter('ann', Kind.Donkey, '0,0/0')
        position.transporter('ben', Kind.Donkey, '5,0/0')
        expect(phaseOf(position, 'ann')).toBe(Phase.Movement)
        const skipped = position.table.last(isSkipPhase)
        expect(skipped).toMatchObject({ playerId: 'ben', phase: Phase.Production })
        expect(skipped.metadata).toEqual({ made: [], wasted: [] })
    })
})

describe('the building phase', () => {
    function moved(goods: Partial<Record<Good, number>>) {
        const position = new Position({ rows: FIELD }).drop('2,0/0', goods)
        position.transporter('ann', Kind.Donkey, '2,0/0')
        position.transporter('ben', Kind.Donkey, '5,0/0')
        position.table.act('ann', { type: ActionType.EndPhase, phase: Phase.Movement })
        return position.state.getPlayerState('ann').phase
    }

    it('is kept for goods that count at the end, and skipped with nothing to build', () => {
        expect(moved({ [Good.Gold]: 1 })).toBe(Phase.Building)
        expect(moved({ [Good.Stone]: 1 })).toBe(Phase.Building)
        expect(moved({ [Good.Clay]: 1 })).toBe(Phase.Wonder)
    })

    it('goes on after something was built, until its player ends it', () => {
        const position = starting([[0, 'w p']]).drop('0,0/0', { boards: 1 })
        position.transporter('ann', Kind.Donkey, '0,0/0')
        position.table.act('ann', {
            type: ActionType.Build,
            building: BuildingType.Woodcutter,
            place: '0,0/0',
            payment: [from('0,0/0', { boards: 1 })]
        })
        expect(position.state.getPlayerState('ann').phase).toBe(Phase.Building)
    })
})

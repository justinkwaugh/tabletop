import { describe, expect, it } from 'vitest'
import { Side, type ProjectedUnit } from '@tabletop/napoleons-triumph'
import { TestGame } from '@tabletop/napoleons-triumph/testing'
import { BattleRole } from './battleStage.js'
import { blockMarkOf, shownMovedInUnitStrip, type BlockMarkContext } from './blockMark.js'

const GROUP = 'corps'

function ownUnits(): { viewerId: string; fresh: ProjectedUnit; moved: ProjectedUnit } {
    const game = new TestGame()
    game.deployBoth()
    const viewerId = game.playerOf(Side.Allied)
    const [fresh, second] = game.hydrated.corpsUnits('langeron')
    return { viewerId, fresh, moved: { ...second, movesThisTurn: 1 } }
}

function commanding(
    viewerId: string | undefined,
    changes: Partial<BlockMarkContext> = {}
): BlockMarkContext {
    return {
        viewerId,
        viewingHistory: false,
        settling: false,
        fighting: false,
        pickableIds: [],
        roles: {},
        pickedUnitIds: [],
        riderIds: [],
        stepsLost: {},
        ...changes
    }
}

describe('the moved mark of a block', () => {
    it('is on the units that have moved this turn, for both players', () => {
        const { viewerId, fresh, moved } = ownUnits()
        for (const viewer of [viewerId, 'the other player', undefined]) {
            expect(blockMarkOf(moved, GROUP, commanding(viewer)).moved).toBe(true)
            expect(blockMarkOf(fresh, GROUP, commanding(viewer)).moved).toBe(false)
        }
    })

    it('is not shown in History View', () => {
        const { viewerId, moved } = ownUnits()
        expect(
            blockMarkOf(moved, GROUP, commanding(viewerId, { viewingHistory: true })).moved
        ).toBe(false)
    })

    it('stays through an attack, giving way to the letter of the unit’s part in it', () => {
        const { viewerId, moved } = ownUnits()
        expect(blockMarkOf(moved, GROUP, commanding(viewerId, { fighting: true })).moved).toBe(true)
        const leading = commanding(viewerId, {
            fighting: true,
            roles: { [moved.id]: BattleRole.Leads }
        })
        expect(blockMarkOf(moved, GROUP, leading).moved).toBe(false)
    })

    it('stays on cavalry that is riding on', () => {
        const { viewerId, moved } = ownUnits()
        const riding = commanding(viewerId, {
            riderIds: [moved.id],
            selectedGroupKey: GROUP,
            pickedUnitIds: [moved.id]
        })
        expect(blockMarkOf(moved, GROUP, riding).moved).toBe(true)
    })
})

describe('the mark of a unit named in a defence earlier this turn', () => {
    const APPROACH = 100

    function defender(changes: Partial<ProjectedUnit> = {}): ProjectedUnit {
        return { ...ownUnits().fresh, defendedApproach: APPROACH, ...changes }
    }

    it('is the defender’s letter, for its owner and for the other player alike', () => {
        const unit = defender()
        for (const viewerId of [unit.playerId, 'the other player']) {
            expect(blockMarkOf(unit, GROUP, commanding(viewerId)).roleMark).toEqual({ letter: 'D' })
        }
        expect(blockMarkOf(ownUnits().fresh, GROUP, commanding('anyone')).roleMark).toBeUndefined()
    })

    it('stays through a later attack the unit has no part in, on a block dimmed like the rest', () => {
        const mark = blockMarkOf(defender(), GROUP, commanding('anyone', { fighting: true }))
        expect(mark.roleMark).toEqual({ letter: 'D' })
        expect(mark.role).toBeUndefined()
        expect(mark.dimmed).toBe(true)
    })

    it('gives way to the unit’s part in the attack now on, and is left off a unit that can be picked', () => {
        const unit = defender()
        const leading = commanding('anyone', {
            fighting: true,
            roles: { [unit.id]: BattleRole.Leads }
        })
        expect(blockMarkOf(unit, GROUP, leading).roleMark).toEqual({ letter: 'L' })
        const naming = commanding(unit.playerId, { fighting: true, pickableIds: [unit.id] })
        expect(blockMarkOf(unit, GROUP, naming).roleMark).toBeUndefined()
    })

    it('takes the place of the moved dot, which stands at the same end of the block', () => {
        const unit = defender({ movesThisTurn: 1 })
        const mark = blockMarkOf(unit, GROUP, commanding(unit.playerId))
        expect(mark.roleMark).toEqual({ letter: 'D' })
        expect(mark.moved).toBe(false)
    })
})

describe('a moved unit in the unit strip', () => {
    it('is set aside as moved, unless it is cavalry that may still ride on', () => {
        const { viewerId, fresh, moved } = ownUnits()
        expect(shownMovedInUnitStrip(moved, commanding(viewerId))).toBe(true)
        expect(shownMovedInUnitStrip(fresh, commanding(viewerId))).toBe(false)
        expect(shownMovedInUnitStrip(moved, commanding('the other player'))).toBe(false)
        expect(shownMovedInUnitStrip(moved, commanding(viewerId, { riderIds: [moved.id] }))).toBe(
            false
        )
        expect(shownMovedInUnitStrip(moved, commanding(viewerId, { riderIds: ['another'] }))).toBe(
            true
        )
    })
})

describe('dimming a block', () => {
    it('sets aside the units of the picked-up group that are left out of the command', () => {
        const { viewerId, fresh, moved } = ownUnits()
        const picked = commanding(viewerId, {
            selectedGroupKey: GROUP,
            pickedUnitIds: [fresh.id]
        })
        expect(blockMarkOf(fresh, GROUP, picked).dimmed).toBe(false)
        expect(blockMarkOf(moved, GROUP, picked).dimmed).toBe(true)
        expect(blockMarkOf(moved, 'another group', picked).dimmed).toBe(false)
    })

    it('sets aside every piece with no part in an attack that cannot be picked for it', () => {
        const { viewerId, fresh, moved } = ownUnits()
        const fighting = commanding(viewerId, {
            fighting: true,
            pickableIds: [fresh.id],
            roles: { [moved.id]: BattleRole.Defends }
        })
        const bystander = { ...fresh, id: 'bystander' }
        expect(blockMarkOf(fresh, GROUP, fighting).dimmed).toBe(false)
        expect(blockMarkOf(moved, GROUP, fighting).dimmed).toBe(false)
        expect(blockMarkOf(bystander, GROUP, fighting).dimmed).toBe(true)
    })
})

describe('picking and naming a block', () => {
    it('offers the units the step allows, but not while the table is settling', () => {
        const { viewerId, fresh, moved } = ownUnits()
        const step = commanding(viewerId, { fighting: true, pickableIds: [fresh.id] })
        expect(blockMarkOf(fresh, GROUP, step).pickable).toBe(true)
        expect(blockMarkOf(moved, GROUP, step).pickable).toBe(false)
        expect(blockMarkOf(fresh, GROUP, { ...step, settling: true }).pickable).toBe(false)
    })

    it('carries the role of the unit and the mark that role is drawn with', () => {
        const { viewerId, fresh, moved } = ownUnits()
        const named = commanding(viewerId, {
            fighting: true,
            roles: { [fresh.id]: BattleRole.Leads, [moved.id]: BattleRole.PassedBy }
        })
        expect(blockMarkOf(fresh, GROUP, named)).toMatchObject({
            role: BattleRole.Leads,
            roleMark: { letter: 'L' }
        })
        expect(blockMarkOf(moved, GROUP, named)).toMatchObject({
            role: BattleRole.PassedBy,
            roleMark: undefined
        })
    })
})

describe('the loss mark of a block', () => {
    it('shows the steps the attack that has just ended cost the unit, over its defence letter and moved dot', () => {
        const { viewerId, moved } = ownUnits()
        const unit = { ...moved, defendedApproach: 100 }
        const mark = blockMarkOf(unit, GROUP, commanding(viewerId, { stepsLost: { [unit.id]: 2 } }))
        expect(mark.roleMark).toEqual({ letter: '−2', heavy: true })
        expect(mark.moved).toBe(false)
    })

    it('gives way to the letter of the unit’s part in an attack being fought', () => {
        const { viewerId, moved } = ownUnits()
        const context = commanding(viewerId, {
            fighting: true,
            roles: { [moved.id]: BattleRole.Leads },
            stepsLost: { [moved.id]: 1 }
        })
        expect(blockMarkOf(moved, GROUP, context).roleMark).toEqual({ letter: 'L' })
    })
})

import { describe, expect, it } from 'vitest'
import { ActionType, CommandKind, Side } from '@tabletop/napoleons-triumph'
import {
    TestGame,
    arrangeBattlefield,
    cavalry,
    frenchTurn,
    RIDDEN_IN,
    infantry,
    reinforcementCavalryRiddenIn,
    type PiecePlacement,
    defendWith,
    waitOffMap
} from '@tabletop/napoleons-triumph/testing'
import {
    StageKind,
    chooseFeint,
    emptyBattleSelections,
    nameAttackers,
    setAttackCommand,
    setAttackRide,
    type BattleSelections
} from './battleSelection.js'
import { battleStageOf } from './battleStage.js'
import { RideChoice } from './moveCommands.js'
import { TargetKind, moveTargets, threatsOn } from './targets.js'

const NEAR = 53
const TAKEN = 63
const BEYOND = 64

const rider = { kind: CommandKind.Unit, unitIds: ['F-cav'] }
const ridingOn = { ...rider, continues: true as const }

function screened(attacker: PiecePlacement, beyond: PiecePlacement[] = []): TestGame {
    const game = new TestGame()
    game.deployBoth()
    game.act(ActionType.EndTurn, game.playerOf(Side.Allied))
    arrangeBattlefield(game, [
        attacker,
        { id: 'A-screen', side: Side.Allied, face: cavalry(1), locale: TAKEN },
        ...beyond
    ])
    game.act(ActionType.ThreatenAttack, game.playerOf(Side.French), {
        approach: game.hydrated.map.approachBetween(NEAR, TAKEN).id,
        plan: { kind: CommandKind.Unit, unitIds: [attacker.id] }
    })
    game.act(ActionType.Retreat, game.playerOf(Side.Allied), {
        losses: {},
        destinations: { 'A-screen': 72 },
        kept: {}
    })
    return game
}

const horse: PiecePlacement = { id: 'F-cav', side: Side.French, face: cavalry(2), locale: NEAR }

function stageOf(game: TestGame, selections: BattleSelections = emptyBattleSelections()) {
    const state = game.hydrated
    const attack = state.attack
    if (!attack) {
        throw new Error('Expected an attack in progress')
    }
    return battleStageOf(state, attack, selections)
}

describe('following up a retreat with cavalry', () => {
    it('offers the move in both ways: plainly, or by road so that the cavalry may ride on', () => {
        const stage = stageOf(screened(horse))
        expect(stage).toMatchObject({
            kind: StageKind.Occupation,
            orders: [rider],
            roadOrders: [{ ...rider, road: [] }],
            mayMoveIn: true,
            gunsMayStay: false
        })
    })

    it('offers no road move to infantry', () => {
        const foot: PiecePlacement = {
            id: 'F-inf',
            side: Side.French,
            face: infantry(2),
            locale: NEAR
        }
        const stage = stageOf(screened(foot))
        expect(stage).toMatchObject({ kind: StageKind.Occupation, mayMoveIn: true })
        expect(stage).not.toHaveProperty('roadOrders', expect.anything())
    })
})

describe('riding in by road after a retreat, under the command chosen', () => {
    const trooper = (id: string): PiecePlacement => ({
        id,
        side: Side.French,
        face: cavalry(2),
        locale: NEAR,
        commanderId: 'murat'
    })

    function detachedAfterRetreat(): TestGame {
        const game = new TestGame()
        game.deployBoth()
        game.act(ActionType.EndTurn, game.playerOf(Side.Allied))
        arrangeBattlefield(game, [
            trooper('F-c1'),
            trooper('F-c2'),
            { id: 'A-screen', side: Side.Allied, face: cavalry(1), locale: TAKEN }
        ])
        game.act(ActionType.ThreatenAttack, game.playerOf(Side.French), {
            approach: game.hydrated.map.approachBetween(NEAR, TAKEN).id,
            plan: { kind: CommandKind.Detach, commanderId: 'murat', unitIds: ['F-c1'] }
        })
        game.act(ActionType.Retreat, game.playerOf(Side.Allied), {
            losses: {},
            destinations: { 'A-screen': 72 },
            kept: {}
        })
        return game
    }

    it('offers no ride under a Detach Move, which cannot go by road, but names the commands that can', () => {
        const stage = stageOf(detachedAfterRetreat())
        expect(stage).toMatchObject({
            kind: StageKind.Occupation,
            attackers: ['F-c1'],
            command: CommandKind.Detach,
            mayMoveIn: true,
            roadCommands: [CommandKind.Unit, CommandKind.Corps]
        })
        expect(stage).not.toHaveProperty('roadOrders', expect.anything())
    })

    it('rides in by the command chosen, never another', () => {
        const game = detachedAfterRetreat()
        const corps = {
            ...emptyBattleSelections(),
            attackers: setAttackCommand(emptyBattleSelections().attackers, CommandKind.Corps)
        }
        expect(stageOf(game, corps)).toHaveProperty('roadOrders', [
            { kind: CommandKind.Corps, commanderId: 'murat', unitIds: ['F-c1'], road: [] }
        ])
    })
})

describe('following up a retreat with a reinforcement that came on by another road', () => {
    const CORPS = { kind: CommandKind.Corps, commanderId: 'bernadotte', unitIds: ['F-1'] }
    const COMES_ON_AT = 140
    const RETREATED_FROM = 131

    function followingUp(entryId: string, face = cavalry(2)): TestGame {
        const game = frenchTurn([
            { id: 'A-screen', side: Side.Allied, face: cavalry(1), locale: RETREATED_FROM }
        ])
        waitOffMap(game, CORPS.commanderId, [{ id: 'F-1', face }])
        const french = game.playerOf(Side.French)
        game.act(ActionType.Move, french, {
            order: { ...CORPS, entryId, road: [COMES_ON_AT] },
            to: { locale: COMES_ON_AT }
        })
        game.act(ActionType.ThreatenAttack, french, {
            approach: game.hydrated.map.approachBetween(COMES_ON_AT, RETREATED_FROM).id,
            plan: CORPS
        })
        game.act(ActionType.Retreat, game.playerOf(Side.Allied), {
            losses: {},
            destinations: { 'A-screen': 117 },
            kept: {}
        })
        return game
    }

    it('says which road the cavalry came by when that road does not join the one it would ride in by', () => {
        expect(stageOf(followingUp('F11'))).toMatchObject({
            roadCommands: [],
            otherRoad: { cameBy: [147], neededLocale: RETREATED_FROM }
        })
    })

    it('says nothing when the cavalry can ride in', () => {
        const stage = stageOf(followingUp('F10'))
        expect(stage).toHaveProperty('roadOrders', [{ ...CORPS, road: [] }])
        expect(stage).toHaveProperty('otherRoad', undefined)
    })

    it('says nothing to infantry, which could ride in by no road', () => {
        expect(stageOf(followingUp('F11', infantry(2)))).toHaveProperty('otherRoad', undefined)
    })
})

describe('the command a road attack is made by', () => {
    const WEST = 52
    const rider = (id: string) => ({
        id,
        side: Side.French,
        face: cavalry(2),
        locale: WEST,
        commanderId: 'murat'
    })

    const line: PiecePlacement = {
        id: 'A-line',
        side: Side.Allied,
        face: infantry(2),
        locale: TAKEN,
        commanderId: 'bagration'
    }

    function feinting(
        plan: { kind: CommandKind; unitIds: string[] },
        defenders: PiecePlacement[] = [line]
    ) {
        const game = new TestGame()
        game.deployBoth()
        game.act(ActionType.EndTurn, game.playerOf(Side.Allied))
        arrangeBattlefield(game, [rider('F-c1'), rider('F-c2'), ...defenders])
        game.act(ActionType.ThreatenAttack, game.playerOf(Side.French), {
            approach: game.hydrated.map.approachBetween(NEAR, TAKEN).id,
            plan
        })
        defendWith(game, game.playerOf(Side.Allied), ['A-line'])
        return stageOf(game)
    }

    it('is a Unit Move for one unit of a corps, with the Corps Move there to choose', () => {
        const stage = feinting({ kind: CommandKind.Unit, unitIds: ['F-c1'] })
        expect(stage).toMatchObject({
            kind: StageKind.Feint,
            attackers: ['F-c1'],
            commandOptions: [CommandKind.Unit, CommandKind.Corps],
            command: CommandKind.Unit
        })
        expect(stage).toHaveProperty('orders', [
            { kind: CommandKind.Unit, unitIds: ['F-c1'], road: [NEAR] }
        ])
    })

    it('is the Corps Move, taking the commander along, when that is the command chosen', () => {
        const stage = feinting({ kind: CommandKind.Corps, unitIds: ['F-c1'] })
        expect(stage).toMatchObject({ command: CommandKind.Corps })
        expect(stage).toHaveProperty('orders', [
            { kind: CommandKind.Corps, commanderId: 'murat', unitIds: ['F-c1'], road: [NEAR] }
        ])
    })

    it('names where the whole corps would halt, beside an enemy corps of two or more', () => {
        const plan = { kind: CommandKind.Corps, unitIds: ['F-c1', 'F-c2'] }
        const stage = feinting(plan, [line, { ...line, id: 'A-line-2' }])
        expect(stage).toMatchObject({
            kind: StageKind.Feint,
            attackers: ['F-c1', 'F-c2'],
            commandOptions: [],
            roadHalt: { locale: NEAR, enemyCommanderId: 'bagration' }
        })
    })

    it('names no halt beside an enemy corps of one unit, which does not stop the corps', () => {
        const plan = { kind: CommandKind.Corps, unitIds: ['F-c1', 'F-c2'] }
        const stage = feinting(plan)
        expect(stage).toMatchObject({ commandOptions: [CommandKind.Corps] })
        expect(stage).toHaveProperty('roadHalt', undefined)
    })

    it('is a feint, so cavalry that can only ride up is not offered once the attack is pressed', () => {
        const game = new TestGame()
        game.deployBoth()
        game.act(ActionType.EndTurn, game.playerOf(Side.Allied))
        arrangeBattlefield(game, [
            rider('F-c1'),
            { id: 'F-foot', side: Side.French, face: infantry(2), locale: NEAR },
            line
        ])
        game.act(ActionType.ThreatenAttack, game.playerOf(Side.French), {
            approach: game.hydrated.map.approachBetween(NEAR, TAKEN).id
        })
        defendWith(game, game.playerOf(Side.Allied), ['A-line'])
        const feint = {
            ...emptyBattleSelections(),
            attackers: chooseFeint(emptyBattleSelections().attackers)
        }
        expect(stageOf(game, feint)).toMatchObject({
            kind: StageKind.Feint,
            pickableIds: ['F-foot', 'F-c1'],
            groups: [{ label: 'In reserve' }, { label: 'Cavalry that can ride up by road' }]
        })

        game.act(ActionType.PressAttack, game.playerOf(Side.French))
        game.act(ActionType.LeadDefense, game.playerOf(Side.Allied), { leaderIds: ['A-line'] })
        const stage = stageOf(game)
        expect(stage).toMatchObject({ kind: StageKind.Declaration, pickableIds: ['F-foot'] })
        expect(stage).toHaveProperty('groups', [
            expect.objectContaining({
                label: 'In reserve',
                units: [expect.objectContaining({ id: 'F-foot' })]
            })
        ])
    })
})

describe('cavalry riding on', () => {
    function ridden(beyond: PiecePlacement[] = []): TestGame {
        const game = screened(horse, beyond)
        game.act(ActionType.Occupy, game.playerOf(Side.French), {
            orders: [{ ...rider, road: [] }]
        })
        return game
    }

    it('is offered only places along its road', () => {
        const game = ridden()
        const targets = moveTargets(game.hydrated, game.playerOf(Side.French), ridingOn)
        const reserves = targets.filter((target) => target.kind === TargetKind.Reserve)
        expect(reserves.map((target) => target.position.locale)).toContain(BEYOND)
        expect(reserves.every((target) => target.ways !== undefined)).toBe(true)
        expect(
            targets.some(
                (target) => target.kind === TargetKind.Approach && target.position.locale === TAKEN
            )
        ).toBe(true)
    })

    it('may threaten the next locale on its road, aimed at from that locale, and carries out the threat at no command', () => {
        const game = ridden([
            { id: 'A-line', side: Side.Allied, face: infantry(2), locale: BEYOND }
        ])
        const french = game.playerOf(Side.French)
        const facing = game.hydrated.map.approachBetween(TAKEN, BEYOND).id
        expect(
            moveTargets(game.hydrated, french, ridingOn).some(
                (target) => target.kind === TargetKind.Attack
            )
        ).toBe(false)
        expect(threatsOn(game.hydrated, french, BEYOND).map((target) => target.position)).toEqual(
            expect.arrayContaining([{ locale: TAKEN, approach: facing }])
        )
        game.act(ActionType.ThreatenAttack, french, { approach: facing })
        defendWith(game, game.playerOf(Side.Allied), ['A-line'])
        const named = {
            ...emptyBattleSelections(),
            attackers: nameAttackers(emptyBattleSelections().attackers, ['F-cav'])
        }
        expect(stageOf(game, named)).toMatchObject({
            kind: StageKind.Feint,
            attackers: ['F-cav'],
            orders: [{ ...ridingOn, road: [] }],
            canPress: false,
            feinting: true
        })
    })
})

describe('cavalry reinforcements riding on in their turn of entry', () => {
    const { taken: RIDDEN_INTO, held: HELD, corps } = RIDDEN_IN
    const ride = { ...corps, road: [], continues: true as const }
    const ridden = reinforcementCavalryRiddenIn

    function threatening(plan: { continues?: true }): TestGame {
        const game = ridden()
        game.act(ActionType.ThreatenAttack, game.playerOf(Side.French), {
            approach: game.hydrated.map.approachBetween(RIDDEN_INTO, HELD).id,
            plan: { kind: CommandKind.Corps, unitIds: ['F-off'], ...plan }
        })
        return game
    }

    function standing(plan: { continues?: true }): TestGame {
        const game = threatening(plan)
        defendWith(game, game.playerOf(Side.Allied), ['A-line'])
        return game
    }

    function givingWay(plan: { continues?: true }): TestGame {
        const game = threatening(plan)
        game.act(ActionType.Retreat, game.playerOf(Side.Allied), {
            losses: { 'A-line': 1 },
            destinations: { 'A-line': 53 },
            kept: {}
        })
        return game
    }

    it('may go by road again under a new command, with a fresh allowance of road', () => {
        const game = ridden()
        const french = game.playerOf(Side.French)
        const riding = moveTargets(game.hydrated, french, { ...corps, continues: true })
        const anew = moveTargets(game.hydrated, french, corps)
        const reached = (targets: typeof anew) =>
            targets
                .filter((target) => target.kind === TargetKind.Reserve)
                .map((target) => target.position.locale)
        expect(reached(anew).length).toBeGreaterThan(reached(riding).length)
    })

    it('follows up a retreat riding on unless a new command was meant, and may be switched', () => {
        const ridingOn = stageOf(givingWay({ continues: true }))
        expect(ridingOn).toMatchObject({
            kind: StageKind.Occupation,
            attackers: ['F-off'],
            ride: RideChoice.RidingOn,
            orders: [ride],
            byRoad: true
        })
        expect(ridingOn).toHaveProperty('groups', [
            expect.objectContaining({ label: 'Riding on by road' })
        ])

        const game = givingWay({})
        expect(stageOf(game)).toMatchObject({
            ride: RideChoice.NewCommand,
            orders: [corps],
            roadOrders: [{ ...corps, road: [] }],
            mayMoveIn: true,
            byRoad: false
        })
        const switched = {
            ...emptyBattleSelections(),
            attackers: setAttackRide(emptyBattleSelections().attackers, RideChoice.RidingOn)
        }
        expect(stageOf(game, switched)).toMatchObject({ ride: RideChoice.RidingOn, orders: [ride] })
    })

    it('feints either way when the defence stands', () => {
        expect(stageOf(standing({ continues: true }))).toMatchObject({
            kind: StageKind.Feint,
            canPress: true,
            ride: RideChoice.RidingOn,
            orders: [ride]
        })
        expect(stageOf(standing({}))).toMatchObject({
            ride: RideChoice.NewCommand,
            orders: [corps]
        })
    })

    it('presses an attack only by a new command, whatever it meant when it threatened', () => {
        const game = standing({ continues: true })
        game.act(ActionType.PressAttack, game.playerOf(Side.French))
        game.act(ActionType.LeadDefense, game.playerOf(Side.Allied), { leaderIds: [] })
        const stage = stageOf(game)
        expect(stage).toMatchObject({
            kind: StageKind.Declaration,
            attackers: ['F-off'],
            orders: [corps],
            commandOptions: [CommandKind.Corps]
        })
        expect(stage).not.toHaveProperty('ride', expect.anything())
        expect(stage).not.toHaveProperty('problem', expect.anything())
        expect(stage).toHaveProperty('groups', [expect.objectContaining({ label: 'In reserve' })])
    })
})

describe('cavalry riding on that is no reinforcement', () => {
    it('has no new command to take, in an attack or out of it', () => {
        const game = screened(horse, [
            { id: 'A-line', side: Side.Allied, face: infantry(2), locale: BEYOND }
        ])
        const french = game.playerOf(Side.French)
        game.act(ActionType.Occupy, french, { orders: [{ ...rider, road: [] }] })
        expect(moveTargets(game.hydrated, french, rider)).toEqual([])
        game.act(ActionType.ThreatenAttack, french, {
            approach: game.hydrated.map.approachBetween(TAKEN, BEYOND).id,
            plan: rider
        })
        game.act(ActionType.Retreat, game.playerOf(Side.Allied), {
            losses: { 'A-line': 2 },
            destinations: {},
            kept: {}
        })
        const stage = stageOf(game)
        expect(stage).toMatchObject({ kind: StageKind.Occupation, orders: [ridingOn] })
        expect(stage).not.toHaveProperty('ride', expect.anything())
    })
})

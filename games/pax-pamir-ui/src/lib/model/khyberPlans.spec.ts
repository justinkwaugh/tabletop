import { describe, expect, it } from 'vitest'
import {
    Capability,
    Empire,
    Headline,
    KHYBER_KNIVES,
    KhyberKnives,
    PieceKind,
    Region,
    SpyPost,
    TargetKind,
    TaskKind
} from '@tabletop/pax-pamir'
import { lay, openTable, spy } from '@tabletop/pax-pamir/testing'
import { campaignPlan, campaignState } from './plans.js'
import { overheadPlan, powerPlan, terrorState, withdrawPlan } from './khyberPlans.js'
import { PressKind, type Press } from './selection.js'

const { British, Russian } = Empire

function expansion(
    change: (
        state: Parameters<Parameters<ReturnType<typeof openTable>['edit']>[0]>[0],
        me: string,
        rival: string
    ) => void
) {
    const table = openTable([British, Russian], {
        config: { [KHYBER_KNIVES]: KhyberKnives.Full },
        market: [
            [16, 22, 23, 26, 27, 28],
            [2, 4, 5, 11, 13, 14]
        ]
    })
    const [me = '', rival = ''] = table.state.turnManager.turnOrder
    table.edit((state) => change(state, me, rival))
    return { state: table.hydrated, me, rival }
}

describe('Terror Tactics', () => {
    it('takes the only spy home, and counts each rupee off as it is pressed', () => {
        const { state, me, rival } = expansion((state, me, rival) => {
            lay(state, rival, 25)
            spy(state, me, 25)
            state.getPlayerState(rival).rupees = 3
        })
        const press: Press = { kind: PressKind.Rupee, source: { playerId: rival } }
        const plan = (...presses: Press[]) =>
            powerPlan(state, me, { capability: Capability.TerrorTactics }, presses).terror
        expect(plan()?.spy).toEqual({ cardId: 25, post: SpyPost.Card })
        expect(plan()?.taking.left).toBe(2)
        const terror = plan(press)
        if (!terror) throw new Error('No plan')
        expect(terror.taking.left).toBe(1)
        const after = terrorState(state, me, terror)
        expect(after.getPlayerState(rival).rupees).toBe(2)
        expect(after.tableauCard(25).spies).toEqual([])
        expect(state.getPlayerState(rival).rupees).toBe(3)
    })
})

describe('the other capabilities in hand', () => {
    it('offers Conscription only the regions with a tribe', () => {
        const { state, me } = expansion((state, me) => state.addTribes(Region.Herat, me, 1))
        expect(powerPlan(state, me, { capability: Capability.Conscription }, []).regions).toEqual([
            Region.Herat
        ])
    })

    it('offers the Dungeon the spies of others, each kind once', () => {
        const { state, me, rival } = expansion((state, me, rival) => {
            lay(state, me, 25)
            spy(state, rival, 25)
            spy(state, rival, 25)
            spy(state, me, 25)
        })
        const { prey, cardIds } = powerPlan(state, me, { capability: Capability.Dungeon }, [])
        expect(cardIds).toEqual([25])
        expect(prey).toEqual([
            { spy: { cardId: 25, playerId: rival, post: SpyPost.Card }, count: 2 }
        ])
    })
})

describe('units a Headline removes', () => {
    it('leave the map as they are chosen, and no more than are asked for', () => {
        const { state, me } = expansion((state) => state.addArmies(Region.Punjab, British, 3))
        const unit = { kind: PieceKind.Army, region: Region.Punjab, empire: British } as const
        const press: Press = { kind: PressKind.Withdraw, unit }
        const task = {
            kind: TaskKind.Withdraw,
            playerId: me,
            cardId: Headline.SplendidIsolation,
            count: 2,
            empire: British
        } as const
        const one = withdrawPlan(state, task, [press])
        expect(one.left).toBe(1)
        expect(one.standing).toEqual([{ unit, count: 2 }])
        expect(one.state.armies(Region.Punjab, British)).toBe(2)
        expect(withdrawPlan(state, task, [press, press]).standing).toEqual([])
    })
})

describe('Increasing Overhead', () => {
    it('keeps every capability that can be paid for, or those pressed', () => {
        const held = [Capability.Harem, Capability.Jihad]
        const plan = (rupees: number, ...presses: Press[]) => {
            const { state, me } = expansion((state, me) => {
                const player = state.getPlayerState(me)
                player.capabilities = held.map((cardId) => ({ cardId, awake: false }))
                player.rupees = rupees
            })
            return overheadPlan(state, me, presses)
        }
        expect(plan(3).kept).toEqual(held)
        expect(plan(1)).toMatchObject({ count: 1, kept: [] })
        const keep: Press = { kind: PressKind.Keep, capability: Capability.Jihad }
        expect(plan(1, keep).kept).toEqual([Capability.Jihad])
        expect(plan(1, keep, keep).kept).toEqual([])
    })
})

describe('what a campaign costs its attackers', () => {
    const strike: Press = { kind: PressKind.Strike, target: { kind: TargetKind.Army } }

    it('leaves the player with Jihad to say how many tribes fall', () => {
        const { state, me } = expansion((state, me) => {
            lay(state, me, 24)
            state.getPlayerState(me).capabilities = [{ cardId: Capability.Jihad, awake: true }]
            state.addArmies(Region.Kabul, British, 1)
            state.addTribes(Region.Kabul, me, 2)
            state.addArmies(Region.Kabul, Russian, 2)
        })
        const plan = (...presses: Press[]) =>
            campaignPlan(state, me, { cardId: 24 }, false, presses)
        expect(plan(strike).tribeLosses).toEqual({ least: 0, most: 1, chosen: 0 })
        expect(plan(strike, strike).tribeLosses).toEqual({ least: 1, most: 2, chosen: 1 })
        const chosen = plan(strike, strike, { kind: PressKind.TribesLost, tribes: 2 })
        const after = campaignState(state, me, chosen)
        expect(after.armies(Region.Kabul, British)).toBe(1)
        expect(after.tribes(Region.Kabul, me)).toBe(0)
    })

    it('is nothing under Guerrilla Warfare while a Badal token is offered but not used', () => {
        const { state, me } = expansion((state, me) => {
            lay(state, me, 25)
            const player = state.getPlayerState(me)
            player.capabilities = [{ cardId: Capability.GuerrillaWarfare, awake: true }]
            player.badal = 1
            state.addArmies(Region.Kabul, British, 2)
            state.addArmies(Region.Kabul, Russian, 2)
        })
        const plan = (...presses: Press[]) =>
            campaignPlan(state, me, { cardId: 25, badal: 1 }, false, presses)
        expect(plan(strike)).toMatchObject({ losses: 0 })
        expect(plan(strike).available).toHaveLength(1)
        expect(plan(strike, strike)).toMatchObject({ losses: 2 })
    })
})

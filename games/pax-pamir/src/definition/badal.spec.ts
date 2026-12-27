import { describe, expect, it } from 'vitest'
import { Empire } from '../components/empires.js'
import { Mode } from '../components/modes.js'
import { Region } from '../components/regions.js'
import { BADAL_TOKENS, badalLeft, badalUsable } from '../model/badal.js'
import { TargetKind } from '../model/campaign.js'
import { EffectKind } from '../model/effects.js'
import type { HydratedPaxGameState } from '../model/gameState.js'
import { SpyPost } from '../model/pieces.js'
import { TaskKind } from '../model/tasks.js'
import { lay, openTable, spy } from '../testing/position.js'
import type { Table } from '../testing/table.js'
import { ActionType } from './actions.js'
import { BADAL_TOKENS_OPTION, NATION_BUILDING } from './gameConfig.js'
import { MachineState } from './states.js'

const { British, Russian, Afghan } = Empire
const config = { [BADAL_TOKENS_OPTION]: true }

// Ghaem Magham Farahani assassinates, William Hay Macnaghten bribes.
const ASSASSIN = 4
const BRIBER = 6

function three(change: (state: HydratedPaxGameState, ids: [string, string, string]) => void) {
    const table = openTable([British, Russian, Afghan], { config, regime: Mode.Intelligence })
    const [me = '', second = '', third = ''] = table.state.turnManager.turnOrder
    table.edit((state) => {
        state.getPlayerState(me).rupees = 12
        change(state, [me, second, third])
    })
    return { table, me, second, third }
}

const tokens = (table: Table, ...playerIds: string[]) =>
    playerIds.map((playerId) => table.hydrated.getPlayerState(playerId).badal)

describe('taking a Badal token', () => {
    it('is for everyone who loses a card or a cube to another player, once a turn', () => {
        const { table, me, second, third } = three((state, [me, second, third]) => {
            lay(state, me, ASSASSIN, 2)
            lay(state, second, 3, 7)
            for (const cardId of [3, 7]) {
                spy(state, me, cardId)
                spy(state, third, cardId)
            }
        })
        const kill = { type: ActionType.Assassinate, takePrize: false }
        table.act(me, { ...kill, cardId: ASSASSIN, targetId: 3 })
        expect(tokens(table, me, second, third)).toEqual([0, 1, 1])
        expect(table.lastAction()).toHaveProperty(
            'metadata.effects',
            expect.arrayContaining([
                { kind: EffectKind.Badal, playerId: second },
                { kind: EffectKind.Badal, playerId: third }
            ])
        )
        table.act(me, { ...kill, cardId: 2, targetId: 7 })
        expect(tokens(table, me, second, third)).toEqual([0, 1, 1])
        expect(badalLeft(table.hydrated)).toBe(BADAL_TOKENS - 2)
        table.act(me, { type: ActionType.EndTurn })
        expect(table.state.turn.avenged).toBeUndefined()
    })

    it('follows a spy removed by Counter-Espionage and a tribe lost to a campaign', () => {
        const { table, me, second, third } = three((state, [me, second, third]) => {
            lay(state, me, 3, 24)
            lay(state, third, 10)
            spy(state, me, 10)
            spy(state, second, 10)
            state.addArmies(Region.Punjab, British, 2)
            state.addTribes(Region.Punjab, third, 1)
        })
        const removed = [{ cardId: 10, playerId: second, post: SpyPost.Card }]
        table.act(me, { type: ActionType.CounterEspionage, cardId: 3, removed })
        expect(tokens(table, me, second, third)).toEqual([0, 1, 0])
        table.act(me, {
            type: ActionType.Campaign,
            cardId: 24,
            from: Region.Punjab,
            defender: Afghan,
            targets: [{ kind: TargetKind.Tribe, playerId: third }]
        })
        expect(tokens(table, me, second, third)).toEqual([0, 1, 1])
    })

    it('does not follow a bribe, but does the tribes lost to a coup', () => {
        const bribed = (tribes: number) => {
            const { table, me, second } = three((state, [me, second]) => {
                lay(state, me, BRIBER)
                lay(state, second, 48)
                spy(state, me, 48)
                if (tribes > 0) state.addTribes(Region.Persia, second, tribes)
            })
            table.act(me, { type: ActionType.Bribe, cardId: BRIBER, targetId: 48, side: 'left' })
            return tokens(table, me, second)
        }
        expect(bribed(0)).toEqual([0, 0])
        expect(bribed(2)).toEqual([0, 1])
    })

    it('follows a spy on a card its owner discards, but not in a purge', () => {
        const over = (tasks: HydratedPaxGameState['tasks'], machineState: MachineState) => {
            const { table, me, second } = three((state, [me, second]) => {
                lay(state, me, 24, 25, 26, 27)
                spy(state, second, 27)
                state.turn.ended = machineState === MachineState.TrimmingTableau
                state.tasks = tasks.map((task) => ({ ...task, playerId: me }))
                state.machineState = machineState
            })
            return { table, me, second }
        }
        const trim = over([{ kind: TaskKind.Trim, playerId: '' }], MachineState.TrimmingTableau)
        trim.table.act(trim.me, { type: ActionType.TrimTableau, cardId: 27 })
        expect(tokens(trim.table, trim.me, trim.second)).toEqual([0, 1])
        const purge = over(
            [
                { kind: TaskKind.Keep, playerId: '' },
                { kind: TaskKind.Shed, playerId: '' }
            ],
            MachineState.KeepingCards
        )
        purge.table.act(purge.me, { type: ActionType.KeepCards, cardIds: [24] })
        expect(purge.table.hydrated.getPlayerState(purge.me).hand).toContain(27)
        expect(tokens(purge.table, purge.me, purge.second)).toEqual([0, 0])
    })

    it('comes from a player of the victim’s choice once the bank is empty', () => {
        const emptied = () => {
            const seats = three((state, [me, second, third]) => {
                lay(state, me, ASSASSIN)
                lay(state, second, 3)
                spy(state, me, 3)
                state.getPlayerState(me).badal = 4
                state.getPlayerState(third).badal = 6
            })
            const { table, me, second } = seats
            table.act(me, {
                type: ActionType.Assassinate,
                cardId: ASSASSIN,
                targetId: 3,
                takePrize: false
            })
            expect(table.state.machineState).toBe(MachineState.Avenging)
            expect(table.active).toBe(second)
            return seats
        }
        const { table, me, second, third } = emptied()
        const take = (fromPlayerId?: string) => ({ type: ActionType.TakeBadal, fromPlayerId })
        expect(() => table.act(second, take(second))).toThrow('no Badal token')
        table.act(second, take(third))
        expect(tokens(table, me, second, third)).toEqual([4, 1, 5])
        expect(table.state.machineState).toBe(MachineState.Acting)
        const other = emptied()
        other.table.act(other.second, { type: ActionType.TakeBadal })
        expect(tokens(other.table, other.me, other.second, other.third)).toEqual([4, 0, 6])
    })

    it('is not part of a game without the tokens', () => {
        const table = openTable([British, Russian], { config: { [NATION_BUILDING]: true } })
        const [me = '', second = ''] = table.state.turnManager.turnOrder
        table.edit((state) => {
            lay(state, me, ASSASSIN)
            lay(state, second, 3)
            spy(state, me, 3)
        })
        table.act(me, {
            type: ActionType.Assassinate,
            cardId: ASSASSIN,
            targetId: 3,
            takePrize: false
        })
        expect(tokens(table, me, second)).toEqual([undefined, undefined])
        expect(table.state.turn.avenged).toBeUndefined()
    })
})

describe('spending Badal tokens', () => {
    // Pashtun Mercenary, with one star, against three Russian armies.
    const MERCENARY = 25
    function field(badal: number) {
        return three((state, [me]) => {
            lay(state, me, MERCENARY, ASSASSIN)
            state.getPlayerState(me).badal = badal
            state.addArmies(Region.Herat, British, 4)
            state.addArmies(Region.Herat, Russian, 4)
        })
    }
    const fight = (hits: number, badal?: number) => ({
        type: ActionType.Campaign,
        cardId: MERCENARY,
        from: Region.Herat,
        defender: Russian,
        targets: Array.from({ length: hits }, () => ({ kind: TargetKind.Army })),
        badal
    })

    it('gives a card a star more for each, and returns them to the bank', () => {
        const { table, me } = field(2)
        expect(badalLeft(table.hydrated)).toBe(BADAL_TOKENS - 2)
        expect(() => table.act(me, fight(2))).toThrow('no more units')
        table.act(me, fight(3, 2))
        expect(table.hydrated.armies(Region.Herat, Russian)).toBe(1)
        expect(tokens(table, me)).toEqual([0])
        expect(badalLeft(table.hydrated)).toBe(BADAL_TOKENS)
    })

    it('goes no further than the tokens held or three stars', () => {
        const poor = field(1)
        expect(badalUsable(poor.table.hydrated, poor.me, MERCENARY)).toBe(1)
        expect(() => poor.table.act(poor.me, fight(3, 2))).toThrow('that many Badal tokens')
        const rich = field(5)
        expect(badalUsable(rich.table.hydrated, rich.me, MERCENARY)).toBe(2)
        expect(badalUsable(rich.table.hydrated, rich.me, ASSASSIN)).toBe(0)
        expect(() => rich.table.act(rich.me, fight(3, 3))).toThrow('that many Badal tokens')
    })
})

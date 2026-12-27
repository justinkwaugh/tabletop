import { describe, expect, it } from 'vitest'
import { ActionSource, Prng, Visibility, assert, type GameAction } from '@tabletop/common'
import { isAnswerPlan, isOrderCapability } from '../actions/interrupts.js'
import { isCampaign } from '../actions/campaign.js'
import { isAssassinate, isTravel } from '../actions/special.js'
import { TOPPLES } from '../components/cards.js'
import { Empire } from '../components/empires.js'
import { Capability } from '../components/khyberKnives.js'
import { Mode } from '../components/modes.js'
import { Connection, Region } from '../components/regions.js'
import { TargetKind } from '../model/campaign.js'
import type { HydratedPaxGameState } from '../model/gameState.js'
import { STARTING_ORDERS } from '../model/interrupts.js'
import { SpyPost } from '../model/pieces.js'
import { StandingOrder } from '../model/playerState.js'
import { TaskKind } from '../model/tasks.js'
import { lay, openTable, spy } from '../testing/position.js'
import { engine, type Table } from '../testing/table.js'
import { ActionType } from './actions.js'
import { BADAL_TOKENS_OPTION, KHYBER_KNIVES, KhyberKnives } from './gameConfig.js'
import { PaxRuntime } from './runtime.js'
import { MachineState } from './states.js'

const { British, Russian, Afghan } = Empire
const config = { [KHYBER_KNIVES]: KhyberKnives.Full, [BADAL_TOKENS_OPTION]: true }

const ASSASSIN = 1 // Punjab, one intelligence star, also Travel
const VETERAN = 24 // Punjab, two military stars
const NOBLE = 57 // Kabul, three political stars
const TRADER = 71 // Herat, two economic stars

type Ids = [string, string, string]

const post = SpyPost.Card

// A British player about to act, and a Russian and an Afghan one. The Russian has both capabilities
// that stop others, active; there is an army of theirs in Kabul and a spy of theirs on the noble.
function around(change: (state: HydratedPaxGameState, ids: Ids) => void = () => {}) {
    const table = openTable([British, Russian, Afghan], {
        config,
        regime: Mode.Political,
        market: [
            [16, 22, 23, 26, 27, 28],
            [2, 4, 5, 11]
        ]
    })
    const [me = '', rival = '', third = ''] = table.state.turnManager.turnOrder
    table.edit((state) => {
        lay(state, me, ASSASSIN, VETERAN)
        lay(state, rival, TRADER)
        lay(state, third, NOBLE)
        spy(state, me, TRADER)
        spy(state, me, NOBLE)
        spy(state, rival, NOBLE)
        state.addArmies(Region.Punjab, British, 3)
        state.addArmies(Region.Kabul, Russian, 1)
        state.addArmies(Region.Kabul, Afghan, 1)
        state.getPlayerState(rival).capabilities = [
            { cardId: Capability.SupplyRaid, awake: true },
            { cardId: Capability.ManOnTheInside, awake: true }
        ]
        change(state, [me, rival, third])
    })
    return { table, me, rival, third }
}

function order(table: Table, playerId: string, capability: Capability, given: StandingOrder) {
    return table.act(playerId, {
        type: ActionType.OrderCapability,
        outOfTurn: true,
        capability,
        order: given
    })
}

const march = (defender: Empire) => ({
    type: ActionType.Campaign,
    cardId: VETERAN,
    from: Region.Punjab,
    to: Region.Kabul,
    armies: 2,
    defender,
    targets: [{ kind: TargetKind.Army }]
})
const kill = (targetId: number) => ({
    type: ActionType.Assassinate,
    cardId: ASSASSIN,
    targetId,
    takePrize: false
})

describe('an order for a capability', () => {
    it('is given in anybody’s turn, and leaves the turn as it was', () => {
        const { table, me, rival } = around()
        order(table, rival, Capability.SupplyRaid, StandingOrder.Always)
        const player = table.hydrated.getPlayerState(rival)
        expect(player.orderFor(Capability.SupplyRaid)).toBe(StandingOrder.Always)
        expect(player.orderFor(Capability.ManOnTheInside)).toBe(StandingOrder.Mine)
        expect(table.active).toBe(me)
        expect(table.state.machineState).toBe(MachineState.Acting)
    })

    it('is for the owner of the capability, and one it takes', () => {
        const { table, me, rival } = around()
        const { SupplyRaid } = Capability
        expect(() => order(table, me, SupplyRaid, StandingOrder.Always)).toThrow('no capability')
        expect(() => order(table, rival, SupplyRaid, StandingOrder.Pay)).toThrow('no such order')
        expect(() => order(table, rival, SupplyRaid, StandingOrder.Mine)).toThrow('already')
    })

    it('is offered only to those who can give one', () => {
        const { table, rival, third } = around()
        const valid = (playerId: string) =>
            engine.getValidActionTypesForPlayer(table.game, table.state, playerId)
        expect(valid(rival)).toEqual([ActionType.OrderCapability])
        expect(valid(third)).toEqual([])
    })

    it('stays between the player and the game', () => {
        const { table, rival, third } = around()
        const [given] = order(table, rival, Capability.SupplyRaid, StandingOrder.Always)
        const { state, actions } = PaxRuntime.visibility
        const seenBy = (playerId: string) => {
            const perspective: Visibility.Perspective = { kind: 'player', playerId }
            const context = { config: table.game.config }
            const seen = state.project(table.state, perspective, context)
            const told = actions.project(given, perspective, context)
            return {
                orders: seen.players.find((player) => player.playerId === rival)?.orders,
                order: isOrderCapability(told) ? told.order : undefined,
                capability: isOrderCapability(told) ? told.capability : undefined
            }
        }
        const { Always, Mine } = StandingOrder
        expect(seenBy(rival)).toEqual({
            orders: [
                { capability: Capability.ManOnTheInside, order: Mine },
                { capability: Capability.SupplyRaid, order: Always }
            ],
            order: Always,
            capability: Capability.SupplyRaid
        })
        expect(seenBy(third)).toEqual({
            orders: undefined,
            order: undefined,
            capability: undefined
        })
    })
})

describe('whether a player is asked', () => {
    const asks = (
        given: StandingOrder,
        plan: Record<string, unknown> & { type: string },
        change?: Parameters<typeof around>[0]
    ) => {
        const { table, me, rival } = around(change)
        if (given !== StandingOrder.Mine) {
            order(table, rival, Capability.SupplyRaid, given)
            order(table, rival, Capability.ManOnTheInside, given)
        }
        table.act(me, plan)
        return table.state.machineState === MachineState.Interrupting
    }
    const { None, Mine, Always } = StandingOrder

    it('not after saying not to', () => {
        expect(asks(None, march(Russian))).toBe(false)
        expect(asks(None, kill(TRADER))).toBe(false)
    })

    it('not in a game begun before the orders were dealt', () => {
        const { table, me } = around((state, [, rival]) => {
            state.getPlayerState(rival).orders = undefined
        })
        table.act(me, march(Russian))
        expect(table.state.machineState).toBe(MachineState.Acting)
    })

    it('about a campaign against their empire, or any at all', () => {
        expect(asks(Mine, march(Russian))).toBe(true)
        expect(asks(Mine, march(Afghan))).toBe(false)
        expect(asks(Always, march(Afghan))).toBe(true)
    })

    it('about an assassination of their card or of one their spy is on', () => {
        expect(asks(Mine, kill(TRADER))).toBe(true)
        expect(asks(Mine, kill(NOBLE))).toBe(true)
        const elsewhere = (state: HydratedPaxGameState, [me, rival, third]: Ids) => {
            state.removeSpy(NOBLE, rival, post)
            lay(state, third, 92)
            spy(state, rival, 92)
            state.getPlayerState(me).rupees = 8
        }
        expect(asks(Mine, kill(NOBLE), elsewhere)).toBe(false)
        expect(asks(Always, kill(NOBLE), elsewhere)).toBe(true)
    })

    it('about a spy that comes to their card', () => {
        const travel = (from: number, to: number) => ({
            type: ActionType.Travel,
            cardId: ASSASSIN,
            legs: [{ from: { cardId: from, post }, to: { cardId: to, post } }]
        })
        expect(asks(Mine, travel(NOBLE, TRADER))).toBe(true)
        expect(asks(Mine, travel(TRADER, VETERAN))).toBe(false)
        expect(asks(Always, travel(TRADER, VETERAN))).toBe(true)
        expect(asks(Always, { type: ActionType.Travel, cardId: ASSASSIN, legs: [] })).toBe(false)
    })

    it('not when they cannot pay for it', () => {
        const poor = (state: HydratedPaxGameState, [, rival]: Ids) => {
            state.getPlayerState(rival).rupees = 1
            state.removeSpy(NOBLE, rival, post)
        }
        expect(asks(Always, march(Russian), poor)).toBe(false)
        expect(asks(Always, kill(TRADER), poor)).toBe(false)
    })
})

describe('a plan another player may stop', () => {
    function heldUp(plan: Record<string, unknown> & { type: string }) {
        const at = around()
        order(at.table, at.rival, Capability.SupplyRaid, StandingOrder.Always)
        order(at.table, at.rival, Capability.ManOnTheInside, StandingOrder.Always)
        const before = at.table.state
        at.table.act(at.me, plan)
        return { ...at, before }
    }

    it('waits with nothing paid and nothing done', () => {
        const { table, me, rival, before } = heldUp(march(Russian))
        expect(table.active).toBe(rival)
        expect(table.state.tasks).toEqual([
            { kind: TaskKind.Interrupt, playerId: rival, capability: Capability.SupplyRaid }
        ])
        expect(table.state.held).toEqual({ ...march(Russian), playerId: me })
        expect(table.state.units).toEqual(before.units)
        expect(table.state.players).toEqual(before.players)
        expect(table.state.turn).toEqual(before.turn)
        const recorded = table.lastAction()
        assert(isCampaign(recorded), 'The plan is recorded')
        expect(recorded.heldUp).toBe(true)
        expect(recorded.metadata).toBeUndefined()
    })

    it('is never taken for one that waited on the word of whoever sends it', () => {
        const { table, me, rival } = around()
        order(table, rival, Capability.SupplyRaid, StandingOrder.None)
        table.act(me, { ...march(Russian), heldUp: true })
        const campaign = table.lastAction()
        assert(isCampaign(campaign), 'It is carried out')
        expect(campaign.heldUp).toBeUndefined()
        expect(campaign.metadata).toBeDefined()
    })

    it('goes ahead as it was laid out when they let it pass', () => {
        const { table, me, rival, before } = heldUp(march(Russian))
        const [answer, campaign] = table.act(rival, {
            type: ActionType.AnswerPlan,
            stopped: false
        })
        expect(isAnswerPlan(answer) && answer.metadata?.plan.type).toBe(ActionType.Campaign)
        expect(campaign).toMatchObject({ ...march(Russian), playerId: me })
        expect(campaign.source).toBe(ActionSource.System)
        expect(table.state.held).toBeUndefined()

        // Just as if nobody had been asked.
        const plain = around()
        order(plain.table, plain.rival, Capability.SupplyRaid, StandingOrder.None)
        plain.table.act(plain.me, march(Russian))
        expect(table.state.units).toEqual(plain.table.state.units)
        expect(table.state.turn).toEqual(plain.table.state.turn)
        expect(table.state.market).toEqual(plain.table.state.market)
        expect(table.active).toBe(me)
        expect(table.state.units).not.toEqual(before.units)
    })

    it('a campaign: is lost with its baggage for two rupees', () => {
        const { table, me, rival, before } = heldUp(march(Russian))
        table.act(rival, { type: ActionType.AnswerPlan, stopped: true })
        const { hydrated } = table
        expect(table.state.units).toEqual(before.units)
        expect(hydrated.getPlayerState(rival).rupees).toBe(2)
        expect(hydrated.getPlayerState(me).rupees).toBe(2)
        expect(table.state.turn).toMatchObject({ actionsLeft: 1, taken: 1, used: [VETERAN] })
        expect(table.active).toBe(me)
        expect(table.state.held).toBeUndefined()
    })

    it('an assassination: is lost with its cost for a spy', () => {
        const { table, me, rival } = heldUp(kill(TRADER))
        const stop = (spied: object) => () =>
            table.act(rival, { type: ActionType.AnswerPlan, stopped: true, ...spied })
        expect(stop({})).toThrow('Choose the spy')
        expect(stop({ spy: { cardId: TRADER, post } })).toThrow('no such spy')
        stop({ spy: { cardId: NOBLE, post } })()
        const { hydrated } = table
        expect(hydrated.spySeats(rival)).toEqual([])
        expect(hydrated.cubesLeft(rival)).toBe(10)
        expect(hydrated.ownerOf(TRADER)?.playerId).toBe(rival)
        expect(hydrated.getPlayerState(me).rupees).toBe(2)
        expect(hydrated.spySeats(me)).toHaveLength(2)
        expect(table.state.turn.used).toEqual([ASSASSIN])
    })

    it('is refused at once when it could not be carried out', () => {
        const at = around()
        order(at.table, at.rival, Capability.SupplyRaid, StandingOrder.Always)
        const plan = { ...march(Russian), armies: 9 }
        expect(() => at.table.act(at.me, plan)).toThrow('not that many armies')
        expect(at.table.state.machineState).toBe(MachineState.Acting)
    })
})

describe('the devices of the players', () => {
    // An action as its player's own device runs it, unless only the host can.
    function onDevice(table: Table, fields: Record<string, unknown> & { type: string }) {
        const playerId = table.active
        const perspective: Visibility.Perspective = { kind: 'player', playerId }
        const project = () =>
            PaxRuntime.visibility.state.project(table.state, perspective, {
                config: table.game.config
            })
        const action: GameAction = {
            id: `a${table.state.actionCount}`,
            gameId: table.state.gameId,
            source: ActionSource.User,
            playerId,
            ...fields
        }
        const attempt = () =>
            engine.executeAction({
                game: table.startedGame,
                state: project(),
                action,
                perspective
            }).updatedState
        return { attempt, project }
    }

    it('ask as a new game does when a player explores', () => {
        const { table, me, rival } = around()
        order(table, rival, Capability.SupplyRaid, StandingOrder.Always)
        const perspective: Visibility.Perspective = { kind: 'player', playerId: me }
        const { config } = table.game
        const explored = PaxRuntime.exploration.createFromProjectedState({
            game: table.game,
            state: PaxRuntime.visibility.state.project(table.state, perspective, { config }),
            actions: [],
            perspective,
            random: new Prng({ seed: 7, invocations: 0 }).random
        })
        const player = explored.players.find((each) => each.playerId === rival)
        expect(player?.orders).toEqual(STARTING_ORDERS)
    })

    it('leave a plan somebody may stop to the host, whether or not they were asked', () => {
        for (const given of [StandingOrder.None, StandingOrder.Always]) {
            const { table, me, rival } = around()
            order(table, rival, Capability.ManOnTheInside, given)
            for (const plan of [kill(TRADER), march(Russian)]) {
                const { attempt } = onDevice(table, plan)
                expect(attempt).toThrow(Visibility.UnavailableProjectedValueError)
            }
            table.act(me, kill(TRADER))
            expect(table.processed.some(isAssassinate)).toBe(true)
        }
    })

    it('run what nobody can stop by themselves', () => {
        const { table, me } = around((state, [, rival]) => {
            state.getPlayerState(rival).capabilities = []
        })
        const { attempt, project } = onDevice(table, march(Russian))
        const local = attempt()
        table.act(me, march(Russian))
        expect(local).toEqual(project())
    })

    it('run the answer of the player who was asked', () => {
        for (const stopped of [true, false]) {
            const { table, me, rival } = around()
            order(table, rival, Capability.ManOnTheInside, StandingOrder.Always)
            const leg = { from: { cardId: NOBLE, post }, to: { cardId: TRADER, post } }
            table.act(me, { type: ActionType.Travel, cardId: ASSASSIN, legs: [leg] })
            const answer = {
                type: ActionType.AnswerPlan,
                stopped,
                ...(stopped ? { spy: { cardId: NOBLE, post } } : {})
            }
            const { attempt, project } = onDevice(table, answer)
            const local = attempt()
            table.act(rival, answer)
            expect(local).toEqual(project())
            expect(isTravel(table.lastAction())).toBe(!stopped)
        }
    })
})

describe('Koh-i-Noor with an order to pay', () => {
    // The Russians are supreme, and the first Topple is bought.
    function toppled(given: StandingOrder, rupees = 4) {
        const { table, me, rival } = around((state, [, rival]) => {
            const player = state.getPlayerState(rival)
            player.capabilities = [{ cardId: Capability.KohINoor, awake: false }]
            player.gifts = [2]
            player.rupees = rupees
            state.addTribes(Region.Persia, rival, 4)
            state.addRoads(Connection.PersiaHerat, Russian, 1)
            state.market[0][0] = { cardId: TOPPLES[0] ?? 0, rupees: 0 }
        })
        if (given !== StandingOrder.None) order(table, rival, Capability.KohINoor, given)
        table.act(me, { type: ActionType.BuyCard, cardId: TOPPLES[0] })
        expect(table.state.lastSupreme).toBe(Russian)
        return table.hydrated.getPlayerState(rival)
    }

    it('is paid for just before the Topple, which counts its gifts twice', () => {
        const paid = toppled(StandingOrder.Pay)
        const unpaid = toppled(StandingOrder.None)
        expect(paid.capabilities).toEqual([{ cardId: Capability.KohINoor, awake: true }])
        expect(paid.rupees).toBe(2)
        expect(paid.points).toBe(unpaid.points + 1)
        expect(unpaid.capabilities).toEqual([])
        expect(unpaid.rupees).toBe(4)
    })

    it('is lost all the same without two rupees', () => {
        const player = toppled(StandingOrder.Pay, 1)
        expect(player.capabilities).toEqual([])
        expect(player.rupees).toBe(1)
    })
})

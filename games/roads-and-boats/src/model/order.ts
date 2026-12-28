import { assert, assertExists } from '@tabletop/common'
import { Module } from '../components/modules.js'
import type { HydratedRoadsAndBoatsGameState, OrderCall, OrderSetting } from './gameState.js'
import { tileOf, type Land } from './land.js'
import { managersToAnnounce } from './managers.js'
import { PHASES, Phase, phaseRank } from './phases.js'
import type { HydratedRoadsAndBoatsPlayerState } from './playerState.js'
import { canTrade } from './trade.js'
import { canBuyBrick } from './wonder.js'

type State = HydratedRoadsAndBoatsGameState
type Player = HydratedRoadsAndBoatsPlayerState

export function dueCall(state: State): OrderCall | undefined {
    const [first] = state.calls.toSorted((a, b) => phaseRank(a.phase) - phaseRank(b.phase))
    if (first === undefined) return undefined
    const rank = phaseRank(first.phase)
    return state.players.every(({ phase }) => phaseRank(phase) >= rank) ? first : undefined
}

export function openSetting(state: State, call: OrderCall) {
    state.setting = {
        ...call,
        asked: state.temple.slice(0, -1),
        leaving: [],
        slots: state.temple.map(() => null)
    }
    state.calls = state.calls.filter(({ phase }) => phase !== call.phase)
}

export function answerPrayer(state: State, playerId: string, stays: boolean) {
    const setting = settingOf(state)
    assert(setting.asked[0] === playerId, 'It is not your turn at the temple')
    setting.asked.shift()
    if (!stays) setting.leaving.push(playerId)
    if (setting.asked.length === 0) reorderTemple(state, setting)
}

// Of those who leave, the one who stood closest to the temple ends up last in the row
// (rulebook, Piety option).
function reorderTemple(state: State, { leaving }: OrderSetting) {
    state.temple = [
        ...state.temple.filter((playerId) => !leaving.includes(playerId)),
        ...leaving.toReversed()
    ]
}

export function nextToChoose(state: State): string | undefined {
    const { asked, slots } = settingOf(state)
    if (asked.length > 0) return asked[0]
    return state.temple.findLast((playerId) => !slots.includes(playerId))
}

export function freeSlots(state: State): number[] {
    return settingOf(state).slots.flatMap((taken, slot) => (taken === null ? [slot] : []))
}

export function takeSlot(state: State, playerId: string, slot: number) {
    const setting = settingOf(state)
    assert(setting.asked.length === 0, 'The temple comes first')
    assert(nextToChoose(state) === playerId, 'It is not your turn to choose')
    assert(freeSlots(state).includes(slot), 'That place is taken')
    setting.slots[slot] = playerId
}

export function closeSetting(state: State, idle: readonly Player[]) {
    const { phase, slots } = settingOf(state)
    state.turnManager.turnOrder = slots.map((playerId) => {
        assertExists(playerId, 'Every place in the order is taken')
        return playerId
    })
    state.setting = undefined
    for (const player of state.players) {
        if (player.phase === phase && !idle.includes(player)) player.acceptsOrder = true
    }
}

export function settingOf(state: State): OrderSetting {
    assertExists(state.setting, 'The order of play is not being set')
    return state.setting
}

export function hasStakeInWonder(state: State, player: Player, land: Land = state.land()): boolean {
    if (state.solo || !mayBuildWonder(state, player, land)) return false
    return state.players.some(
        (other) =>
            other.playerId !== player.playerId &&
            (other.phase !== Phase.Wonder || mayBuildWonder(state, other, land))
    )
}

function mayBuildWonder(state: State, player: Player, land: Land): boolean {
    if (player.skipsWonder) return false
    return (
        canBuyBrick(state, player, land) ||
        (state.plays(Module.Trade) && canTrade(state, player.playerId, land))
    )
}

export function isPaused(state: State, playerId: string): boolean {
    const rank = phaseRank(state.getPlayerState(playerId).phase)
    return state.calls.some(({ phase }) => rank >= phaseRank(phase))
}

function hasWork(state: State, player: Player): boolean {
    const { playerId, phase, waitingFor, acceptsOrder } = player
    if ((state.playsTogether && waitingFor.length > 0) || isPaused(state, playerId)) return false
    return phase !== Phase.Wonder || (!acceptsOrder && hasStakeInWonder(state, player))
}

// The first in the order of play, in the earliest phase that is still being played.
export function firstToPlay(state: State): Player | undefined {
    const ready = state.inOrder().filter((player) => hasWork(state, player))
    return PHASES.flatMap((phase) => ready.filter((player) => player.phase === phase)).at(0)
}

// Whose manager could work where the first player produces has to say so before that player starts.
function ownerToAnnounce(state: State, first: Player): Player | undefined {
    if (first.phase !== Phase.Production) return undefined
    const tiles = state.transportersOf(first.playerId).map(({ place }) => tileOf(place))
    const owners = managersToAnnounce(state)
        .filter(({ tile }) => tiles.includes(tile))
        .map(({ playerId }) => playerId)
    if (owners.includes(first.playerId)) return undefined
    return state.inOrder().find(({ playerId }) => owners.includes(playerId))
}

export function isAnnouncing(state: State, { playerId }: Player): boolean {
    if (!state.oneAtATime) return false
    const first = firstToPlay(state)
    return first !== undefined && ownerToAnnounce(state, first)?.playerId === playerId
}

export function isAtWork(state: State, player: Player): boolean {
    if (!state.oneAtATime) return hasWork(state, player)
    const first = firstToPlay(state)
    if (first === undefined) return false
    return (ownerToAnnounce(state, first) ?? first).playerId === player.playerId
}

export function isAsked(state: State, { playerId }: Player): boolean {
    return state.exchanges.some(({ toId }) => toId === playerId)
}

export function playersToAct(state: State): string[] {
    const players = state.inOrder()
    const asked = players.filter((player) => isAsked(state, player))
    const acting =
        state.oneAtATime && asked.length > 0
            ? asked.slice(0, 1)
            : players.filter((player) => asked.includes(player) || isAtWork(state, player))
    return acting.map(({ playerId }) => playerId)
}

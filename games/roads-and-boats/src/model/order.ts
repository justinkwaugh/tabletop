import { PlanStanding, assert, assertExists } from '@tabletop/common'
import { Module } from '../components/modules.js'
import { undecidedOn } from './conflicts.js'
import { exchangeWaitsFor } from './exchange.js'
import type { HydratedRoadsAndBoatsGameState, OrderCall, OrderSetting } from './gameState.js'
import { tileOf, type Land } from './land.js'
import { managersToAnnounce, mustAnnounce } from './managers.js'
import { PHASES, Phase, phaseRank } from './phases.js'
import type { HydratedRoadsAndBoatsPlayerState } from './playerState.js'
import { canTrade, traders } from './trade.js'
import { canBuyBrick } from './wonder.js'

type State = HydratedRoadsAndBoatsGameState
type Player = HydratedRoadsAndBoatsPlayerState

export function dueCall(state: State): OrderCall | undefined {
    const [first] = state.calls.toSorted((a, b) => phaseRank(a.phase) - phaseRank(b.phase))
    if (first === undefined) return undefined
    const rank = phaseRank(first.phase)
    return state.players.every(({ phase }) => phaseRank(phase) >= rank) ? first : undefined
}

// The goods can turn out to be there for one player only by the time everybody is done building.
export function dropIdleCalls(state: State) {
    const builders = state.players.filter((player) => mayBuildWonder(state, player, state.land()))
    if (state.players.some(({ phase }) => phase !== Phase.Wonder) || builders.length > 1) return
    state.calls = []
}

// Whoever plays in a phase, or says so, has accepted its order. At one screen that settles it for
// everybody: the others were asked at the same time.
export function acceptOrder(state: State, player: Player) {
    const agreed = state.oneAtATime
        ? state.players.filter(({ phase }) => phase === player.phase)
        : [player]
    for (const each of agreed) each.acceptsOrder = true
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

export function closeSetting(state: State) {
    const { phase, slots } = settingOf(state)
    state.turnManager.turnOrder = slots.map((playerId) => {
        assertExists(playerId, 'Every place in the order is taken')
        return playerId
    })
    state.setting = undefined
    for (const player of state.players) if (player.phase === phase) player.acceptsOrder = true
    // Managers are announced once the order stands (designer, forum thread 3758406).
    if (phase === Phase.Production) state.idleManagers = []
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
        (state.plays(Module.Trade) && mayTrade(state, player, land))
    )
}

function mayTrade(state: State, { playerId }: Player, land: Land): boolean {
    if (!canTrade(state, playerId, land)) return false
    return (
        state.players.some(({ phase }) => phase !== Phase.Wonder) ||
        traders(state).includes(playerId)
    )
}

export function isPaused(state: State, playerId: string): boolean {
    const rank = phaseRank(state.getPlayerState(playerId).phase)
    return state.calls.some(({ phase }) => rank >= phaseRank(phase))
}

function hasWork(state: State, player: Player): boolean {
    const { playerId, phase, isWaiting, acceptsOrder } = player
    if ((state.playsTogether && isWaiting) || isPaused(state, playerId)) return false
    return phase !== Phase.Wonder || (!acceptsOrder && hasStakeInWonder(state, player))
}

export function firstToPlay(state: State): Player | undefined {
    const ready = state.inOrder().filter((player) => hasWork(state, player))
    return PHASES.flatMap((phase) => ready.filter((player) => player.phase === phase)).at(0)
}

// Whose manager could work where the first player produces has to say so before that player starts,
// and once the order stands.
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
    if (first === undefined || !first.acceptsOrder) return false
    return ownerToAnnounce(state, first)?.playerId === playerId
}

// The first player at one screen says whether the order stands before anybody else announces.
export function isOnlyAskedForOrder(state: State, player: Player): boolean {
    if (!state.oneAtATime || player.acceptsOrder || firstToPlay(state) !== player) return false
    return ownerToAnnounce(state, player) !== undefined
}

// Among players who play at once an owner can keep the others waiting until the order stands.
export function announcesNext(state: State, playerId: string): boolean {
    const tiles = state.transportersOf(playerId).map(({ place }) => tileOf(place))
    if (!mustAnnounce(state, playerId, tiles)) return false
    return undecidedOn(state, Phase.Production).every((undecided) => undecided === playerId)
}

export function isAtWork(state: State, player: Player): boolean {
    if (!state.oneAtATime) return hasWork(state, player)
    const first = firstToPlay(state)
    if (first === undefined) return false
    const owner = first.acceptsOrder ? ownerToAnnounce(state, first) : undefined
    return (owner ?? first).playerId === player.playerId
}

export function isAsked(state: State, { playerId }: Player): boolean {
    return state.exchanges.some(({ toId }) => toId === playerId)
}

export function canAnswer(state: State, { playerId }: Player): boolean {
    return (
        !isPaused(state, playerId) &&
        state.exchanges.some(
            (exchange) =>
                exchange.toId === playerId && exchangeWaitsFor(state, exchange).length === 0
        )
    )
}

export function actingNow(state: State, playerIds: readonly string[]): string[] {
    if (state.oneAtATime) return playerIds.slice(0, 1)
    return state.turnManager.turnOrder.filter((playerId) => playerIds.includes(playerId))
}

export function playersToAct(state: State): string[] {
    const players = state.inOrder()
    const asked = players.filter((player) => canAnswer(state, player))
    const working = players.filter((player) => isAtWork(state, player))
    const able = [...asked, ...working]
    return actingNow(
        state,
        (able.length > 0 ? able : playedByHost(state)).map(({ playerId }) => playerId)
    )
}

// With everybody waiting it is the turn of those whose plans the host is about to play.
function playedByHost(state: State): Player[] {
    return state.players.filter(
        ({ playerId, phase, plansAhead }) =>
            plansAhead === PlanStanding.Waits &&
            phase !== Phase.Wonder &&
            !isPaused(state, playerId)
    )
}

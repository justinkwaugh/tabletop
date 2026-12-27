import { TransporterKind } from '../components/transporters.js'
import { Good, countIn, isArtwork, totalIn, type Goods } from '../components/goods.js'
import { canReach, isHandsFree, meet, reachablePlaces, storageProblem } from './access.js'
import type { HydratedRoadsAndBoatsGameState } from './gameState.js'
import { tileOf, type Land } from './land.js'
import { isPlaceHolder, type HolderId } from './payment.js'
import { Phase } from './phases.js'
import { addStack, holds, movedAlong, plain, takeGoods, type Stack } from './stacks.js'
import {
    endTrip,
    hasMoved,
    movedByFellow,
    moverOf,
    roomOn,
    type Transporter
} from './transporter.js'

type State = HydratedRoadsAndBoatsGameState

export type Transfer = {
    readonly playerId: string
    readonly transporterId: string
    readonly from: HolderId
    readonly to: HolderId
    readonly goods: Goods
}

function holderProblem(
    state: State,
    actor: Transporter,
    holder: HolderId,
    land: Land
): string | undefined {
    if (isPlaceHolder(holder)) {
        return canReach(state, actor, holder, land) ? undefined : 'That is out of reach'
    }
    const other = state.transporter(holder)
    if (other.playerId !== actor.playerId) return 'That is not your transporter'
    if (!isHandsFree(state, other)) return 'A transporter that is carried or carries cannot trade'
    return other.id === actor.id || meet(state, actor, other, land)
        ? undefined
        : 'Those transporters do not meet'
}

export function loadProblem(
    state: State,
    transporter: Transporter,
    goods: Goods,
    leaving: Goods = []
): string | undefined {
    if (transporter.leftBehind) return 'It loads nothing before its next movement phase'
    if (totalIn(goods) > roomOn(transporter) + totalIn(leaving)) return 'There is no room for that'
    if (transporter.kind === TransporterKind.Caravan) {
        const aboard = (good: Good) => countIn(transporter.cargo, good) - countIn(leaving, good)
        if (!goods.every(({ good }) => isArtwork(good))) return 'A caravan carries only art'
        if (goods.some(({ good, count }) => count + aboard(good) > 1)) {
            return 'A caravan carries one of each work of art'
        }
    }
    const { phase } = state.getPlayerState(transporter.playerId)
    return transporter.kind === TransporterKind.Plane && phase === Phase.Production
        ? 'A plane loads nothing in the production phase'
        : undefined
}

export function contentsOf(state: State, holder: HolderId): readonly Stack[] {
    return isPlaceHolder(holder) ? state.goodsAt(holder) : state.transporter(holder).cargo
}

export function transferProblem(
    state: State,
    { playerId, transporterId, from, to, goods }: Transfer,
    land: Land = state.land()
): string | undefined {
    if (goods.length === 0) return 'Choose the goods'
    if (from === to) return 'The goods are there already'
    const actor = state.transporter(transporterId)
    if (actor.playerId !== playerId) return 'That is not your transporter'
    if (!isHandsFree(state, actor)) return 'A transporter that is carried or carries cannot trade'
    const problem = holderProblem(state, actor, from, land) ?? holderProblem(state, actor, to, land)
    if (problem) return problem
    if (!holds(contentsOf(state, from), goods)) return 'Those goods are not there'
    if (isPlaceHolder(to)) return storageProblem(state, to, goods, land)
    return loadProblem(state, state.transporter(to), goods)
}

export function transfer(state: State, move: Transfer) {
    const actor = state.transporter(move.transporterId)
    const receiver = isPlaceHolder(move.to) ? undefined : state.transporter(move.to)
    const moving = state.getPlayerState(move.playerId).phase === Phase.Movement
    for (const stack of takeFrom(state, move, receiver)) {
        if (receiver && moving && movedByFellow(receiver, stack)) endTrip(receiver)
        putInto(state, move.to, handled(state, actor, stack))
    }
    if (moving) stopWaiting(state, move)
}

export function takeFrom(
    state: State,
    { from, goods }: Pick<Transfer, 'from' | 'goods'>,
    receiver?: Transporter
): Stack[] {
    if (!isPlaceHolder(from)) {
        const giver = state.transporter(from)
        return takeGoods(giver.cargo, goods, (stack) => (movedByFellow(giver, stack) ? 0 : 1))
    }
    return state.pickUp(from, goods, (stack) => {
        if (receiver === undefined || stack.movedBy === undefined) return 1
        return movedByFellow(receiver, stack) ? 2 : 0
    })
}

export function putInto(state: State, to: HolderId, stack: Stack) {
    if (isPlaceHolder(to)) state.drop(to, [stack])
    else addStack(state.transporter(to).cargo, stack)
}

// Handling what a fellow has moved ends a transporter's own trip, and what a boat that has moved
// puts across a river has been moved by it (FAQ, Movement phase).
export function handled(state: State, actor: Transporter, stack: Stack): Stack {
    if (state.getPlayerState(actor.playerId).phase !== Phase.Movement) return stack
    if (movedByFellow(actor, stack)) endTrip(actor)
    const mover = moverOf(actor)
    const known = stack.movedBy?.some(({ playerId }) => playerId === mover.playerId)
    const ferried = state.land().isRiver(actor.place) && hasMoved(actor) && !known
    return ferried ? movedAlong(stack, mover) : stack
}

// At sea one transporter must wait for the other to hand anything over, and whoever waited for a
// fellow's move cannot go on (FAQ, Exchanging goods in the movement phase).
function stopWaiting(state: State, { from, to }: Transfer) {
    if (isPlaceHolder(from) || isPlaceHolder(to)) return
    const giver = state.transporter(from)
    const receiver = state.transporter(to)
    if (storageProblem(state, giver.place, [{ good: Good.Stone }]) === undefined) return
    if (hasMoved(receiver)) endTrip(giver)
    if (hasMoved(giver)) endTrip(receiver)
}

export type Reachable = { readonly holder: HolderId; readonly goods: Goods }

export function loadableFrom(
    state: State,
    transporter: Transporter,
    land: Land = state.land()
): Reachable[] {
    if (!isHandsFree(state, transporter)) return []
    const grounds = reachablePlaces(state, transporter.place, land).map((holder) => ({
        holder,
        goods: plain(state.goodsAt(holder))
    }))
    const fellows = state
        .transportersOn(tileOf(transporter.place))
        .filter(
            (other) =>
                other.id !== transporter.id &&
                other.playerId === transporter.playerId &&
                isHandsFree(state, other) &&
                meet(state, transporter, other, land)
        )
        .map(({ id, cargo }) => ({ holder: id, goods: plain(cargo) }))
    return [...grounds, ...fellows].filter(({ goods }) => goods.length > 0)
}

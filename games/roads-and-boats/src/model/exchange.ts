import { assertExists } from '@tabletop/common'
import { mergeGoods, totalIn, type Goods } from '../components/goods.js'
import { isHandsFree, meet, reachablePlaces, storageProblem } from './access.js'
import { blockers } from './conflicts.js'
import type { Exchange, HydratedRoadsAndBoatsGameState } from './gameState.js'
import { tileOf, type Land } from './land.js'
import { isPlaceHolder, type HolderId } from './payment.js'
import { Phase } from './phases.js'
import { holds } from './stacks.js'
import { contentsOf, handled, loadProblem, putInto, takeFrom } from './transfer.js'
import { hasMoved, type Transporter } from './transporter.js'

type State = HydratedRoadsAndBoatsGameState

export type Terms = Omit<Exchange, 'id'>

export function partnersOf(
    state: State,
    transporter: Transporter,
    land: Land = state.land()
): Transporter[] {
    if (!isHandsFree(state, transporter)) return []
    return state
        .transportersOn(tileOf(transporter.place))
        .filter(
            (other) =>
                other.playerId !== transporter.playerId &&
                isHandsFree(state, other) &&
                meet(state, transporter, other, land)
        )
}

function goodsAtHolder({ handovers }: Terms, holder: HolderId, end: 'from' | 'to'): Goods {
    return mergeGoods(
        ...handovers.filter((handover) => handover[end] === holder).map(({ goods }) => goods)
    )
}

// Goods pass between transporters that stand together if both owners want them to, and a boat in a
// river can ferry for anybody (rulebook, Production and Movement; designer, forum thread 1375330).
export function exchangeProblem(
    state: State,
    terms: Terms,
    land: Land = state.land()
): string | undefined {
    const { fromId, toId, transporterId, otherId, handovers } = terms
    const pair = [transporterId, otherId].map((id) =>
        state.transporters.find((transporter) => transporter.id === id)
    )
    const [own, other] = pair
    if (own?.playerId !== fromId || other?.playerId !== toId) return 'That transporter is not there'
    if (!partnersOf(state, own, land).includes(other)) return 'Those transporters do not meet'
    if (handovers.length === 0) return 'Choose the goods'
    const places = [own, other].flatMap(({ place }) => reachablePlaces(state, place, land))
    const holders = [...places, transporterId, otherId]
    for (const { from, to, goods } of handovers) {
        if (totalIn(goods) === 0) return 'Choose the goods'
        if (from === to) return 'The goods are there already'
        if (!holders.includes(from) || !holders.includes(to)) return 'That is out of reach'
        if (isPlaceHolder(to)) {
            const problem = storageProblem(state, to, goods, land)
            if (problem) return problem
        }
    }
    for (const holder of new Set(handovers.map(({ from }) => from))) {
        if (!holds(contentsOf(state, holder), goodsAtHolder(terms, holder, 'from'))) {
            return 'Those goods are not there'
        }
    }
    for (const transporter of [own, other]) {
        const taken = goodsAtHolder(terms, transporter.id, 'to')
        if (taken.length === 0) continue
        const given = goodsAtHolder(terms, transporter.id, 'from')
        const problem = loadProblem(state, transporter, taken, given)
        if (problem) return problem
    }
    return undefined
}

function usesGround({ handovers }: Terms): boolean {
    return handovers.some(({ from, to }) => isPlaceHolder(from) || isPlaceHolder(to))
}

function moversOf(transporter: Transporter): string[] {
    const ofGoods = transporter.cargo.flatMap(({ movedBy = [] }) => movedBy)
    return [...ofGoods, ...(hasMoved(transporter) ? [transporter] : [])].map(
        ({ playerId }) => playerId
    )
}

function movesBefore(state: State, playerId: string, otherId: string): boolean {
    const { phase } = state.getPlayerState(playerId)
    if (phase === Phase.Movement) return state.position(playerId) < state.position(otherId)
    return phase === Phase.Production
}

// Players work together only as the order of play allows: what a transporter brings reaches no one
// who is to move before it (FAQ, Exchanging goods in the movement phase). These are the players
// who have to finish first.
export function exchangeWaitsFor(state: State, terms: Terms, land: Land = state.land()): string[] {
    const pair = [state.transporter(terms.transporterId), state.transporter(terms.otherId)]
    const movers = pair.flatMap(moversOf)
    const early = pair
        .map(({ playerId }) => playerId)
        .filter((playerId) =>
            movers.some((mover) => mover !== playerId && movesBefore(state, playerId, mover))
        )
    const nearby = usesGround(terms)
        ? blockers(state, terms.fromId, [tileOf(pair[0].place)], land)
        : []
    return [...new Set([...early, ...nearby])]
}

export function makeExchange(state: State, { transporterId, otherId, handovers }: Terms) {
    const pair = [state.transporter(transporterId), state.transporter(otherId)]
    const inHand = handovers.map((handover) => ({
        to: handover.to,
        stacks: takeFrom(
            state,
            handover,
            pair.find(({ id }) => id === handover.to)
        )
    }))
    for (const { to, stacks } of inHand) {
        for (const stack of stacks) {
            const passed = pair.reduce((passing, actor) => handled(state, actor, passing), stack)
            putInto(state, to, passed)
        }
    }
}

export function findExchange(state: State, exchangeId: string): Exchange {
    const exchange = state.exchanges.find(({ id }) => id === exchangeId)
    assertExists(exchange, 'That is no longer asked')
    return exchange
}

export function closeExchange(state: State, exchangeId: string) {
    state.exchanges = state.exchanges.filter(({ id }) => id !== exchangeId)
}

export function lapseExchanges(state: State) {
    if (state.exchanges.length === 0) return
    const land = state.land()
    state.exchanges = state.exchanges.filter(
        (exchange) => exchangeProblem(state, exchange, land) === undefined
    )
}

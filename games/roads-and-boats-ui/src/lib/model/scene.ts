import {
    MachineState,
    tileOf,
    type Phase,
    type TileId,
    type Transporter
} from '@tabletop/roads-and-boats'
import type { Job } from './productionDesk.svelte.js'
import type { RoadsAndBoatsGameSession } from './session.svelte.js'

export type Scene =
    | { readonly kind: 'auction' | 'end' | 'flood' | 'plan' | 'plants' | 'trade' | 'wonder' }
    | {
          readonly kind: 'order'
          readonly slots: readonly (string | null)[]
          readonly phase: Phase
      }
    | { readonly kind: 'hand'; readonly hand: Transporter }
    | { readonly kind: 'exchange'; readonly hand: Transporter; readonly partner: Transporter }
    | { readonly kind: 'job'; readonly job: Job }
    | { readonly kind: 'building' | 'tile'; readonly tile: TileId }

export function sceneOf(session: RoadsAndBoatsGameSession): Scene | undefined {
    const { focus } = session
    return (
        (focus === undefined ? sceneAnywhere(session) : undefined) ??
        sceneInHand(session) ??
        (focus === undefined ? sceneOfPhase(session) : sceneOn(session, focus))
    )
}

export function sceneAside(session: RoadsAndBoatsGameSession): Scene | undefined {
    return sceneAnywhere(session) ?? sceneOfPhase(session)
}

// These wait for the player to be done looking at a tile.
function sceneAnywhere(session: RoadsAndBoatsGameSession): Scene | undefined {
    const { machineState, gameState, plant } = session
    if (session.over && !session.isViewingHistory) return { kind: 'end' }
    if (machineState === MachineState.Auctioning) return { kind: 'auction' }
    if (machineState === MachineState.SettingOrder && gameState.setting) {
        const { slots, phase } = gameState.setting
        return { kind: 'order', slots, phase }
    }
    return plant.open ? { kind: 'plants' } : undefined
}

function sceneInHand({ cargo, exchange }: RoadsAndBoatsGameSession): Scene | undefined {
    const { hand, partner } = exchange
    if (hand && partner) return { kind: 'exchange', hand, partner }
    return cargo.hand && { kind: 'hand', hand: cargo.hand }
}

function sceneOn(session: RoadsAndBoatsGameSession, tile: TileId): Scene {
    const { production, construction } = session
    const { job } = production
    if (production.open && job?.tile === tile) return { kind: 'job', job }
    return { kind: construction.here.length > 0 ? 'building' : 'tile', tile }
}

function sceneOfPhase(session: RoadsAndBoatsGameSession): Scene | undefined {
    const { wonder, flood, drought, trade, planning } = session
    if (planning.isDone) return { kind: 'plan' }
    if (trade.open) return { kind: 'trade' }
    if (wonder.open) return { kind: 'wonder' }
    if (flood.open || drought.open) return { kind: 'flood' }
    if (session.order.isAskedFirst && session.working) {
        return { kind: 'order', slots: [], phase: session.working }
    }
    const tile = restingPlace(session)
    return tile === undefined ? undefined : { kind: 'tile', tile }
}

function restingPlace({ onStrip, me, gameState }: RoadsAndBoatsGameSession): TileId | undefined {
    if (onStrip || !me?.home) return undefined
    const home = tileOf(me.home)
    const mine = gameState.transportersOf(me.playerId).map(({ place }) => tileOf(place))
    return mine.length === 0 || mine.includes(home) ? home : mine[0]
}

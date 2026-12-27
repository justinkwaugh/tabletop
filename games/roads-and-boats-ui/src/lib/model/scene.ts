import {
    MachineState,
    Phase,
    tileOf,
    type TileId,
    type Transporter
} from '@tabletop/roads-and-boats'
import type { Job } from './productionDesk.svelte.js'
import type { RoadsAndBoatsGameSession } from './session.svelte.js'

// What the ground below the map, or in the column beside it, is about.
export type Scene =
    | { readonly kind: 'auction' | 'end' | 'flood' | 'plants' | 'trade' | 'wonder' }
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

// These wait for the player to be done looking at a tile.
function sceneAnywhere(session: RoadsAndBoatsGameSession): Scene | undefined {
    const { machineState, gameState, production } = session
    if (session.over && !session.isViewingHistory) return { kind: 'end' }
    if (machineState === MachineState.Auctioning) return { kind: 'auction' }
    if (machineState === MachineState.SettingOrder && gameState.setting) {
        const { slots, phase } = gameState.setting
        return { kind: 'order', slots, phase }
    }
    return session.acting && production.firing ? { kind: 'plants' } : undefined
}

function sceneInHand({ cargo, exchange }: RoadsAndBoatsGameSession): Scene | undefined {
    const { hand } = cargo
    const { partner } = exchange
    if (!hand) return undefined
    return partner ? { kind: 'exchange', hand, partner } : { kind: 'hand', hand }
}

function sceneOn(session: RoadsAndBoatsGameSession, tile: TileId): Scene {
    const { production, construction, cargo } = session
    const { job } = production
    if (production.open && job?.tile === tile) return { kind: 'job', job }
    const builds =
        construction.open &&
        cargo.crew.length > 0 &&
        (construction.here.length > 0 || construction.wished.length > 0)
    return { kind: builds ? 'building' : 'tile', tile }
}

function sceneOfPhase(session: RoadsAndBoatsGameSession): Scene | undefined {
    const { wonder, flood, drought } = session
    if (session.acting && session.machineState === MachineState.Trading) return { kind: 'trade' }
    if (wonder.open) return { kind: 'wonder' }
    if (flood.open || drought.open) return { kind: 'flood' }
    if (session.working === Phase.Wonder) return { kind: 'order', slots: [], phase: Phase.Wonder }
    const tile = restingPlace(session)
    return tile === undefined ? undefined : { kind: 'tile', tile }
}

// The column beside the map always shows some ground, for the map not to jump about.
function restingPlace({ onStrip, me, gameState }: RoadsAndBoatsGameSession): TileId | undefined {
    if (onStrip || !me?.home) return undefined
    const home = tileOf(me.home)
    const mine = gameState.transportersOf(me.playerId).map(({ place }) => tileOf(place))
    return mine.length === 0 || mine.includes(home) ? home : mine[0]
}

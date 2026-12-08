import { assertExists } from '@tabletop/common'
import type { SpaceId } from '../data/board.js'
import type { VesselType } from '../data/components.js'
import type { LandscapeKind } from '../data/regionTiles.js'
import type { HydratedFeudumGameState } from '../model/gameState.js'
import { placeMarker } from '../model/locationControl.js'
import { setVesselsForSale } from './guilds.js'

/** R-1.1 */
export function giveVessel(
    state: HydratedFeudumGameState,
    playerId: string,
    vessel: VesselType
): void {
    state.supply.vessels[vessel] -= 1
    state.getPlayerState(playerId).vessels[vessel] += 1
}

/** R-1.1 */
export function abandonVessel(
    state: HydratedFeudumGameState,
    spaceId: SpaceId,
    vessel: VesselType
): void {
    state.supply.vessels[vessel] -= 1
    state.spaces[spaceId].vessels[vessel] += 1
}

/** R-4.2.3 The Alchemist's vessels go back to the supply, so the ferries run. */
export function sellOut(state: HydratedFeudumGameState): void {
    setVesselsForSale(state, [])
}

/** R-4.3.4 A tile of this landscape leaves its stack, shown, on the space, holding `amount`. */
export function landscapeOn(
    state: HydratedFeudumGameState,
    spaceId: SpaceId,
    kind: LandscapeKind,
    amount = 1
): void {
    const { tileLandscapes } = state.requireVault()
    const stack = Object.values(state.regionStacks).find((tiles) =>
        tiles.some((tile) => tileLandscapes[tile] === kind)
    )
    const tileId = stack?.find((tile) => tileLandscapes[tile] === kind)
    assertExists(stack, `R-1.4 A stack holds a ${kind}`)
    assertExists(tileId, `R-1.4 A stack holds a ${kind}`)
    stack.splice(stack.indexOf(tileId), 1)
    delete tileLandscapes[tileId]
    state.tileLandscapes[tileId] = kind
    state.spaces[spaceId].landscape = { tileId, amount }
    if (kind === 'orchard') state.supply.haversack.food -= amount
    if (kind === 'sulfur-mine') state.supply.haversack.sulfur -= amount
    if (kind === 'silver-mine') state.supply.shillings -= amount
    if (kind === 'archery-butt') state.supply.targets -= amount
}

/** R-4.1.2 The first marker rules; a different seat's marker is the serf. */
export function serfOn(
    state: HydratedFeudumGameState,
    spaceId: SpaceId,
    ruler: string,
    serf: string
): void {
    placeMarker(state, ruler, spaceId)
    placeMarker(state, serf, spaceId)
}

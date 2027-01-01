import { assertExists } from '@tabletop/common'
import { addPawn, firstEpochRegions, landscapeOn } from '@tabletop/feudum/testing'
import {
    collectTopTile,
    fillLandscape,
    Goods,
    MachineState,
    moveConcealedSeal,
    placeMarker,
    queueFollowUp,
    type ActionCardKind,
    type DiscFollowUp,
    type HydratedFeudumGameState,
    type ImmunityRole,
    type LandscapeKind,
    type SpaceId
} from '@tabletop/feudum'
import type { FeudumGameSession } from '$lib/model/session.svelte.js'
import { atPlayingCards, emptySpaces, giveGood, returnGoods, type TurnTable } from './turnTable.js'

export interface SeatTable extends TurnTable {
    readonly session: FeudumGameSession
}

type Arrange = (state: HydratedFeudumGameState, turn: TurnTable) => void

/** R-3.2 */
export async function seatedAtCards(
    cards: readonly ActionCardKind[],
    arrange?: Arrange,
    options: Parameters<typeof atPlayingCards>[1] = {}
): Promise<SeatTable> {
    const turn = await atPlayingCards(cards, options)
    turn.host.edit((state) => {
        arrange?.(state, turn)
    })
    return { ...turn, session: await turn.host.openSeat(turn.seat) }
}

/** R-4.10.2 From the haversack, keeping totals. */
export function fillBarrel(state: HydratedFeudumGameState, playerId: string, count: number): void {
    state.supply.haversack.sulfur -= count
    state.getPlayerState(playerId).barrel += count
}

/** R-4.3.3 With a seat that is not this one. */
export function noSulfurLeft(state: HydratedFeudumGameState, playerId: string): void {
    const other = state.players.find((player) => player.playerId !== playerId)
    assertExists(other, 'Another seat plays')
    other.goods.sulfur += state.supply.haversack.sulfur
    state.supply.haversack.sulfur = 0
}

/** R-4.3.3 The other goods are with a seat that is not this one. */
export function aloneLeft(
    state: HydratedFeudumGameState,
    playerId: string,
    alone: 'food' | 'sulfur'
): void {
    const other = state.players.find((player) => player.playerId !== playerId)
    assertExists(other, 'Another seat plays')
    for (const good of Goods.filter((one) => one !== alone)) {
        other.goods[good] += state.supply.haversack[good]
        state.supply.haversack[good] = 0
    }
}

/** R-1.1 */
export function holdFood(state: HydratedFeudumGameState, playerId: string, count: number): void {
    returnGoods(state, playerId)
    for (let index = 0; index < count; index += 1) {
        giveGood(state, playerId, 'food')
    }
}

/** R-3.14.2 */
export function sealMarker(
    state: HydratedFeudumGameState,
    spaceId: SpaceId,
    role: ImmunityRole
): void {
    moveConcealedSeal(state, { kind: 'pile' }, { kind: 'immunity', spaceId, role })
}

/** R-4.7, R-4.9.1, R-3.7.5 */
export async function atDisc(followUp: DiscFollowUp, arrange?: Arrange): Promise<SeatTable> {
    const turn = await atPlayingCards(['move', 'tax', 'guild'])
    turn.host.edit((state) => {
        arrange?.(state, turn)
        queueFollowUp(state, followUp)
        state.machineState = MachineState.PlacingDisc
        state.activePlayerIds = [turn.seat]
    })
    return { ...turn, session: await turn.host.openSeat(turn.seat) }
}

/** R-4.10, R-4.10-H4 `arrange` sets what it feeds, and with what. */
export async function atNourishing(arrange: Arrange): Promise<SeatTable> {
    const turn = await atPlayingCards(['move', 'tax', 'guild'])
    turn.host.edit((state) => {
        arrange(state, turn)
        state.flow.turn = undefined
        state.flow.nourish = { pending: [turn.seat] }
        state.machineState = MachineState.Nourishing
        state.activePlayerIds = [turn.seat]
    })
    return { ...turn, session: await turn.host.openSeat(turn.seat) }
}

/** R-4.10 */
export function atScarceNourishing(): Promise<SeatTable> {
    return atNourishing((state, { seat }) => {
        threePawns(state, seat)
        holdFood(state, seat, 1)
        fillBarrel(state, seat, 1)
    })
}

/** R-4.10-H4 The third seat watches. */
export async function atNourishingTogether(arrange: Arrange): Promise<SeatTable> {
    const turn = await atPlayingCards(['move', 'tax', 'guild'])
    turn.host.edit((state) => {
        arrange(state, turn)
        const pending = state.turnManager.turnOrder.filter(
            (playerId) => playerId === turn.seat || playerId === turn.other
        )
        state.flow.turn = undefined
        state.flow.nourish = { pending }
        state.machineState = MachineState.Nourishing
        state.activePlayerIds = [...pending]
    })
    return { ...turn, session: await turn.host.openSeat(turn.seat) }
}

/** R-4.1 */
export function threePawns(state: HydratedFeudumGameState, playerId: string): void {
    const onBoard = state.getPlayerState(playerId).pawns.filter((pawn) => pawn.spaceId)
    for (let count = onBoard.length; count < 3; count += 1) {
        addPawn(state, playerId, 'farmer', emptySpaces(state, 'town')[count])
    }
    state.recomputeRanks()
}

/** R-4.3.4, R-4.12.3 The first tiles off the stacks, or both of `kind`. */
export async function atCollecting(
    kind?: LandscapeKind,
    arrange?: Arrange
): Promise<SeatTable & { readonly spaces: readonly SpaceId[] }> {
    const turn = await atPlayingCards(['move', 'tax', 'guild'])
    const spaces: SpaceId[] = []
    turn.host.edit((state) => {
        const [first, second] = firstEpochRegions(state)
        const farms = emptySpaces(state, 'farm')
        for (const [index, region] of [first, second].entries()) {
            const spaceId = farms[index]
            placeMarker(state, turn.other, spaceId)
            placeMarker(state, turn.seat, spaceId)
            if (kind) {
                landscapeOn(state, spaceId, kind, 0)
            } else {
                const { id } = collectTopTile(state, turn.other, region).tile
                const ruler = state.getPlayerState(turn.other)
                ruler.regionTiles = ruler.regionTiles.filter((held) => held !== id)
                state.spaces[spaceId].landscape = { tileId: id, amount: 0 }
            }
            fillLandscape(state, spaceId)
            spaces.push(spaceId)
        }
        state.flow.turn = undefined
        arrange?.(state, turn)
        state.flow.landscapes = { pending: [turn.seat] }
        state.machineState = MachineState.CollectingLandscapes
        state.activePlayerIds = [turn.seat]
    })
    return { ...turn, spaces, session: await turn.host.openSeat(turn.seat) }
}

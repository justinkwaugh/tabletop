import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import { assertExists, Color, Hydratable, PlayerState, Visibility } from '@tabletop/common'
import { countItems, emptyStock, ITEMS, type SomeStock, Stock } from '../components/goods.js'
import { Link } from '../components/hexes.js'
import { RODS_PER_PLAYER, SCHEDULE_DAYS, STORED_TILE_DAYS } from '../components/setup.js'
import { TileId } from '../components/tiles.js'

export type CannesPlayerState = Type.Static<typeof CannesPlayerState>
export const CannesPlayerState = Type.Object({
    ...PlayerState.properties,
    // Movie tickets, in millions.
    score: Type.Integer({ minimum: 0 }),
    rods: Type.Array(Link, { maxItems: RODS_PER_PLAYER }),
    schedule: Stock,
    storedTile: Type.Optional(TileId),
    hand: Visibility.protect(Type.Array(TileId), { policy: Visibility.Policy.Owner }),
    handCount: Type.Integer({ minimum: 0 })
})

export const CannesProjectedPlayerState = Visibility.createProjectionSchema(CannesPlayerState)
export type CannesProjectedPlayerState = Type.Static<typeof CannesProjectedPlayerState>
const CannesProjectedPlayerStateValidator = Compile(CannesProjectedPlayerState)

export function newPlayerState(playerId: string, color: Color): CannesPlayerState {
    return {
        playerId,
        color,
        score: 0,
        rods: [],
        schedule: emptyStock(),
        hand: [],
        handCount: 0
    }
}

export class HydratedCannesPlayerState
    extends Hydratable<typeof CannesProjectedPlayerState>
    implements CannesProjectedPlayerState
{
    declare playerId: string
    declare color: Color
    declare score: number
    declare rods: Link[]
    declare schedule: Stock
    declare storedTile?: TileId
    declare hand?: TileId[]
    declare handCount: number

    constructor(data: CannesProjectedPlayerState) {
        super(data, CannesProjectedPlayerStateValidator)
    }

    knownHand(): TileId[] {
        assertExists(this.hand, `The hand of player ${this.playerId} is hidden`)
        return this.hand
    }

    holdsTile(tileId: TileId): boolean {
        return this.storedTile === tileId || this.knownHand().includes(tileId)
    }

    receive(tileIds: readonly TileId[]) {
        this.knownHand().push(...tileIds)
        this.handCount += tileIds.length
    }

    giveUpTile(tileId: TileId) {
        if (this.storedTile === tileId) {
            delete this.storedTile
            return
        }
        const hand = this.knownHand()
        hand.splice(hand.indexOf(tileId), 1)
        this.handCount -= 1
    }

    giveUpHand(): TileId[] {
        const tileIds = this.knownHand()
        this.hand = []
        this.handCount = 0
        return tileIds
    }

    goodsRoom(): number {
        return SCHEDULE_DAYS - (this.storedTile === undefined ? 0 : STORED_TILE_DAYS)
    }

    goodsOverRoom(): number {
        return Math.max(0, countItems(this.schedule) - this.goodsRoom())
    }

    hasRoomForTile(): boolean {
        return (
            this.storedTile === undefined &&
            countItems(this.schedule) <= SCHEDULE_DAYS - STORED_TILE_DAYS
        )
    }

    gain(items: SomeStock) {
        for (const item of ITEMS) this.schedule[item] += items[item] ?? 0
    }

    spend(items: SomeStock) {
        for (const item of ITEMS) this.schedule[item] -= items[item] ?? 0
    }

    rodsLeft(): number {
        return RODS_PER_PLAYER - this.rods.length
    }
}

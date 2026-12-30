import { Compile } from 'typebox/compile'
import * as Type from 'typebox'
import { DrawBag, HydratedDrawBag, Visibility } from '@tabletop/common'
import { TileId } from '../components/tiles.js'

// Which tiles lie in a pile is hidden from everybody; how many is public.
export type TilePile = Type.Static<typeof TilePile>
export const TilePile = DrawBag(TileId)

const TilePileProjection = Visibility.createProjectionSchema(TilePile)
const TilePileProjectionValidator = Compile(TilePileProjection)

export class HydratedTilePile
    extends HydratedDrawBag<TileId, typeof TilePileProjection>
    implements TilePile
{
    constructor(data: TilePile) {
        super(data, TilePileProjectionValidator)
    }

    add(tileIds: readonly TileId[]) {
        for (const tileId of tileIds) this.addItem(tileId)
    }
}

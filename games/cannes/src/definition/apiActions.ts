import type * as Type from 'typebox'
import { ActionType } from './actions.js'
import { DrawTiles } from '../actions/drawTiles.js'
import { LayTile } from '../actions/layTile.js'
import { StoreTile } from '../actions/storeTile.js'
import { PlaceRod } from '../actions/placeRod.js'
import { MoveRod } from '../actions/moveRod.js'
import { StartProducing } from '../actions/startProducing.js'
import { CollectGoods } from '../actions/collectGoods.js'
import { Make } from '../actions/make.js'
import { PlaceCigar } from '../actions/placeCigar.js'
import { TreatReviewer } from '../actions/treatReviewer.js'
import { ReleaseMovies } from '../actions/releaseMovies.js'
import { ShowPreRelease } from '../actions/showPreRelease.js'
import { MoveShip } from '../actions/moveShip.js'
import { EndTurn } from '../actions/endTurn.js'

export const CannesApiActions = {
    [ActionType.LayTile]: LayTile,
    [ActionType.StoreTile]: StoreTile,
    [ActionType.PlaceRod]: PlaceRod,
    [ActionType.MoveRod]: MoveRod,
    [ActionType.StartProducing]: StartProducing,
    [ActionType.Make]: Make,
    [ActionType.PlaceCigar]: PlaceCigar,
    [ActionType.TreatReviewer]: TreatReviewer,
    [ActionType.ReleaseMovies]: ReleaseMovies,
    [ActionType.ShowPreRelease]: ShowPreRelease,
    [ActionType.MoveShip]: MoveShip,
    [ActionType.EndTurn]: EndTurn
}

export const CannesActionSchemas = {
    ...CannesApiActions,
    [ActionType.DrawTiles]: DrawTiles,
    [ActionType.CollectGoods]: CollectGoods
} satisfies Record<ActionType, Type.TSchema>

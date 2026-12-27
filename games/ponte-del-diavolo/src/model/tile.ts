import * as Type from 'typebox'
import { Color } from '@tabletop/common'

// Light tiles are the printed game's pale wood, dark tiles its red.
export type TileColor = Type.Static<typeof TileColor>
export const TileColor = Type.Union([Type.Literal(Color.White), Type.Literal(Color.Red)])

export const LIGHT: TileColor = Color.White
export const DARK: TileColor = Color.Red

export function otherColor(color: TileColor): TileColor {
    return color === LIGHT ? DARK : LIGHT
}

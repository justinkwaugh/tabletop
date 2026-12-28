import type { ChoicePicture } from '@tabletop/common'
import { RANDOM_MAPS } from '@tabletop/roads-and-boats'
import { EXAMPLE_PLAYERS } from './examplePlayers.js'
import { MAPS } from './mapFiles.js'

// By the value of the map option. A random scenario has none: any of them may be drawn.
export const mapPictures: Record<string, ChoicePicture> = Object.fromEntries(
    [...MAPS].map(([map, url]) => [
        map,
        map in RANDOM_MAPS ? { url, examplePlayers: EXAMPLE_PLAYERS } : { url }
    ])
)

import * as Type from 'typebox'
import type { TitlePreferenceDefinition } from '@tabletop/common'

// The board's ground: the castle's flagstones, the riverlands at the Trident, the Red Keep's
// throne room, the Painted Table on Dragonstone, or Storm's End against Dragonstone.
export const BoardStyle = Type.Union([
    Type.Literal('castle'),
    Type.Literal('trident'),
    Type.Literal('throne'),
    Type.Literal('table'),
    Type.Literal('strongholds')
])
export type BoardStyle = Type.Static<typeof BoardStyle>

export const BOARD_STYLES: readonly BoardStyle[] = [
    'castle',
    'trident',
    'throne',
    'table',
    'strongholds'
]

export const KingsValleyPreferences = Type.Object(
    {
        showCoordinates: Type.Boolean(),
        flatBoard: Type.Boolean(),
        // Seen from the far side: the dark side's first row nearest.
        turned: Type.Boolean(),
        // The hex board stood up as a tall diamond, to show larger on a phone held upright.
        uprightHex: Type.Boolean(),
        boardStyle: BoardStyle
    },
    { additionalProperties: false }
)

export const KingsValleyPreferenceDefinition = {
    title: {
        schema: KingsValleyPreferences,
        defaults: {
            showCoordinates: false,
            flatBoard: false,
            turned: false,
            uprightHex: false,
            boardStyle: 'castle'
        },
        version: 1
    }
} satisfies TitlePreferenceDefinition<typeof KingsValleyPreferences>

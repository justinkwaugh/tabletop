import * as Type from 'typebox'
import type { TitlePreferenceDefinition } from '@tabletop/common'

export const BoardStyle = Type.Union([Type.Literal('trident'), Type.Literal('throne')])
export type BoardStyle = Type.Static<typeof BoardStyle>

export const BOARD_STYLES: readonly BoardStyle[] = ['trident', 'throne']

export const KingsValleyPreferences = Type.Object(
    {
        showCoordinates: Type.Boolean(),
        flatBoard: Type.Boolean(),
        turned: Type.Boolean(),
        uprightHex: Type.Boolean(),
        // The ground chosen for each shape of board, the Labyrinths' with the classic square board's.
        squareBoard: BoardStyle,
        hexBoard: BoardStyle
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
            squareBoard: 'throne',
            hexBoard: 'trident'
        },
        version: 1
    }
} satisfies TitlePreferenceDefinition<typeof KingsValleyPreferences>

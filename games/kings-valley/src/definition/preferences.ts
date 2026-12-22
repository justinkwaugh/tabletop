import * as Type from 'typebox'
import type { TitlePreferenceDefinition } from '@tabletop/common'

export const BoardStyle = Type.Union([Type.Literal('trident'), Type.Literal('throne')])
export type BoardStyle = Type.Static<typeof BoardStyle>

export const BOARD_STYLES: readonly BoardStyle[] = ['trident', 'throne']

export const KingsValleyPreferences = Type.Object(
    {
        showCoordinates: Type.Boolean(),
        topDownView: Type.Boolean(),
        turned: Type.Boolean(),
        uprightHex: Type.Boolean(),
        // The ground chosen for each kind of board: the classic 5×5, the Labyrinths' 7×7 and the hex.
        classicBoard: BoardStyle,
        labyrinthBoard: BoardStyle,
        hexBoard: BoardStyle
    },
    { additionalProperties: false }
)

export const KingsValleyPreferenceDefinition = {
    title: {
        schema: KingsValleyPreferences,
        defaults: {
            showCoordinates: false,
            topDownView: false,
            turned: false,
            uprightHex: false,
            classicBoard: 'trident',
            labyrinthBoard: 'throne',
            hexBoard: 'trident'
        },
        version: 2,
        // Version 1 kept the top-down view as `flatBoard`.
        migrations: {
            1: ({ flatBoard, ...values }) =>
                flatBoard === undefined ? values : { ...values, topDownView: flatBoard }
        }
    }
} satisfies TitlePreferenceDefinition<typeof KingsValleyPreferences>

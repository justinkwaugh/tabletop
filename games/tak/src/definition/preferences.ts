import * as Type from 'typebox'
import type { TitlePreferenceDefinition } from '@tabletop/common'

export const TakPreferences = Type.Object(
    {
        topDownView: Type.Boolean(),
        showCoordinates: Type.Boolean(),
        // Quarter turns anticlockwise seen from above, and the board turned a further eighth.
        turns: Type.Integer({ minimum: 0, maximum: 3 }),
        diagonal: Type.Boolean(),
        shapedPieces: Type.Boolean(),
        // Stones on the points where the lines cross, on a board a square smaller.
        onPoints: Type.Boolean()
    },
    { additionalProperties: false }
)

export const TakPreferenceDefinition = {
    title: {
        schema: TakPreferences,
        defaults: {
            topDownView: false,
            showCoordinates: true,
            turns: 0,
            diagonal: false,
            shapedPieces: false,
            onPoints: false
        },
        version: 2,
        // Version 1 kept the top-down view as `flatBoard`.
        migrations: {
            1: ({ flatBoard, ...values }) =>
                flatBoard === undefined ? values : { ...values, topDownView: flatBoard }
        }
    }
} satisfies TitlePreferenceDefinition<typeof TakPreferences>

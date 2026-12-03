import * as Type from 'typebox'
import type { TitlePreferenceDefinition } from '@tabletop/common'

export const TakPreferences = Type.Object(
    {
        flatBoard: Type.Boolean(),
        showCoordinates: Type.Boolean(),
        // Quarter turns anticlockwise seen from above, and the board turned a further eighth.
        turns: Type.Integer({ minimum: 0, maximum: 3 }),
        diagonal: Type.Boolean(),
        shrinkStacks: Type.Boolean(),
        shapedPieces: Type.Boolean()
    },
    { additionalProperties: false }
)

export const TakPreferenceDefinition = {
    title: {
        schema: TakPreferences,
        defaults: {
            flatBoard: false,
            showCoordinates: true,
            turns: 0,
            diagonal: false,
            shrinkStacks: false,
            shapedPieces: false
        },
        version: 1
    }
} satisfies TitlePreferenceDefinition<typeof TakPreferences>

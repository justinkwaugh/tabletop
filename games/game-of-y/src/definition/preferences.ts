import * as Type from 'typebox'
import type { TitlePreferenceDefinition } from '@tabletop/common'

export const YPreferences = Type.Object(
    {
        showCoordinates: Type.Boolean(),
        looseStones: Type.Boolean(),
        topDownView: Type.Boolean(),
        hexCells: Type.Boolean()
    },
    { additionalProperties: false }
)

export const YPreferenceDefinition = {
    title: {
        schema: YPreferences,
        defaults: {
            showCoordinates: true,
            looseStones: false,
            topDownView: true,
            hexCells: true
        },
        version: 2,
        // Version 1 kept the top-down view as `flatBoard`.
        migrations: {
            1: ({ flatBoard, ...values }) =>
                flatBoard === undefined ? values : { ...values, topDownView: flatBoard }
        }
    }
} satisfies TitlePreferenceDefinition<typeof YPreferences>

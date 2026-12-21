import * as Type from 'typebox'
import type { TitlePreferenceDefinition } from '@tabletop/common'

export const PontePreferences = Type.Object(
    {
        showCoordinates: Type.Boolean(),
        // The board seen straight down rather than from the near side of the table.
        topDownView: Type.Boolean(),
        // Quarter turns clockwise seen from above: each side of the table in turn.
        turns: Type.Integer({ minimum: 0, maximum: 3 })
    },
    { additionalProperties: false }
)

export const PontePreferenceDefinition = {
    title: {
        schema: PontePreferences,
        defaults: {
            showCoordinates: true,
            topDownView: false,
            turns: 0
        },
        version: 2,
        // Version 1 kept the top-down view as `flat`.
        migrations: {
            1: ({ flat, ...values }) =>
                flat === undefined ? values : { ...values, topDownView: flat }
        }
    }
} satisfies TitlePreferenceDefinition<typeof PontePreferences>

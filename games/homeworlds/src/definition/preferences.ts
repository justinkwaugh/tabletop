import * as Type from 'typebox'
import type { TitlePreferenceDefinition } from '@tabletop/common'

export const HomeworldsPreferences = Type.Object(
    {
        topDownView: Type.Boolean(),
        wideMap: Type.Boolean(),
        turned: Type.Boolean()
    },
    { additionalProperties: false }
)

export const HomeworldsPreferenceDefinition = {
    title: {
        schema: HomeworldsPreferences,
        defaults: {
            topDownView: false,
            wideMap: false,
            turned: false
        },
        version: 2,
        // Version 1 kept the top-down view as `flatBoard`.
        migrations: {
            1: ({ flatBoard, ...values }) =>
                flatBoard === undefined ? values : { ...values, topDownView: flatBoard }
        }
    }
} satisfies TitlePreferenceDefinition<typeof HomeworldsPreferences>

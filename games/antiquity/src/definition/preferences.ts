import * as Type from 'typebox'
import type { TitlePreferenceDefinition } from '@tabletop/common'

export const AntiquityPreferences = Type.Object(
    {
        mapStyle: Type.Union([Type.Literal('painted'), Type.Literal('plain')])
    },
    { additionalProperties: false }
)

export const AntiquityPreferenceDefinition = {
    title: {
        schema: AntiquityPreferences,
        defaults: { mapStyle: 'painted' },
        version: 1
    }
} satisfies TitlePreferenceDefinition<typeof AntiquityPreferences>

import * as Type from 'typebox'
import type { TitlePreferenceDefinition } from '@tabletop/common'

export const FoodChainPreferences = Type.Object(
    {
        dinnerNoteFolded: Type.Boolean()
    },
    { additionalProperties: false }
)

export const FoodChainPreferenceDefinition = {
    title: {
        schema: FoodChainPreferences,
        defaults: {
            dinnerNoteFolded: false
        },
        version: 1
    }
} satisfies TitlePreferenceDefinition<typeof FoodChainPreferences>

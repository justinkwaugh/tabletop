import * as Type from 'typebox'
import type { TitlePreferenceDefinition } from '@tabletop/common'
import { TABLE_VIEW_DEFAULTS, TABLE_VIEW_PREFERENCES } from '@tabletop/card-territory'

// The view of the table each player picks for themselves: the shared card-territory settings, and
// Zark City's own.
// The deck's cards are square, so the board starts with them square.
export const ZarkCityPreferences = Type.Object(
    {
        ...TABLE_VIEW_PREFERENCES,
        // Whether the power blocks opponents hold two cards of are marked.
        nearWins: Type.Boolean()
    },
    { additionalProperties: false }
)

export const ZarkCityPreferenceDefinition = {
    title: {
        schema: ZarkCityPreferences,
        defaults: { ...TABLE_VIEW_DEFAULTS, squareCards: true, nearWins: false },
        version: 1
    }
} satisfies TitlePreferenceDefinition<typeof ZarkCityPreferences>

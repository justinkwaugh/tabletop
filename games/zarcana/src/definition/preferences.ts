import * as Type from 'typebox'
import type { TitlePreferenceDefinition } from '@tabletop/common'
import {
    coinSizePreference,
    MINION_DEFAULTS,
    ONE_COIN_SIZE_MAX,
    MINION_PREFERENCES,
    TABLE_VIEW_DEFAULTS,
    TABLE_VIEW_PREFERENCES,
    TAROT_VIEW_DEFAULTS,
    TAROT_VIEW_PREFERENCES
} from '@tabletop/card-territory'

export { COIN_SIZE_RANGE } from '@tabletop/card-territory'

// The view of the table and its tarot cards each player picks for themselves, and how they choose
// the minion using a power: the shared card-territory settings.
export const ZarcanaPreferences = Type.Object(
    {
        ...TABLE_VIEW_PREFERENCES,
        ...TAROT_VIEW_PREFERENCES,
        ...MINION_PREFERENCES,
        // One coin on each card, so it may be drawn larger than where cards have several.
        coinSize: coinSizePreference(ONE_COIN_SIZE_MAX)
    },
    { additionalProperties: false }
)

export const ZarcanaPreferenceDefinition = {
    title: {
        schema: ZarcanaPreferences,
        defaults: { ...TABLE_VIEW_DEFAULTS, ...TAROT_VIEW_DEFAULTS, ...MINION_DEFAULTS },
        version: 1
    }
} satisfies TitlePreferenceDefinition<typeof ZarcanaPreferences>

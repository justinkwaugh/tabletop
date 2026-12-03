import * as Type from 'typebox'
import type { TitlePreferenceDefinition } from '@tabletop/common'

/** The board's ground: the drawn atlas of Kansas, or the classic hatched surround and flat land. */
export const BoardLookPreference = Type.Union([Type.Literal('atlas'), Type.Literal('classic')])
export type BoardLookPreference = Type.Static<typeof BoardLookPreference>

export const BOARD_LOOKS: readonly BoardLookPreference[] = ['atlas', 'classic']

/** The look every account starts on until the player picks the other one: classic. */
export const DEFAULT_BOARD_LOOK: BoardLookPreference = 'classic'

export const PrairiePreferences = Type.Object(
    { boardLook: BoardLookPreference },
    { additionalProperties: false }
)

export const PrairiePreferenceDefinition = {
    title: {
        schema: PrairiePreferences,
        defaults: { boardLook: DEFAULT_BOARD_LOOK },
        version: 1
    }
} satisfies TitlePreferenceDefinition<typeof PrairiePreferences>

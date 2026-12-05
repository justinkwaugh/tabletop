import * as Type from 'typebox'
import type { TitlePreferenceDefinition } from '@tabletop/common'

/** The board's ground: the terrain atlas, or the hatched sea and cream land (the default). */
export const BoardLookPreference = Type.Union([Type.Literal('atlas'), Type.Literal('classic')])
export type BoardLookPreference = Type.Static<typeof BoardLookPreference>

export const BOARD_LOOKS: readonly BoardLookPreference[] = ['atlas', 'classic']

export const DEFAULT_BOARD_LOOK: BoardLookPreference = 'classic'

export const RideTheRailsPreferences = Type.Object(
    { boardLook: BoardLookPreference },
    { additionalProperties: false }
)

export const RideTheRailsPreferenceDefinition = {
    title: {
        schema: RideTheRailsPreferences,
        defaults: { boardLook: DEFAULT_BOARD_LOOK },
        version: 1
    }
} satisfies TitlePreferenceDefinition<typeof RideTheRailsPreferences>

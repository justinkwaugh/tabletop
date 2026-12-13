import * as Type from 'typebox'
import type { TitlePreferenceDefinition } from '@tabletop/common'

export const AmazonsPreferences = Type.Object(
    {
        showCoordinates: Type.Boolean(),
        flatBoard: Type.Boolean(),
        quarterTurns: Type.Integer({ minimum: 0, maximum: 3 }),
        showTerritory: Type.Boolean(),
        showRoom: Type.Boolean(),
        redDust: Type.Boolean()
    },
    { additionalProperties: false }
)

export const AmazonsPreferenceDefinition = {
    title: {
        schema: AmazonsPreferences,
        defaults: {
            showCoordinates: true,
            flatBoard: false,
            quarterTurns: 0,
            showTerritory: true,
            showRoom: true,
            redDust: false
        },
        version: 1
    }
} satisfies TitlePreferenceDefinition<typeof AmazonsPreferences>

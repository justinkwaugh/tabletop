import * as Type from 'typebox'
import type { TitlePreferenceDefinition } from '@tabletop/common'

// Quarter turns clockwise.
const BoardTurns = Type.Union([Type.Literal(0), Type.Literal(1), Type.Literal(2), Type.Literal(3)])

// The board is turned one way where the space for it is wide and another where it is tall, as on a
// phone held upright, so turning it on one screen leaves the other as it was.
export const MexicaPreferences = Type.Object(
    {
        flatBoard: Type.Boolean(),
        wideTurns: BoardTurns,
        tallTurns: BoardTurns,
        moveCosts: Type.Boolean()
    },
    { additionalProperties: false }
)

export const MexicaPreferenceDefinition = {
    title: {
        schema: MexicaPreferences,
        defaults: {
            flatBoard: false,
            wideTurns: 0,
            tallTurns: 1,
            moveCosts: false
        },
        version: 1
    }
} satisfies TitlePreferenceDefinition<typeof MexicaPreferences>

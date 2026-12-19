import * as Type from 'typebox'

// What happened after the action ended a turn: the players whose turns passed because they had
// no move, in order. Light passing leaves dark one last turn; dark passing ends the game.
export const TurnOutcome = {
    passedPlayerIds: Type.Optional(Type.Array(Type.String(), { maxItems: 2 }))
}

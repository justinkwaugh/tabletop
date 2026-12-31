import type * as Type from 'typebox'
import { ActionType } from './actions.js'
import { Bid } from '../actions/bid.js'
import { RevealBids } from '../actions/revealBids.js'
import { PlaceStarter } from '../actions/placeStarter.js'
import { DrawCard } from '../actions/drawCard.js'
import { DrawMore } from '../actions/drawMore.js'
import { Grow } from '../actions/grow.js'
import { Spawn } from '../actions/spawn.js'
import { Build } from '../actions/build.js'
import { Move } from '../actions/move.js'
import { Attack } from '../actions/attack.js'
import { Fly } from '../actions/fly.js'
import { Hatch } from '../actions/hatch.js'
import { Discard } from '../actions/discard.js'

export const ZarkCityActionSchemas = {
    [ActionType.Bid]: Bid,
    [ActionType.RevealBids]: RevealBids,
    [ActionType.PlaceStarter]: PlaceStarter,
    [ActionType.DrawCard]: DrawCard,
    [ActionType.DrawMore]: DrawMore,
    [ActionType.Grow]: Grow,
    [ActionType.Spawn]: Spawn,
    [ActionType.Build]: Build,
    [ActionType.Move]: Move,
    [ActionType.Attack]: Attack,
    [ActionType.Fly]: Fly,
    [ActionType.Hatch]: Hatch,
    [ActionType.Discard]: Discard
} satisfies Record<ActionType, Type.TSchema>

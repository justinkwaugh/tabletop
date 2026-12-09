import * as Type from 'typebox'
import { RailroadId } from '../components/railroads.js'

export type RailroadState = Type.Static<typeof RailroadState>
export const RailroadState = Type.Object({
    id: Type.Enum(RailroadId),
    treasury: Type.Integer({ minimum: 0 }),
    // The shares sold, as how many each holder has, keyed by player ID.
    shares: Type.Record(Type.String(), Type.Integer({ minimum: 1 })),
    track: Type.Array(Type.String())
})

import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import { HydratableAction, assert, type GameAction } from '@tabletop/common'
import { ActionType } from '../definition/actions.js'
import type { HydratedCannesGameState } from '../model/gameState.js'
import { PlayerAction } from './playerAction.js'
import { MovieCounts } from '../components/goods.js'

export type Release = Type.Static<typeof Release>
export const Release = Type.Object({
    before: MovieCounts,
    after: MovieCounts,
    profit: Type.Integer()
})

export type ReleaseMovies = Type.Static<typeof ReleaseMovies>
export const ReleaseMovies = Type.Evaluate(
    Type.Intersect([
        PlayerAction,
        Type.Object({
            type: Type.Literal(ActionType.ReleaseMovies),
            movies: MovieCounts,
            metadata: Type.Optional(Release)
        })
    ])
)

const ReleaseMoviesValidator = Compile(ReleaseMovies)

export function isReleaseMovies(action?: GameAction): action is ReleaseMovies {
    return action?.type === ActionType.ReleaseMovies
}

export class HydratedReleaseMovies
    extends HydratableAction<typeof ReleaseMovies>
    implements ReleaseMovies
{
    declare type: ActionType.ReleaseMovies
    declare playerId: string
    declare movies: MovieCounts
    declare metadata?: Release

    constructor(data: ReleaseMovies) {
        super(data, ReleaseMoviesValidator)
    }

    apply(state: HydratedCannesGameState) {
        assert(state.canReleaseMovies(this.playerId, this.movies), 'The movies cannot be released')
        const before = { ...state.popularity }
        const profit = state.releaseMovies(this.playerId, this.movies)
        this.metadata = { before, after: { ...state.popularity }, profit }
    }
}

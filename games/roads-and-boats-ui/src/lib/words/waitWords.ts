import {
    PHASES,
    phaseRank,
    type Holders,
    type HydratedRoadsAndBoatsGameState,
    type Phase
} from '@tabletop/roads-and-boats'
import { PHASE_VERBS } from './landWords.js'

export type Reason = { readonly playerIds: readonly string[]; readonly words: string }

// What the player wants to do, as what others could still do first.
export type Aim = 'here' | 'there' | 'school' | 'exchange'

export type Obstacle = {
    readonly aim: Aim
    readonly holders: Holders
    readonly producers?: readonly string[]
}

const FIRST: Record<Exclude<Aim, 'exchange'>, string> = {
    here: 'could come here',
    there: 'could come there',
    school: 'could build this school'
}

// Why a player has to wait, one reason for all the players it is true of.
export function reasonsToWait(
    state: HydratedRoadsAndBoatsGameState,
    playerId: string,
    obstacles: readonly Obstacle[]
): Reason[] {
    const ahead = obstacles.flatMap(({ holders }) => holders.ahead)
    const undecided = new Set(obstacles.flatMap(({ holders }) => holders.undecided))
    const canAsk = 'can still ask for a new order of play.'
    return [
        ...obstacles.flatMap((obstacle) => reasonsOf(state, playerId, obstacle)),
        ...reason(
            [...undecided].filter((id) => !ahead.includes(id)),
            canAsk
        )
    ]
}

function reason(playerIds: readonly string[], one: string, many: string = one): Reason[] {
    return playerIds.length > 0 ? [{ playerIds, words: playerIds.length > 1 ? many : one }] : []
}

function reasonsOf(
    state: HydratedRoadsAndBoatsGameState,
    playerId: string,
    { aim, holders, producers = [] }: Obstacle
): Reason[] {
    const others = holders.ahead.filter((id) => id !== playerId)
    if (aim === 'exchange') return reason(others, 'has to finish first.', 'have to finish first.')
    const { phase } = state.getPlayerState(playerId)
    const place = state.position(playerId)
    const inPhase = (one: Phase) => others.filter((id) => state.getPlayerState(id).phase === one)
    const earlier = PHASES.slice(0, phaseRank(phase)).flatMap((one) => {
        const words = `still ${PHASE_VERBS[one]} and ${FIRST[aim]}.`
        return reason(inPhase(one), `is ${words}`, `are ${words}`)
    })
    const [first, owners] = [true, false].map((isFirst) =>
        inPhase(phase).filter((id) => state.position(id) < place === isFirst)
    )
    const where = aim === 'there' ? 'there' : 'here'
    return [
        ...earlier,
        ...reason(
            first,
            `plays before you and ${FIRST[aim]}.`,
            `play before you and ${FIRST[aim]}.`
        ),
        ...reason(
            owners,
            `has to say first whether the manager works ${where}.`,
            `have to say first whether their managers work ${where}.`
        ),
        ...reason(
            producers.filter((id) => !others.includes(id)),
            `is still producing ${where}.`,
            `are still producing ${where}.`
        )
    ]
}

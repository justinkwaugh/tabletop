import type { GameAction } from '@tabletop/common'
import {
    type Character,
    type CombatRecord,
    isAnswerStarve,
    isMigrate,
    isMove,
    isNourish,
    isNourishPawns,
    isStarveThePeople,
    type FedPawns,
    type MonsterId,
    type SpaceId
} from '@tabletop/feudum'
import { combatOf } from './fightRow.js'

export type GonePiece =
    | { readonly kind: 'pawn'; readonly playerId: string; readonly character: Character }
    | { readonly kind: 'monster'; readonly playerId: string; readonly monster: MonsterId }
    | { readonly kind: 'marker'; readonly playerId: string }

interface Gone {
    readonly spaceId: SpaceId
    readonly piece: GonePiece
}

export interface SpaceMark {
    readonly spaceId: SpaceId
    readonly seat?: string
    readonly gone: readonly GonePiece[]
}

export interface StepArrow {
    readonly from: SpaceId
    readonly to: SpaceId
}

export interface StepMarks {
    readonly seat?: string
    readonly spaces: readonly SpaceMark[]
    readonly arrows: readonly StepArrow[]
}

const marker = (spaceId: SpaceId, playerId: string): Gone => ({
    spaceId,
    piece: { kind: 'marker', playerId }
})

type PawnLeft = Pick<FedPawns['returned'][number]['left'], 'spaceId' | 'character'>

const pawn = (playerId: string, { spaceId, character }: PawnLeft): Gone => ({
    spaceId,
    piece: { kind: 'pawn', playerId, character }
})

function beaten({ conquered, defenderId, spaceId }: CombatRecord): readonly Gone[] {
    if (!conquered) {
        return []
    }
    switch (conquered.kind) {
        case 'pawn':
            return [pawn(defenderId, { spaceId, character: conquered.character })]
        case 'monster': {
            const { monsterId: monster } = conquered
            return [{ spaceId, piece: { kind: 'monster', playerId: defenderId, monster } }]
        }
        case 'feudum':
            return conquered.markersHome.flatMap(({ playerId, count }) =>
                Array.from({ length: count }, () => marker(spaceId, playerId))
            )
    }
}

const unfed = (playerId: string, returned: FedPawns['returned']): readonly Gone[] =>
    returned.map(({ left }) => pawn(playerId, left))

function goneIn(action: GameAction): readonly Gone[] {
    if (isMigrate(action)) {
        const left = action.metadata?.left
        return left ? [pawn(action.playerId, left)] : []
    }
    const combat = combatOf(action)
    if (combat) {
        return beaten(combat)
    }
    if (isStarveThePeople(action)) {
        return action.metadata?.starved ? [marker(action.spaceId, action.targetPlayerId)] : []
    }
    if (isAnswerStarve(action)) {
        const { metadata, playerId } = action
        return metadata?.starved ? [marker(metadata.spaceId, playerId)] : []
    }
    if (isNourish(action)) {
        return unfed(action.playerId, action.metadata?.returned ?? [])
    }
    if (isNourishPawns(action)) {
        return (action.metadata?.fed ?? []).flatMap(({ playerId, returned }) =>
            unfed(playerId, returned)
        )
    }
    return []
}

/** R-3.7 */
function arrowsIn(action: GameAction): readonly StepArrow[] {
    if (!isMove(action) || !action.metadata) {
        return []
    }
    const { steps, godspeed, metadata } = action
    return [
        ...steps.map(({ to }, at) => ({ from: metadata.steps.at(at)?.from, to })),
        ...(godspeed ? [{ from: metadata.godspeed?.from, to: godspeed.to }] : [])
    ].flatMap(({ from, to }) => (from ? [{ from, to }] : []))
}

function onlySeat(gone: readonly GonePiece[]): string | undefined {
    const [first, ...others] = new Set(gone.map(({ playerId }) => playerId))
    return others.length === 0 ? first : undefined
}

/**
 * docs/hidden-information.md: `spaces` are those told to who looks, so no mark tells more than
 * that.
 */
export function stepMarks(
    actions: readonly GameAction[],
    spaces: readonly SpaceId[],
    seat?: string
): StepMarks {
    const left = actions.flatMap(goneIn)
    return {
        ...(seat ? { seat } : {}),
        spaces: spaces.map((spaceId) => {
            const gone = left.flatMap((one) => (one.spaceId === spaceId ? [one.piece] : []))
            const colour = seat ?? onlySeat(gone)
            return { spaceId, ...(colour ? { seat: colour } : {}), gone }
        }),
        arrows: actions.flatMap(arrowsIn)
    }
}

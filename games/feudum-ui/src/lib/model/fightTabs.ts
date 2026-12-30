import {
    feudumGuildOf,
    GuildById,
    locationKindOf,
    markerImmune,
    markerPlayerId,
    Monsters,
    Spaces,
    specialOffered,
    StarveRoles,
    strengthOf,
    type CombatTarget,
    type ConquerOffer,
    type HydratedFeudumGameState,
    type SpaceId
} from '@tabletop/feudum'
import {
    combatTarget,
    markerTarget,
    type BoardTarget,
    type ChipArt,
    type ChipNote
} from './boardOffer.js'
import type { FightArt } from './fightTally.js'

/** R-3.13.1 */
export type Foe = Pick<ConquerOffer, 'spaceId' | 'target' | 'defenderId' | 'strength'>

export interface TargetTab {
    readonly target: BoardTarget
    readonly note: ChipNote
    readonly dashed?: true
}

function pieceOf(state: HydratedFeudumGameState, { spaceId, target, defenderId }: Foe): FightArt {
    switch (target.kind) {
        case 'pawn': {
            const pawn = state.getPlayerState(target.playerId).pawns.find(({ n }) => n === target.n)
            const character = pawn?.character
            return {
                kind: 'pawn',
                playerId: target.playerId,
                ...(character ? { character } : {})
            }
        }
        case 'monster': {
            return { kind: 'monster', monster: target.monsterId, playerId: defenderId }
        }
        case 'feudum': {
            const guild = feudumGuildOf(state.spaces[spaceId].location)
            return { kind: 'feudum', ...(guild ? { guild } : {}) }
        }
    }
}

function nameOfPiece(piece: FightArt, owner: string): string {
    switch (piece.kind) {
        case 'pawn': {
            const { character } = piece
            return `${owner}'s ${character ? GuildById[character].name.toLowerCase() : 'pawn'}`
        }
        case 'monster': {
            return `${owner}'s ${piece.monster.replace('-', ' ')}`
        }
        default: {
            return `${owner}'s feudum`
        }
    }
}

/** R-3.13.1 */
export function conquerTabs(
    state: HydratedFeudumGameState,
    foes: readonly Foe[],
    nameOf: (playerId: string) => string
): readonly TargetTab[] {
    const several = foes.length > 1
    return foes.map((foe): TargetTab => {
        const { defenderId, strength } = foe
        const { attack, defence } = strength
        const piece = pieceOf(state, foe)
        const named = several ? ` ${nameOfPiece(piece, nameOf(defenderId))}` : ''
        return {
            target: combatTarget(foe),
            note: {
                kind: 'threat',
                label: `Conquer${named}: attack ${attack.total} against defence ${defence.total}`,
                art: [
                    ...(several ? [{ kind: 'target', piece } as const] : []),
                    { kind: 'seatDisc', count: attack.total },
                    { kind: 'swords' },
                    { kind: 'shield', playerId: defenderId, count: defence.total }
                ],
                tab: true
            }
        }
    })
}

/** R-3.13.2 */
export const StarveArt: readonly ChipArt[] = [
    { kind: 'pawn', character: 'noble' },
    { kind: 'starved' }
]

/** R-3.13.2 */
export const StarveTab: ChipNote = {
    kind: 'threat',
    label: 'Starve the People',
    art: StarveArt,
    tab: true
}

function standsOn(state: HydratedFeudumGameState, playerId: string, spaceId: SpaceId): boolean {
    return (
        state.getPlayerState(playerId).pawns.some((pawn) => pawn.spaceId === spaceId) ||
        Monsters.some(({ monster }) => {
            const held = state.monsters[monster]
            return held.playerId === playerId && held.spaceId === spaceId
        })
    )
}

function foesOn(
    state: HydratedFeudumGameState,
    attackerId: string,
    spaceId: SpaceId
): { target: CombatTarget; defenderId: string }[] {
    const { location, ruler } = state.spaces[spaceId]
    const pawns = state.players
        .filter(({ playerId }) => playerId !== attackerId)
        .flatMap(({ playerId, pawns }) =>
            pawns
                .filter((pawn) => pawn.spaceId === spaceId)
                .map(({ n }) => ({
                    target: { kind: 'pawn', playerId, n } as const,
                    defenderId: playerId
                }))
        )
    const monsters = Monsters.flatMap(({ monster }) => {
        const { playerId, spaceId: at } = state.monsters[monster]
        return playerId && playerId !== attackerId && at === spaceId
            ? [{ target: { kind: 'monster', monsterId: monster } as const, defenderId: playerId }]
            : []
    })
    const feudum =
        locationKindOf(location) === 'feudum' && ruler && ruler.playerId !== attackerId
            ? [{ target: { kind: 'feudum' } as const, defenderId: ruler.playerId }]
            : []
    return [...pawns, ...monsters, ...feudum]
}

/**
 * R-3.13.1, R-3.13.2 Read from the State alone, so the fight's tally finds the same place once the
 * card is sent and no target is offered any more.
 */
export function standingTabs(
    state: HydratedFeudumGameState,
    attackerId: string
): readonly TargetTab[] {
    const foes = Spaces.filter(({ id }) => standsOn(state, attackerId, id)).flatMap(({ id }) =>
        foesOn(state, attackerId, id).map((foe): Foe => ({
            ...foe,
            spaceId: id,
            strength: strengthOf(
                state,
                attackerId,
                { ...foe, spaceId: id, defendFlipped: false },
                0,
                0
            )
        }))
    )
    const starves = Spaces.flatMap(({ id }) =>
        StarveRoles.flatMap((role): TargetTab[] => {
            const space = state.spaces[id]
            const owner = markerPlayerId(space, role)
            return owner &&
                owner !== attackerId &&
                !markerImmune(space, role) &&
                specialOffered(state, attackerId, 'conquer', id)
                ? [{ target: markerTarget(id, owner, role), note: StarveTab, dashed: true }]
                : []
        })
    )
    return [...conquerTabs(state, foes, (playerId) => playerId), ...starves]
}

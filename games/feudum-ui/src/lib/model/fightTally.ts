import {
    feudumGuildOf,
    GuildById,
    Mandates,
    strengthOf,
    sum,
    writRegistry,
    type Character,
    type CombatStrength,
    type FlowState,
    type Good,
    type GuildId,
    type HydratedFeudumGameState,
    type MandateAlternativeId,
    type MonsterId,
    type SpaceId,
    type WritId
} from '@tabletop/feudum'
import { combatTarget, piecesOf, type BoardTarget } from './boardOffer.js'

/** R-4.4.2 */
export type WeaponKind = 'sword' | 'longsword' | 'bow' | 'crossbow'

const WeaponKinds: readonly WeaponKind[] = ['sword', 'longsword', 'bow', 'crossbow']

/** R-4.8.2 */
export type FightArt =
    /** A pawn with no character is drawn plain: the logic counts it all the same. */
    | { readonly kind: 'pawn'; readonly playerId: string; readonly character?: Character }
    | { readonly kind: 'monster'; readonly monster: MonsterId; readonly playerId: string }
    /** R-4.1.2 */
    | { readonly kind: 'marker'; readonly playerId: string }
    /** R-4.8.2 */
    | { readonly kind: 'feudum'; readonly guild?: GuildId }
    | { readonly kind: 'saltpeter' }
    | {
          readonly kind: 'weapon'
          readonly weapon: WeaponKind
          /** R-4.4.2 What its alternative turns in. */
          readonly turnedIn: readonly Good[]
      }
    /** R-3.14.1 */
    | { readonly kind: 'defend'; readonly playerId: string }

export interface FightEntry {
    readonly art: FightArt
    readonly value: number
    readonly label: string
}

/** R-4.8.2 */
export interface FightTally {
    readonly spaceId: SpaceId
    readonly target: BoardTarget
    readonly attackerId: string
    readonly defenderId: string
    readonly attack: readonly FightEntry[]
    readonly defence: readonly FightEntry[]
    readonly strength: CombatStrength
}

/** R-4.4-H1 */
export interface WeaponPlayed {
    readonly writId: WritId
    readonly alternative: MandateAlternativeId
}

/** R-4.8.2 */
export interface FightExtras {
    readonly saltpeter: number
    readonly weapons: readonly WeaponPlayed[]
}

export const NoExtras: FightExtras = { saltpeter: 0, weapons: [] }

type Combat = Readonly<NonNullable<FlowState['combat']>>

/** R-4.4.2 "sword / longsword", A then B. */
export function weaponOf(writId: WritId, alternative: MandateAlternativeId): WeaponKind {
    const mandate = Mandates.find(({ id }) => id === writId)
    if (mandate?.kind !== 'turn-in') {
        throw new Error(`R-4.4.2 ${writId} is a weapon mandate`)
    }
    const index = mandate.alternatives.findIndex(({ id }) => id === alternative)
    const named = mandate.picture.split(' / ')[index]
    const weapon = WeaponKinds.find((kind) => kind === named)
    if (!weapon) {
        throw new Error(`R-4.4.2 ${writId} pictures a weapon for ${alternative}`)
    }
    return weapon
}

function weaponEntries(weapons: readonly WeaponPlayed[]): FightEntry[] {
    return weapons.map(({ writId, alternative }) => {
        const bonus = writRegistry.weaponBonus(writId, alternative)
        if (!bonus) {
            throw new Error(`R-4.8.2 ${writId} adds ${alternative} in an attack`)
        }
        const weapon = weaponOf(writId, alternative)
        const turnedIn = bonus.turnedIn.length > 0 ? ` and ${bonus.turnedIn.join(', ')}` : ''
        return {
            art: { kind: 'weapon', weapon, turnedIn: bonus.turnedIn },
            value: bonus.attack,
            label: `${weapon}${turnedIn} +${bonus.attack}`
        }
    })
}

function sideEntries(
    state: HydratedFeudumGameState,
    playerId: string,
    spaceId: SpaceId,
    side: 'attack' | 'defence',
    nameOf: (playerId: string) => string
): FightEntry[] {
    const pawnValue = side === 'attack' ? 1 : 2
    const { pawns, monsters } = piecesOf(state, playerId, spaceId)
    return [
        ...pawns.map(({ character }): FightEntry => ({
            art: { kind: 'pawn', playerId, ...(character ? { character } : {}) },
            value: pawnValue,
            label: `${nameOf(playerId)}'s ${character ? GuildById[character].name.toLowerCase() : 'pawn'} +${pawnValue}`
        })),
        ...monsters.map((row): FightEntry => {
            const value = side === 'attack' ? row.attack : row.defence
            return {
                art: { kind: 'monster', monster: row.monster, playerId },
                value,
                label: `${nameOf(playerId)}'s ${row.monster.replace('-', ' ')} +${value}`
            }
        })
    ]
}

/** R-4.8.2 Only what has been played shows. */
export function fightTallyOf(
    state: HydratedFeudumGameState,
    attackerId: string,
    combat: Combat,
    extras: FightExtras,
    nameOf: (playerId: string) => string
): FightTally {
    const { spaceId, defenderId, target, defendFlipped } = combat
    const space = state.spaces[spaceId]
    const onFeudum = target.kind === 'feudum'
    const weapons = weaponEntries(extras.weapons)
    const strength = strengthOf(
        state,
        attackerId,
        combat,
        extras.saltpeter,
        sum(weapons.map(({ value }) => value))
    )
    const serf: FightEntry[] =
        onFeudum && space.serf?.playerId === attackerId
            ? [
                  {
                      art: { kind: 'marker', playerId: attackerId },
                      value: 1,
                      label: `${nameOf(attackerId)}'s serf +1`
                  }
              ]
            : []
    const saltpeter: FightEntry[] =
        extras.saltpeter > 0
            ? [
                  {
                      art: { kind: 'saltpeter' },
                      value: extras.saltpeter,
                      label: `saltpeter +${extras.saltpeter}`
                  }
              ]
            : []
    const feudum: FightEntry[] = onFeudum
        ? [
              {
                  art: { kind: 'feudum', ...guildOf(state, spaceId) },
                  value: 2,
                  label: 'feudum +2'
              }
          ]
        : []
    const subject: FightEntry[] =
        onFeudum && space.ruler?.playerId === defenderId && space.ruler.subject
            ? [
                  {
                      art: { kind: 'marker', playerId: defenderId },
                      value: 1,
                      label: `${nameOf(defenderId)}'s subject +1`
                  }
              ]
            : []
    const defend: FightEntry[] = defendFlipped
        ? [
              {
                  art: { kind: 'defend', playerId: defenderId },
                  value: 1,
                  label: `${nameOf(defenderId)}'s Defend +1`
              }
          ]
        : []
    return {
        spaceId,
        target: combatTarget(combat),
        attackerId,
        defenderId,
        attack: [
            ...sideEntries(state, attackerId, spaceId, 'attack', nameOf),
            ...serf,
            ...saltpeter,
            ...weapons
        ],
        defence: [
            ...sideEntries(state, defenderId, spaceId, 'defence', nameOf),
            ...feudum,
            ...subject,
            ...defend
        ],
        strength
    }
}

function guildOf(state: HydratedFeudumGameState, spaceId: SpaceId): { guild?: GuildId } {
    const guild = feudumGuildOf(state.spaces[spaceId].location)
    return guild ? { guild } : {}
}

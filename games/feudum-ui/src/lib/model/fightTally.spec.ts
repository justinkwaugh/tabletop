import { addPawn, buildFeudum, giveMonster } from '@tabletop/feudum/testing'
import {
    combatStrength,
    HydratedFeudumGameState,
    placeMarker,
    type CombatTarget,
    type SpaceId
} from '@tabletop/feudum'
import { afterEach, describe, expect, it } from 'vitest'
import type { FeudumHost } from '$lib/testing/sessionHarness.js'
import { atPlayingCards, emptySpace } from '$lib/testing/turnTable.js'
import { fightTallyOf, weaponOf, type FightEntry, type FightExtras } from './fightTally.js'

let host: FeudumHost | undefined

afterEach(() => {
    host?.close()
    host = undefined
})

const entriesTotal = (entries: readonly FightEntry[]): number =>
    entries.reduce((total, { value }) => total + value, 0)

const nameOf = (playerId: string) => `Seat ${playerId}`

interface Fight {
    readonly state: HydratedFeudumGameState
    readonly attacker: string
    readonly defender: string
    readonly spaceId: SpaceId
}

async function fightOn(arrange: (fight: Fight) => void): Promise<Fight> {
    const turn = await atPlayingCards(['conquer', 'tax', 'move'])
    host = turn.host
    let spaceId: SpaceId = 'space.desert.1'
    turn.host.edit((state) => {
        spaceId = emptySpace(state, 'outpost')
        arrange({ state, attacker: turn.seat, defender: turn.other, spaceId })
        state.recomputeRanks()
    })
    return {
        state: new HydratedFeudumGameState(turn.host.state),
        attacker: turn.seat,
        defender: turn.other,
        spaceId
    }
}

/** R-4.8.2 */
function expectSums(
    fight: Fight,
    target: CombatTarget,
    extras: FightExtras,
    defendFlipped = false
) {
    const { state, attacker, defender, spaceId } = fight
    const combat = { defenderId: defender, spaceId, target, defendFlipped }
    const tally = fightTallyOf(state, attacker, combat, extras, nameOf)
    const weapons = tally.attack
        .filter(({ art }) => art.kind === 'weapon')
        .map(({ value }) => value)
        .reduce((a, b) => a + b, 0)
    const engine = combatStrength(state, {
        attackerId: attacker,
        defenderId: defender,
        spaceId,
        target: target.kind,
        saltpeter: extras.saltpeter,
        weapons,
        defendFlipped
    })
    expect(entriesTotal(tally.attack)).toBe(engine.attack.total)
    expect(entriesTotal(tally.defence)).toBe(engine.defence.total)
    expect(tally.strength).toEqual(engine)
    const of = (side: typeof tally.attack, kinds: readonly string[]) =>
        entriesTotal(side.filter(({ art }) => kinds.includes(art.kind)))
    expect(of(tally.attack, ['pawn'])).toBe(engine.attack.pawns)
    expect(of(tally.attack, ['monster'])).toBe(engine.attack.monsters)
    expect(of(tally.attack, ['saltpeter'])).toBe(engine.attack.saltpeter)
    expect(of(tally.attack, ['marker'])).toBe(engine.attack.serf)
    expect(of(tally.defence, ['pawn'])).toBe(engine.defence.pawns)
    expect(of(tally.defence, ['monster'])).toBe(engine.defence.monsters)
    expect(of(tally.defence, ['feudum'])).toBe(engine.defence.feudum)
    expect(of(tally.defence, ['marker'])).toBe(engine.defence.subject)
    expect(of(tally.defence, ['defend'])).toBe(engine.defence.defend)
    return tally
}

describe('R-4.8.2 the tally at the fight sums to the logic’s totals', () => {
    it('every pawn the logic counts is drawn, one with no character as a plain pawn', async () => {
        const fight = await fightOn(({ state, attacker, defender, spaceId }) => {
            addPawn(state, attacker, 'knight', spaceId)
            addPawn(state, attacker, 'farmer', spaceId)
            addPawn(state, defender, 'monk', spaceId)
            const plain = state
                .getPlayerState(attacker)
                .pawns.find((pawn) => pawn.spaceId === spaceId && pawn.character === 'farmer')
            if (plain) {
                delete plain.character
            }
        })
        const n = fight.state
            .getPlayerState(fight.defender)
            .pawns.find((pawn) => pawn.spaceId === fight.spaceId && pawn.character === 'monk')?.n
        const tally = expectSums(
            fight,
            { kind: 'pawn', playerId: fight.defender, n: n ?? 1 },
            { saltpeter: 0, weapons: [] }
        )
        const pawns = tally.attack.filter(({ art }) => art.kind === 'pawn')
        expect(pawns.map(({ label }) => label).toSorted()).toEqual([
            `Seat ${fight.attacker}'s knight +1`,
            `Seat ${fight.attacker}'s pawn +1`
        ])
    })

    it('a pawn fight: each sober pawn drawn, a drunk one not; saltpeter and two weapons', async () => {
        const fight = await fightOn(({ state, attacker, defender, spaceId }) => {
            addPawn(state, attacker, 'knight', spaceId)
            addPawn(state, attacker, 'farmer', spaceId)
            addPawn(state, defender, 'monk', spaceId)
            addPawn(state, defender, 'noble', spaceId)
            const drunk = state
                .getPlayerState(defender)
                .pawns.find((pawn) => pawn.spaceId === spaceId && pawn.character === 'noble')
            if (drunk) {
                drunk.wine = 'drunk'
            }
        })
        const target = { kind: 'pawn', playerId: fight.defender, n: 1 } as const
        const n = fight.state
            .getPlayerState(fight.defender)
            .pawns.find((pawn) => pawn.spaceId === fight.spaceId && pawn.character === 'monk')?.n
        const tally = expectSums(
            fight,
            { ...target, n: n ?? 1 },
            {
                saltpeter: 2,
                weapons: [
                    { writId: 'writ.mandate.3', alternative: 'writ.mandate.3.alt.2' },
                    { writId: 'writ.mandate.1', alternative: 'writ.mandate.1.alt.1' }
                ]
            },
            true
        )
        expect(tally.attack.map(({ art }) => art.kind)).toEqual([
            'pawn',
            'pawn',
            'saltpeter',
            'weapon',
            'weapon'
        ])
        expect(tally.defence.map(({ art }) => art.kind)).toEqual(['pawn', 'defend'])
        expect(tally.attack.map(({ label }) => label)).toContain('longsword and iron +2')
    })

    it('a monster fight: the monster on each side counts its own attack and defence', async () => {
        const fight = await fightOn(({ state, attacker, defender, spaceId }) => {
            giveMonster(state, attacker, 'sea-serpent', spaceId)
            addPawn(state, attacker, 'knight', spaceId)
            giveMonster(state, defender, 'behemoth', spaceId)
        })
        const tally = expectSums(
            fight,
            { kind: 'monster', monsterId: 'behemoth' },
            {
                saltpeter: 0,
                weapons: []
            }
        )
        expect(tally.target).toBe('monster:behemoth')
        expect(tally.attack.map(({ art }) => art.kind)).toEqual(['pawn', 'monster'])
        expect(tally.defence.map(({ art }) => art.kind)).toEqual(['monster'])
    })

    it('a feudum fight: the attacker’s serf, the feudum’s disc and the defender’s subject', async () => {
        const fight = await fightOn(({ state, attacker, defender, spaceId }) => {
            buildFeudum(state, defender, spaceId)
            placeMarker(state, defender, spaceId)
            placeMarker(state, attacker, spaceId)
            addPawn(state, attacker, 'farmer', spaceId)
        })
        const space = fight.state.spaces[fight.spaceId]
        expect(space.ruler?.subject).toBeTruthy()
        expect(space.serf?.playerId).toBe(fight.attacker)
        const tally = expectSums(fight, { kind: 'feudum' }, { saltpeter: 1, weapons: [] })
        expect(tally.target).toBe(`feudum:${fight.spaceId}`)
        expect(tally.attack.map(({ art }) => art.kind)).toEqual(['pawn', 'marker', 'saltpeter'])
        expect(tally.defence.map(({ art }) => art.kind)).toEqual(['feudum', 'marker'])
    })

    it('a pawn on a feudum: the serf counts only against the feudum itself', async () => {
        const fight = await fightOn(({ state, attacker, defender, spaceId }) => {
            buildFeudum(state, defender, spaceId)
            placeMarker(state, defender, spaceId)
            placeMarker(state, attacker, spaceId)
            addPawn(state, attacker, 'farmer', spaceId)
            addPawn(state, defender, 'monk', spaceId)
        })
        const n = fight.state
            .getPlayerState(fight.defender)
            .pawns.find((pawn) => pawn.spaceId === fight.spaceId)?.n
        const tally = expectSums(
            fight,
            { kind: 'pawn', playerId: fight.defender, n: n ?? 1 },
            { saltpeter: 0, weapons: [] }
        )
        expect(tally.attack.map(({ art }) => art.kind)).toEqual(['pawn'])
        expect(tally.defence.map(({ art }) => art.kind)).toEqual(['pawn'])
    })
})

describe('R-4.4.2 a weapon is the writ’s own picture for its alternative', () => {
    it('sword, longsword; bow, crossbow', () => {
        expect(weaponOf('writ.mandate.3', 'writ.mandate.3.alt.1')).toBe('sword')
        expect(weaponOf('writ.mandate.3', 'writ.mandate.3.alt.2')).toBe('longsword')
        expect(weaponOf('writ.mandate.1', 'writ.mandate.1.alt.1')).toBe('bow')
        expect(weaponOf('writ.mandate.1', 'writ.mandate.1.alt.2')).toBe('crossbow')
    })
})

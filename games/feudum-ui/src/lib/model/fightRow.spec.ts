import {
    ActionType,
    type AnswerAttack,
    type AnswerStarve,
    type CombatRecord,
    type CommitAttack,
    type Conquer,
    type StarveThePeople
} from '@tabletop/feudum'
import { describe, expect, it } from 'vitest'
import { pictureOf } from '$lib/model/actionRow.js'
import type { Part } from '$lib/model/rowParts.js'
import { ActionSamples, Base, NoRanks, sample } from '$lib/testing/actionSamples.js'
import { Actor, Arrow, at, good, one, Other, vp, Watcher } from '$lib/testing/pictureParts.js'

const conquerCard: Part = { kind: 'card', card: 'conquer', playerId: 'p1' }
const defendCard: Part = { kind: 'card', card: 'defend', playerId: 'p2' }
const knight: Part = { kind: 'pawn', playerId: 'p2', character: 'knight' }
const tally = (attack: number, defence: number, won: boolean): Part => ({
    kind: 'tally',
    attack,
    defence,
    won
})

function fought(more: Partial<CombatRecord> = {}): CombatRecord {
    return {
        defenderId: 'p2',
        spaceId: 'space.desert.3',
        target: { kind: 'pawn', playerId: 'p2', n: 1 },
        defendFlipped: false,
        attack: { pawns: 1, monsters: 0, saltpeter: 0, weapons: 0, serf: 0, total: 5 },
        defence: { pawns: 1, monsters: 0, feudum: 0, subject: 0, defend: 0, total: 2 },
        attackerWins: true,
        vp: 3,
        ...NoRanks,
        conquered: { kind: 'pawn', n: 1, character: 'knight' },
        ...more
    }
}

const held = fought({ attackerWins: false, vp: 0, conquered: undefined })

const conquer = (combat?: CombatRecord, more: Partial<Conquer> = {}) =>
    sample<Conquer>({
        ...Base,
        type: ActionType.Conquer,
        spaceId: 'space.desert.3',
        target: { kind: 'pawn', playerId: 'p2', n: 1 },
        metadata: {
            defenderId: 'p2',
            character: 'knight',
            asked: combat === undefined,
            ...(combat ? { combat } : {})
        },
        ...more
    })

const answer = (flipDefend: boolean, points: number, combat?: CombatRecord) =>
    sample<AnswerAttack>({
        ...Base,
        playerId: 'p2',
        type: ActionType.AnswerAttack,
        revealsInfo: true,
        flipDefend,
        metadata: { vp: points, ...(combat ? { combat } : {}) }
    })

const commit = (combat: CombatRecord, more: Partial<CommitAttack> = {}) =>
    sample<CommitAttack>({
        ...Base,
        type: ActionType.CommitAttack,
        saltpeter: 0,
        weapons: [],
        metadata: { ...combat, weaponStrengths: [] },
        ...more
    })

describe('R-3.13.1, R-4.8 A fight in pieces', () => {
    it('R-3.14-H1 the ask is a shield of the seat asked, with nothing settled yet', () => {
        expect(pictureOf(conquer(), Other)).toEqual({
            card: conquerCard,
            rows: [[knight, at('space.desert.3'), { kind: 'ask', playerId: 'p2' }]]
        })
    })

    it('R-4.8-H5 won with nobody to ask: the tally, what went home and what it paid', () => {
        expect(pictureOf(conquer(fought()), Other)).toEqual({
            card: conquerCard,
            rows: [
                [knight, at('space.desert.3')],
                [tally(5, 2, true)],
                [{ ...knight, lost: true }, vp(3)]
            ]
        })
    })

    it('R-4.8.3 held: the tally alone', () => {
        expect(pictureOf(conquer(held), Other)?.rows).toEqual([
            [knight, at('space.desert.3')],
            [tally(5, 2, false)]
        ])
    })

    it('R-3.14.1 a flipped Defend is its card and its own points', () => {
        expect(pictureOf(answer(true, 1), Other)).toEqual({ card: defendCard, rows: [[vp(1)]] })
        expect(pictureOf(answer(true, 0), Other)).toEqual({ card: defendCard, rows: [] })
    })

    it('R-3.14-H1 let stand is a barred ring, the same to every seat', () => {
        for (const looker of [Actor, Other, Watcher, { viewerId: 'p2' }]) {
            expect(pictureOf(answer(false, 0), looker)).toEqual({ rows: [[{ kind: 'none' }]] })
        }
    })

    it("R-4.8.3 an answer that settles the fight points its win to the attacker's side", () => {
        expect(pictureOf(answer(true, 1, fought()), Other)).toEqual({
            card: defendCard,
            rows: [
                [vp(1)],
                [tally(5, 2, true)],
                [{ ...knight, lost: true }, at('space.desert.3'), { kind: 'swords' }, vp(3)]
            ]
        })
        expect(pictureOf(answer(false, 0, held), Other)?.rows).toEqual([
            [{ kind: 'none' }],
            [tally(5, 2, false)]
        ])
    })

    it('R-4.8.2 what the attacker spent stands by crossed swords, before the tally', () => {
        const spent = commit(fought(), {
            saltpeter: 2,
            weapons: [{ writId: 'writ.mandate.1', alternative: 'writ.mandate.1.alt.1' }],
            wildTiles: [{ tileId: 'tile.forest.ii', good: 'saltpeter' }]
        })
        expect(pictureOf(spent, Other)?.rows).toEqual([
            [
                { kind: 'swords' },
                good('saltpeter', one('spent', 2)),
                { kind: 'writ', writId: 'writ.mandate.1', tally: one('spent') }
            ],
            [
                { kind: 'tile', tileId: 'tile.forest.ii', tally: one('spent') },
                Arrow,
                good('saltpeter')
            ],
            [tally(5, 2, true)],
            [{ ...knight, lost: true }, at('space.desert.3'), vp(3)]
        ])
    })

    it('R-4.8.2 one that added nothing says so', () => {
        expect(pictureOf(commit(held), Other)?.rows).toEqual([
            [{ kind: 'swords' }, { kind: 'none' }],
            [tally(5, 2, false)]
        ])
    })

    it('R-4.8-H4 a pawn sent home leaves its vessel, and its wine goes to the haversack', () => {
        const beaten = fought({
            conquered: { kind: 'pawn', n: 1, character: 'knight', vessel: 'ship', wine: true }
        })
        expect(pictureOf(conquer(beaten), Other)?.rows[2]).toEqual([
            { ...knight, lost: true },
            { kind: 'vessel', vessel: 'ship', lost: true },
            { kind: 'good', good: 'sulfur' },
            Arrow,
            { kind: 'haversack' },
            vp(3)
        ])
    })

    it('R-3.13.1 a monster attacked and sent home', () => {
        const target = { kind: 'monster', monsterId: 'behemoth' } as const
        const beaten = fought({ target, conquered: target })
        const beast: Part = { kind: 'monster', monster: 'behemoth', playerId: 'p2' }
        expect(pictureOf(conquer(beaten, { target }), Other)?.rows).toEqual([
            [beast, at('space.desert.3')],
            [tally(5, 2, true)],
            [{ ...beast, lost: true }, vp(3)]
        ])
    })

    it('R-4.8-H2 a feudum falls to an outpost, its markers go home and a serf rules', () => {
        const target = { kind: 'feudum' } as const
        const beaten = fought({
            target,
            conquered: {
                kind: 'feudum',
                discId: 'disc.feudum.monk-1',
                markersHome: [
                    { playerId: 'p2', count: 2 },
                    { playerId: 'p3', count: 1 }
                ],
                newRulerId: 'p1'
            },
            rankChanges: [{ guildId: 'knight', playerId: 'p2', from: 'master' }]
        })
        expect(pictureOf(conquer(beaten, { target }), Other)?.rows).toEqual([
            [
                { kind: 'location', location: 'feudum' },
                { kind: 'marker', playerId: 'p2', ruler: true },
                at('space.desert.3')
            ],
            [tally(5, 2, true)],
            [
                { kind: 'location', location: 'feudum', guild: 'monk', lost: true },
                Arrow,
                { kind: 'location', location: 'outpost' },
                { kind: 'marker', playerId: 'p2', tally: one('spent', 2) },
                { kind: 'marker', playerId: 'p3', tally: one('spent') },
                { kind: 'marker', playerId: 'p1', ruler: true },
                vp(3)
            ],
            [
                {
                    kind: 'rank',
                    playerId: 'p2',
                    guild: 'knight',
                    fell: true,
                    stars: 0,
                    reeveReturned: false
                }
            ]
        ])
    })
})

describe('R-3.13.2 A starving in pieces', () => {
    const marker: Part = { kind: 'marker', playerId: 'p2' }
    const starve = (metadata: StarveThePeople['metadata']) =>
        sample<StarveThePeople>({
            ...Base,
            type: ActionType.StarveThePeople,
            spaceId: 'space.desert.3',
            targetPlayerId: 'p2',
            role: 'serf',
            metadata
        })
    const answered = (metadata: NonNullable<AnswerStarve['metadata']>, more = {}) =>
        sample<AnswerStarve>({
            ...Base,
            playerId: 'p2',
            type: ActionType.AnswerStarve,
            revealsInfo: true,
            royalImmunity: metadata.cancelled,
            metadata,
            ...more
        })
    const where = { actorId: 'p1', spaceId: 'space.desert.3', role: 'serf' } as const

    it('R-3.14-H1 asked: the marker still stands', () => {
        expect(pictureOf(starve({ asked: true }), Other)).toEqual({
            card: conquerCard,
            rows: [[marker, at('space.desert.3'), { kind: 'ask', playerId: 'p2' }]]
        })
    })

    it('R-5-H1 let go: the marker is lost, and the beads given back are counted, not told apart', () => {
        const starved = { beads: ['seal.1' as const, 'seal.2' as const], ...NoRanks }
        const rows = [
            [{ ...marker, tally: one('spent') }, at('space.desert.3')],
            [{ kind: 'bead', tally: one(undefined, 2), lost: true }]
        ]
        expect(pictureOf(starve({ asked: false, starved }), Other)?.rows).toEqual(rows)
        expect(pictureOf(answered({ ...where, cancelled: false, starved }), Other)).toEqual({
            rows
        })
    })

    it('R-3.13.2 one that flipped no bead back shows none', () => {
        const starved = { beads: [], ...NoRanks }
        expect(pictureOf(starve({ asked: false, starved }), Other)?.rows).toHaveLength(1)
    })

    it('R-3.14.2 stopped by Royal Immunity: the card, and the seal that now lies there', () => {
        expect(pictureOf(ActionSamples[ActionType.AnswerStarve], Other)).toEqual({
            card: defendCard,
            rows: [[{ kind: 'seal', tally: one() }, marker, at('space.desert.3')]]
        })
        const paid = answered(
            { ...where, cancelled: true },
            { wildTiles: [{ tileId: 'tile.forest.ii', good: 'food' }] }
        )
        expect(pictureOf(paid, Other)?.rows[1]).toEqual([
            { kind: 'tile', tileId: 'tile.forest.ii', tally: one('spent') },
            Arrow,
            good('food')
        ])
    })
})

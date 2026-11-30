import { describe, expect, it } from 'vitest'
import { Color } from '@tabletop/common'
import { Banner, OathRevision } from '@tabletop/oath'
import { testBanners, testPlayer, testState } from '@tabletop/oath/testing'
import {
    conspiracyHeading,
    conspiracyNoTake,
    conspiracyPlayOf,
    conspiracyPrizes,
    conspiracyTargets,
    ringedTarget,
    takeConsequence,
    type ConspiracyNoTakeLine
} from './conspiracyTake.js'
import type { ReasonPart } from './names.js'

type Seat = Partial<Parameters<typeof testPlayer>[0]>

const ORDER_A = 'denizen.order.wrestlers'
const ORDER_B = 'denizen.order.longbows'
const ORDER_C = 'denizen.order.captains'
const BEAST = 'denizen.beast.rangers'
const RELIC = 'relic.grand-scepter'
const BREAKER = 'denizen.nomad.spell-breaker'
const TONGUE = 'denizen.nomad.lost-tongue'
const TOME = 'denizen.order.tome-guardians'
const SILENCE = 'denizen.arcane.vow-of-silence'
const RENEWAL = 'denizen.discord.vow-of-renewal'

const faceup = (cardIds: string[]) => cardIds.map((cardId) => ({ cardId, faceUp: true }))

/** Dana plays the Conspiracy at c1; Rhys stands there with an Order adviser and a relic. */
function scene(
    dana: Seat = {},
    rhys: Seat = {},
    holders: Partial<Record<Banner, string>> = {},
    oathRevision?: OathRevision
) {
    return testState(
        [
            testPlayer({
                playerId: 'dana',
                siteId: 'c1',
                secrets: 1,
                advisers: faceup([ORDER_A, ORDER_B]),
                ...dana
            }),
            testPlayer({
                playerId: 'rhys',
                color: Color.Blue,
                siteId: 'c1',
                relicIds: [RELIC],
                advisers: faceup([ORDER_C]),
                ...rhys
            }),
            testPlayer({
                playerId: 'ann',
                color: Color.Yellow,
                siteId: 'h1',
                relicIds: ['relic.cup-of-plenty'],
                advisers: faceup(['denizen.order.scouts'])
            })
        ],
        { banners: testBanners(holders), ...(oathRevision === undefined ? {} : { oathRevision }) }
    )
}

const lines = (state: ReturnType<typeof scene>) => conspiracyNoTake(state, 'dana')
const text = (value: string): ReasonPart => ({ kind: 'text', text: value })
const seat = (playerId: string, possessive: boolean): ReasonPart => ({
    kind: 'seat',
    playerId,
    possessive
})
const words = (...parts: ReasonPart[]): ConspiracyNoTakeLine => ({ kind: 'words', parts })

describe('R-5.1.4.IV — why no one at the site can be taken from, one line per player there', () => {
    it('a player the take can reach is a target, and nothing is said', () => {
        const state = scene()
        expect(conspiracyTargets(state, 'dana')).toEqual(['rhys'])
        expect(lines(state)).toEqual([])
    })

    it('no faceup secret: "You need 1 secret; you have 0."', () => {
        const state = scene({ secrets: 0, secretsFacedown: 1 })
        expect(conspiracyTargets(state, 'dana')).toEqual([])
        expect(lines(state)).toEqual([words(text('You need 1 secret; you have 0.'))])
    })

    it('Spell Breaker: "Spell Breaker: no secret costs."', () => {
        const state = scene({}, { advisers: faceup([ORDER_C, BREAKER]) })
        expect(lines(state)).toEqual([words(text('Spell Breaker: no secret costs.'))])
    })

    it('the suit match, with the count: "<Rhys>: you need 2 advisers matching theirs; you have 1."', () => {
        const state = scene({ advisers: faceup([ORDER_A, BEAST]) })
        expect(lines(state)).toEqual([
            words(seat('rhys', false), text(': you need 2 advisers matching theirs; you have 1.'))
        ])
    })

    it('nothing held: "<Rhys>: holds no relic or banner."', () => {
        const state = scene({}, { relicIds: [] })
        expect(lines(state)).toEqual([
            words(seat('rhys', false), text(': holds no relic or banner.'))
        ])
    })

    it('Lost Tongue: "Lost Tongue: <Rhys>\'s can’t be taken."', () => {
        const state = scene(
            {},
            { advisers: faceup([ORDER_C, TONGUE]) },
            { [Banner.PeoplesFavor]: 'rhys' }
        )
        expect(lines(state)).toEqual([
            words(text('Lost Tongue: '), seat('rhys', true), text(' can’t be taken.'))
        ])
    })

    it('Tome Guardians: "Tome Guardians: the Darkest Secret can’t be taken."', () => {
        const state = scene(
            {},
            { relicIds: [], advisers: faceup([ORDER_C, TOME]) },
            { [Banner.DarkestSecret]: 'rhys' }
        )
        expect(lines(state)).toEqual([
            words(text('Tome Guardians: the Darkest Secret can’t be taken.'))
        ])
    })

    it('alone at the site: "No one else is here."', () => {
        const state = scene({}, { siteId: 'h1' })
        expect(conspiracyTargets(state, 'dana')).toEqual([])
        expect(lines(state)).toEqual([words(text('No one else is here.'))])
    })

    it('one line per other player there; a cause of yours is said once', () => {
        const state = scene({ advisers: faceup([ORDER_A, BEAST]) })
        state.getPlayerState('ann').siteId = 'c1'
        expect(lines(state)).toEqual([
            words(seat('rhys', false), text(': you need 2 advisers matching theirs; you have 1.')),
            words(seat('ann', false), text(': you need 2 advisers matching theirs; you have 1.'))
        ])
        const broke = scene({ secrets: 0 })
        broke.getPlayerState('ann').siteId = 'c1'
        expect(lines(broke)).toEqual([words(text('You need 1 secret; you have 0.'))])
    })

    it('when anyone here can be taken from, only they are targets and no line is said', () => {
        const state = scene()
        state.getPlayerState('ann').siteId = 'c1'
        state.getPlayerState('ann').relicIds = []
        expect(conspiracyTargets(state, 'dana')).toEqual(['rhys'])
        expect(lines(state)).toEqual([])
    })

    it('Vow of Silence, in a game before the card fixes: "Vow of Silence: the Darkest Secret can’t be taken."', () => {
        const silent = (oathRevision: OathRevision) =>
            scene(
                { advisers: faceup([ORDER_A, ORDER_B, SILENCE]) },
                { relicIds: [] },
                { [Banner.DarkestSecret]: 'rhys' },
                oathRevision
            )
        const before = silent(OathRevision.PlanCostsAndSearchPlays)
        expect(conspiracyTargets(before, 'dana')).toEqual([])
        expect(lines(before)).toEqual([
            words(text('Vow of Silence: the Darkest Secret can’t be taken.'))
        ])
        // Since the card fixes the vow forbids only a Recover, so the take is open.
        const now = silent(OathRevision.CardFixes1)
        expect(conspiracyTargets(now, 'dana')).toEqual(['rhys'])
        expect(lines(now)).toEqual([])
    })

    it('Vow of Renewal, in a game before the card fixes: "Vow of Renewal: the People’s Favor can’t be taken."', () => {
        const state = scene(
            { advisers: faceup([ORDER_A, ORDER_B, RENEWAL]) },
            { relicIds: [] },
            { [Banner.PeoplesFavor]: 'rhys' },
            OathRevision.PlanCostsAndSearchPlays
        )
        expect(conspiracyTargets(state, 'dana')).toEqual([])
        expect(lines(state)).toEqual([
            words(text('Vow of Renewal: the People’s Favor can’t be taken.'))
        ])
    })

    it('each prize guarded by a different card: one line per card, in the same form', () => {
        const state = scene(
            { advisers: faceup([ORDER_A, ORDER_B, RENEWAL]) },
            { relicIds: [], advisers: faceup([ORDER_C, TOME]) },
            { [Banner.PeoplesFavor]: 'rhys', [Banner.DarkestSecret]: 'rhys' },
            OathRevision.PlanCostsAndSearchPlays
        )
        expect(conspiracyTargets(state, 'dana')).toEqual([])
        expect(lines(state)).toEqual([
            words(text('Vow of Renewal: the People’s Favor can’t be taken.')),
            words(text('Tome Guardians: the Darkest Secret can’t be taken.'))
        ])
    })

    it('Lost Tongue guards all its holder holds, so its line is said even where another card refused first', () => {
        // Tome Guardians is met first and refuses the Darkest Secret; Lost Tongue refuses the rest.
        const state = scene(
            {},
            { relicIds: [], advisers: faceup([ORDER_C, TOME, TONGUE]) },
            { [Banner.PeoplesFavor]: 'rhys', [Banner.DarkestSecret]: 'rhys' }
        )
        expect(conspiracyTargets(state, 'dana')).toEqual([])
        expect(lines(state)).toEqual([
            words(text('Lost Tongue: '), seat('rhys', true), text(' can’t be taken.'))
        ])
    })

    it('a player who matches but holds nothing the take may reach is not a target', () => {
        expect(conspiracyTargets(scene({}, { relicIds: [] }), 'dana')).toEqual([])
        expect(
            conspiracyTargets(scene({}, { advisers: faceup([ORDER_C, TONGUE]) }), 'dana')
        ).toEqual([])
    })
})

describe('R-5.1.4.IV — the take step’s heading: the cost and whom from, or that no one can be', () => {
    it('one player to take from: "Conspiracy: burn 1 secret to take from", then their chip', () => {
        const state = scene()
        expect(conspiracyTargets(state, 'dana')).toEqual(['rhys'])
        expect(conspiracyHeading(conspiracyTargets(state, 'dana'))).toBe(
            'Conspiracy: burn 1 secret to take from'
        )
    })

    it('two players: the same words, then both chips', () => {
        const state = scene()
        state.getPlayerState('ann').siteId = 'c1'
        expect(conspiracyTargets(state, 'dana')).toEqual(['rhys', 'ann'])
        expect(conspiracyHeading(conspiracyTargets(state, 'dana'))).toBe(
            'Conspiracy: burn 1 secret to take from'
        )
    })

    it('no one: "Conspiracy: no one to take from", the reasons under it', () => {
        const state = scene({ advisers: faceup([ORDER_A, BEAST]) })
        state.getPlayerState('ann').siteId = 'c1'
        state.getPlayerState('ann').relicIds = []
        expect(conspiracyHeading(conspiracyTargets(state, 'dana'))).toBe(
            'Conspiracy: no one to take from'
        )
        expect(lines(state)).toEqual([
            words(seat('rhys', false), text(': you need 2 advisers matching theirs; you have 1.')),
            words(seat('ann', false), text(': you need 2 advisers matching theirs; you have 1.'))
        ])
    })
})

/** Rhys holds the Grand Scepter and both banners, each banner with `value` tokens. */
function heldScene(value = 3, ann: Seat | undefined = undefined) {
    const state = scene({}, {}, { [Banner.PeoplesFavor]: 'rhys', [Banner.DarkestSecret]: 'rhys' })
    state.banners[Banner.PeoplesFavor].value = value
    state.banners[Banner.DarkestSecret].value = value
    if (ann) Object.assign(state.getPlayerState('ann'), ann)
    return state
}

const PEOPLES_FAVOR = { kind: 'banner', banner: Banner.PeoplesFavor } as const
const DARKEST_SECRET = { kind: 'banner', banner: Banner.DarkestSecret } as const

describe('R-5.1.4.IV — the take step: the ringed player’s relics and banners as named tiles', () => {
    it('one player: every relic and banner they hold, each named without "the"', () => {
        const state = heldScene()
        expect(conspiracyTargets(state, 'dana')).toEqual(['rhys'])
        expect(conspiracyPrizes(state, 'dana', 'rhys').map((option) => option.label)).toEqual([
            'Grand Scepter',
            'People’s Favor',
            'Darkest Secret'
        ])
    })

    it('two players: the first is ringed until another is tapped, and the tiles are the ringed one’s', () => {
        const state = heldScene(3, { siteId: 'c1' })
        const targets = conspiracyTargets(state, 'dana')
        expect(targets).toEqual(['rhys', 'ann'])
        expect(ringedTarget(targets, undefined)).toBe('rhys')
        expect(ringedTarget(targets, 'ann')).toBe('ann')
        expect(ringedTarget(targets, 'zed')).toBe('rhys')
        expect(conspiracyPrizes(state, 'dana', 'ann').map((option) => option.label)).toEqual([
            'Cup of Plenty'
        ])
        expect(
            conspiracyPlayOf(state, 'dana', {
                targetPlayerId: 'ann',
                prizeIndex: 0,
                confirmed: false
            })
        ).toEqual({ targetPlayerId: 'ann', take: { kind: 'relic', cardId: 'relic.cup-of-plenty' } })
    })

    it('nothing is chosen at first: the ringed player and no tile is no take', () => {
        const state = heldScene()
        expect(conspiracyPlayOf(state, 'dana', { confirmed: false })).toBeUndefined()
        expect(conspiracyPlayOf(state, 'dana', { prizeIndex: 1, confirmed: false })).toEqual({
            targetPlayerId: 'rhys',
            take: PEOPLES_FAVOR
        })
    })

    it('a prize no longer on offer is no take', () => {
        expect(
            conspiracyPlayOf(scene(), 'dana', {
                targetPlayerId: 'rhys',
                prizeIndex: 1,
                confirmed: false
            })
        ).toBeUndefined()
    })
})

describe('R-5.1.4.IV, R-2.5.3 — a chosen banner says what it loses, as the Seize burns it', () => {
    it('the People’s Favor loses 2 favor and turns to the Mob', () => {
        expect(takeConsequence(heldScene(), PEOPLES_FAVOR)).toBe(
            'It loses 2 favor and turns to the Mob.'
        )
    })

    it('the Darkest Secret loses 2 secrets', () => {
        expect(takeConsequence(heldScene(), DARKEST_SECRET)).toBe('It loses 2 secrets.')
    })

    it('a relic has no line', () => {
        expect(takeConsequence(heldScene(), { kind: 'relic', cardId: RELIC })).toBeUndefined()
    })

    it('a banner with fewer than 3 loses all but its last', () => {
        expect(takeConsequence(heldScene(2), PEOPLES_FAVOR)).toBe(
            'It loses 1 favor and turns to the Mob.'
        )
        expect(takeConsequence(heldScene(2), DARKEST_SECRET)).toBe('It loses 1 secret.')
        expect(takeConsequence(heldScene(1), PEOPLES_FAVOR)).toBe(
            'It loses nothing and turns to the Mob.'
        )
        expect(takeConsequence(heldScene(1), DARKEST_SECRET)).toBe('It loses nothing.')
    })

    it('the People’s Favor already on its Mob side stays there, so the line does not say it turns', () => {
        const state = heldScene()
        state.banners[Banner.PeoplesFavor].mobSide = true
        expect(takeConsequence(state, PEOPLES_FAVOR)).toBe('It loses 2 favor.')
    })
})

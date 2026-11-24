import { describe, expect, it } from 'vitest'
import { Color } from '@tabletop/common'
import { PrairieColors } from '../definition/colors.js'
import { KANSAS_FREE_FIRST_BUILDS } from '../maps/kansas/freeFirstBuilds.js'
import { RailroadId } from '../maps/types.js'
import { CARD_TOTALS, CardKind, cardCount } from './cards.js'
import {
    CUBES_PER_RAILROAD,
    INITIAL_OFFERING,
    RAILROADS,
    SHARES_PER_RAILROAD,
    START_PLAYER_RAILROAD
} from './railroads.js'
import { drawDeckCounts, personalHand, startingCash } from './setup.js'
import { WESTERN_BUILD_VALUE, westernBuildCost } from './westernBuilds.js'

const PLAYER_COUNTS = [3, 4, 5]

describe('the action cards', () => {
    it('number 40 Construct Track, 24 Offer Stock and 8 Pay Dividends, 72 in all', () => {
        expect(CARD_TOTALS).toEqual({
            [CardKind.ConstructTrack]: 40,
            [CardKind.OfferStock]: 24,
            [CardKind.PayDividends]: 8
        })
        expect(cardCount(CARD_TOTALS)).toBe(72)
    })

    it.each([
        { players: 3, hand: [10, 6, 2], deck: [10, 6, 2] },
        { players: 4, hand: [8, 5, 1], deck: [8, 4, 4] },
        { players: 5, hand: [6, 4, 1], deck: [10, 4, 3] }
    ])(
        'deal each of $players players their personal cards and leave the rest in the Draw deck',
        ({ players, hand, deck }) => {
            const [ct, os, pd] = hand
            expect(personalHand(players)).toEqual({
                [CardKind.ConstructTrack]: ct,
                [CardKind.OfferStock]: os,
                [CardKind.PayDividends]: pd
            })
            const [deckCt, deckOs, deckPd] = deck
            expect(drawDeckCounts(players)).toEqual({
                [CardKind.ConstructTrack]: deckCt,
                [CardKind.OfferStock]: deckOs,
                [CardKind.PayDividends]: deckPd
            })
        }
    )

    it.each([
        { players: 3, deck: 18 },
        { players: 4, deck: 16 },
        { players: 5, deck: 17 }
    ])('with $players players, the dealt cards and the Draw deck make 72', ({ players, deck }) => {
        expect(cardCount(drawDeckCounts(players))).toBe(deck)
        expect(players * cardCount(personalHand(players)) + deck).toBe(72)
    })
})

describe('starting cash', () => {
    it('is $80 with 3 players, $70 with 4 and $60 with 5', () => {
        expect(PLAYER_COUNTS.map(startingCash)).toEqual([80, 70, 60])
    })
})

describe('the railroads', () => {
    it('are offered in the order CRIP, ATSF, KP, MKT, SLSF, MP', () => {
        expect(INITIAL_OFFERING).toEqual([
            RailroadId.CRIP,
            RailroadId.ATSF,
            RailroadId.KP,
            RailroadId.MKT,
            RailroadId.SLSF,
            RailroadId.MP
        ])
        expect(RAILROADS.map((railroad) => railroad.id)).toEqual(INITIAL_OFFERING)
    })

    it('give the first turn to the MP share’s buyer', () => {
        expect(START_PLAYER_RAILROAD).toBe(RailroadId.MP)
    })

    it('each have five shares and 31 cubes for track, one more marking income', () => {
        expect(SHARES_PER_RAILROAD).toBe(5)
        expect(CUBES_PER_RAILROAD).toBe(31)
    })

    it('draw the CRIP in black', () => {
        expect(RAILROADS.find((railroad) => railroad.id === RailroadId.CRIP)?.color).toBe(
            Color.Black
        )
    })

    it('each have a distinct colour that no player is given', () => {
        const colors = RAILROADS.map((railroad) => railroad.color)
        expect(new Set(colors).size).toBe(RAILROADS.length)
        expect(PrairieColors.filter((color) => colors.includes(color))).toEqual([])
        expect(PrairieColors.length).toBeGreaterThanOrEqual(5)
    })
})

describe('the free first segments on the Kansas board', () => {
    it('list a free first build for every railroad', () => {
        expect(Object.keys(KANSAS_FREE_FIRST_BUILDS).sort()).toEqual([...INITIAL_OFFERING].sort())
    })

    it('run from Troy to Whiting or Marysville for the CRIP', () => {
        expect(KANSAS_FREE_FIRST_BUILDS[RailroadId.CRIP]).toEqual({
            originIds: ['troy'],
            destinationIds: ['whiting', 'marysville']
        })
    })

    it('run from Atchison to Topeka for the ATSF', () => {
        expect(KANSAS_FREE_FIRST_BUILDS[RailroadId.ATSF]).toEqual({
            originIds: ['atchison'],
            destinationIds: ['topeka']
        })
    })

    it('leave any open segment from the listed cities for the KP, MKT, SLSF and MP', () => {
        expect(KANSAS_FREE_FIRST_BUILDS[RailroadId.KP]).toEqual({
            originIds: ['leavenworth', 'kansas-city']
        })
        expect(KANSAS_FREE_FIRST_BUILDS[RailroadId.MKT]).toEqual({
            originIds: ['fort-scott', 'paola', 'kansas-city']
        })
        expect(KANSAS_FREE_FIRST_BUILDS[RailroadId.SLSF]).toEqual({
            originIds: ['columbus', 'fort-scott', 'paola', 'girard']
        })
        expect(KANSAS_FREE_FIRST_BUILDS[RailroadId.MP]).toEqual({
            originIds: ['troy', 'leavenworth', 'columbus', 'fort-scott', 'paola', 'girard']
        })
    })
})

describe('Western Builds', () => {
    it('cost $15 for the first and $5 more for each already built, up to $40 for the sixth', () => {
        expect([0, 1, 2, 3, 4, 5].map(westernBuildCost)).toEqual([15, 20, 25, 30, 35, 40])
    })

    it('add $25 to a railroad’s value', () => {
        expect(WESTERN_BUILD_VALUE).toBe(25)
    })
})

import { afterEach, describe, expect, it } from 'vitest'
import type { GameAction } from '@tabletop/common'
import {
    ActionType,
    AuctionKind,
    CardKind,
    GameEnd,
    PRAIRIE_MAP,
    isBuildTrack,
    isDrawCard,
    isRollGrowth
} from '@tabletop/prairie-railroads'
import {
    disposeSessions,
    finishedTable,
    finishedTableWhere,
    scriptedFinishedTable
} from '$lib/testing/sessionHarness.js'
import {
    actionLine,
    actionResults,
    actionSale,
    describeAction,
    descriptionText,
    namesActor,
    saleDescription,
    winVerb,
    type Description
} from './describeAction.js'

afterEach(() => disposeSessions())

// Every action of three random games played to the end, one of each player count, of a
// scripted game, which reaches the west edge and runs out of cards, and of a game whose players
// spend all their cash in the opening auctions, which leaves later ones nobody can bid in.
const actions: GameAction[] = [
    ...[3, 4, 5].flatMap((count) => finishedTable(count).actions),
    ...scriptedFinishedTable(4, GameEnd.OutOfCards).actions,
    ...finishedTableWhere(() => true, { counts: [3], allIn: true }).actions
]

const NAMES: Record<string, string> = {
    dana: 'Dana',
    rhys: 'Rhys',
    ann: 'Ann',
    tovah: 'Tovah',
    imre: 'Imre'
}

function readAs(description: Description, viewerId: string | undefined): string {
    return descriptionText(description, { viewerId, nameOf: (playerId) => NAMES[playerId] })
}

function firstOf<T extends GameAction>(guard: (action: GameAction) => action is T): T {
    const found = actions.find(guard)
    if (!found) {
        throw Error('No such action in the games')
    }
    return found
}

describe('an action description', () => {
    it('describes every action type the games produce, none by its type name alone', () => {
        const types = new Set(actions.map((action) => action.type))
        expect([...types].toSorted()).toEqual(Object.values(ActionType).toSorted())
        for (const action of actions) {
            expect(describeAction(PRAIRIE_MAP, action)).not.toEqual([action.type])
        }
    })

    it('reads the same with every patch removed, so it comes from input and metadata only', () => {
        for (const action of actions) {
            const bare = { ...action, undoPatch: undefined, forwardPatch: undefined }
            expect(describeAction(PRAIRIE_MAP, bare)).toEqual(describeAction(PRAIRIE_MAP, action))
        }
    })

    it('carries no rules text or formula', () => {
        for (const action of actions) {
            const text = readAs(describeAction(PRAIRIE_MAP, action), undefined)
            expect(text).not.toMatch(/÷|rounded|\brules?\b/i)
        }
    })

    it('reads "You" for the actor and the player’s name for another seat and a spectator', () => {
        const build = firstOf(isBuildTrack)
        const line: Description = [
            { playerId: build.playerId },
            ' ',
            ...describeAction(PRAIRIE_MAP, build)
        ]
        const name = NAMES[build.playerId]
        const other = Object.keys(NAMES).find((playerId) => playerId !== build.playerId)
        expect(readAs(line, build.playerId)).toMatch(/^You built /)
        expect(readAs(line, other)).toMatch(new RegExp(`^${name} built `))
        expect(readAs(line, undefined)).toBe(readAs(line, other))
    })

    it('makes a line that names its player for every player action, and no one for the table’s', () => {
        for (const action of actions) {
            const line = actionLine(PRAIRIE_MAP, action)
            if (namesActor(action)) {
                expect(line.slice(0, 2)).toEqual([{ playerId: action.playerId }, ' '])
                expect(readAs(line, action.playerId)).toMatch(/^You /)
            } else {
                expect(line).toEqual(describeAction(PRAIRIE_MAP, action))
            }
        }
        const bids = actions.filter(
            (action) => action.type === ActionType.PlaceBid || action.type === ActionType.PassBid
        )
        expect(bids.length).toBeGreaterThan(0)
        expect(bids.every(namesActor)).toBe(true)
    })

    it('names the viewer in lower case after the start of a line', () => {
        const line: Description = [{ playerId: 'ann' }, ' chose ', { playerId: 'dana' }]
        expect(readAs(line, 'dana')).toBe('Ann chose you')
        expect(readAs(line, 'ann')).toBe('You chose Dana')
    })

    it('shows the drawn card and the growth dice', () => {
        const drawn = firstOf(isDrawCard)
        const kind = drawn.metadata?.kind ?? CardKind.ConstructTrack
        expect(describeAction(PRAIRIE_MAP, drawn)).toContainEqual({ card: kind, drawn: true })
        const roll = firstOf(isRollGrowth)
        expect(describeAction(PRAIRIE_MAP, roll)).toContainEqual({ dice: roll.metadata?.dice })
    })

    it('prices a build and names its segments by their cities', () => {
        const build = firstOf(isBuildTrack)
        const text = readAs(describeAction(PRAIRIE_MAP, build), undefined)
        const [first] = build.linkIds
        for (const cityId of PRAIRIE_MAP.link(first).ends) {
            expect(text).toContain(PRAIRIE_MAP.city(cityId).name)
        }
        const cost = build.metadata?.cost ?? 0
        expect(text).toContain(cost === 0 ? 'free' : `$${cost}`)
    })
})

describe('an action’s results', () => {
    it('add a build’s new income under the build', () => {
        const build = firstOf(isBuildTrack)
        const income = build.metadata?.income
        expect(actionResults(build)).toContainEqual([
            { railroadId: build.railroadId },
            ` income $${income}`
        ])
    })

    it('add the sale under the action that settled it', () => {
        for (const action of actions) {
            const sale = actionSale(action)
            if (sale) {
                expect(actionResults(action)).toContainEqual(saleDescription(sale))
            }
        }
    })
})

describe('a share sale', () => {
    it('names the buyer and the price, that an initial share went free, or that nobody bought it', () => {
        const sales = actions.flatMap((action) => {
            const sale = actionSale(action)
            return sale ? [sale] : []
        })
        expect(sales.length).toBeGreaterThan(0)
        for (const sale of sales) {
            const text = readAs(saleDescription(sale), undefined)
            if (sale.buyerId === undefined) {
                expect(text).toMatch(/^nobody bought the /)
            } else if (sale.price === 0 && sale.kind === AuctionKind.InitialOffering) {
                expect(text).toBe(`${NAMES[sale.buyerId]} took the ${sale.railroadId} share free`)
            } else {
                expect(text).toContain(NAMES[sale.buyerId])
                expect(text).toContain(`$${sale.price}`)
            }
        }
    })
})

describe('the winner line', () => {
    it('reads "wins" for another winner, "win" for the viewer and "share the win" on a tie', () => {
        expect(winVerb(['ann'], 'dana')).toBe('wins')
        expect(winVerb(['ann'], 'ann')).toBe('win')
        expect(winVerb(['ann', 'dana'], 'dana')).toBe('share the win')
    })
})

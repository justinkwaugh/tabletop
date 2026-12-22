import { describe, expect, it } from 'vitest'
import {
    ActionType,
    AnswerQuestion,
    Banner,
    CURRENT_OATH_REVISION,
    CampaignTargetKind,
    type ConspiracyPlay,
    type ConspiracyTake,
    ExileCitizen,
    HydratedAnswerQuestion,
    HydratedExileCitizen,
    MachineState,
    OathVisibility,
    PowerQuestionKind,
    type OathPlayerState,
    type PowerQuestion,
    type QuestionAnswer,
    HydratedMuster,
    HydratedPlayFacedownAdviser,
    HydratedSearch,
    HydratedSearchResolve,
    HydratedSelfExile,
    HydratedUseActionPower,
    IMPERIAL_WARBANDS,
    Muster,
    OathRevision,
    PlayFacedownAdviser,
    PlayerStatus,
    PowerChoiceKind,
    PowerTiming,
    Search,
    SearchPlay,
    SearchResolve,
    SearchSource,
    SelfExile,
    Suit,
    UseActionPower,
    ownWarbandOwner,
    powerIndexOf
} from '@tabletop/oath'
import {
    UNDESCRIBED,
    describeAction,
    phraseWarbandOwner,
    rowWarbandOwner
} from './actionDescription.js'
import { tokenParts } from './tokenText.js'
import { ActionSource, Color, type GameAction } from '@tabletop/common'
import { buildAction, openTurn, testBanners, testPlayer, testState } from '@tabletop/oath/testing'
import { siteName, slotLabel } from './names.js'
import { chronicleRowsOf, shownInHistory } from './chronicleHistory.js'

const nameOf = {
    player: (playerId: string) => ({ p1: 'Alice', p2: 'Bob', p3: 'Cass' })[playerId] ?? playerId,
    site: slotLabel,
    seats: ['p1', 'p2', 'p3']
}

function action(
    fields: { type: ActionType; playerId?: string } & Record<string, unknown>
): GameAction {
    return { id: 'a1', gameId: 'g1', source: ActionSource.User, ...fields }
}

// A registered card: a sentence names the card an action was taken on.
const CARD = 'denizen.beast.errand-boy'

/** Only each schema's required fields, so every sentence must survive missing metadata. */
const MINIMAL: Record<string, Record<string, unknown>> = {
    [ActionType.SetupChoice]: { siteId: 'c1', adviserCardId: 'x', discardOrder: [] },
    [ActionType.Travel]: { siteId: 'c1' },
    [ActionType.Muster]: { cardId: CARD },
    [ActionType.Trade]: { cardId: CARD, option: 'forFavor' },
    [ActionType.Search]: { drawFrom: SearchSource.WorldDeck },
    [ActionType.SearchResolve]: { keptCardId: 'x', discardOrder: [], play: 'adviser' },
    [ActionType.SearchSwap]: { swappedCardIds: ['x'] },
    [ActionType.Recover]: { target: { kind: 'relic', slotId: 's1' } },
    [ActionType.Campaign]: {
        defender: { kind: 'bandits' },
        targets: [],
        attackDice: 1
    },
    [ActionType.CampaignAttackPlans]: { plans: [] },
    [ActionType.CampaignDefend]: { plans: [] },
    [ActionType.UseRestPower]: { cardId: CARD, powerIndex: 0 },
    [ActionType.CampaignSacrifice]: { sacrifice: 0 },
    [ActionType.CampaignDefeatKills]: { kills: [] },
    [ActionType.CampaignSkullLosses]: { kills: [] },
    [ActionType.CampaignResolveVictory]: { placements: [], burnFavor: false },
    [ActionType.PlayFacedownAdviser]: { cardId: CARD, play: 'adviser' },
    [ActionType.UseActionPower]: { cardId: CARD },
    [ActionType.Peek]: { target: { kind: 'siteRelic', slotId: 's1' } },
    [ActionType.LetPeek]: { toPlayerId: 'p2', subject: { kind: 'reliquary', slotId: 'r1' } },
    [ActionType.MoveWarbands]: { move: { kind: 'siteToBoard' }, owner: 'p1', count: 1 },
    [ActionType.OfferCitizenship]: { exilePlayerId: 'p2', reliquarySlotId: 'r1' },
    [ActionType.ResolveCitizenshipOffer]: { granted: true },
    [ActionType.AnswerConsent]: { granted: true },
    [ActionType.AnswerQuestion]: { answer: { kind: 'exchange', accept: true } },
    [ActionType.ExileCitizen]: { citizenPlayerId: 'p2' },
    [ActionType.SelfExile]: {},
    [ActionType.ResolveWake]: { favorSteps: [] },
    [ActionType.EndActPhase]: {},
    [ActionType.ForgoFreeAction]: { metadata: { forgone: ActionType.Travel } },
    [ActionType.CompleteRest]: {},
    [ActionType.RollEndDie]: { metadata: { roll: 4, round: 6, threshold: 5 } },
    [ActionType.ResolveOathkeeper]: { chosenPlayerId: 'p2' },
    [ActionType.TransferOathkeeper]: { source: 'system', fromPlayerId: 'p2', toPlayerId: 'p1' },
    [ActionType.ClaimDealKept]: { dealId: 'd1' },
    [ActionType.LeaveDealUnconfirmed]: { dealId: 'd1' },
    [ActionType.ChooseOath]: { oathType: 'protection' },
    [ActionType.ChooseBoard]: { color: 'blue', metadata: { side: 'citizen' } },
    [ActionType.OfferChronicleCitizenship]: { exilePlayerIds: [] },
    [ActionType.AnswerChronicleCitizenship]: { accept: true },
    [ActionType.BuildOrRepairEdifice]: {},
    [ActionType.ChooseChronicleSuit]: { suit: 'order' },
    [ActionType.ChooseHealStack]: { suit: 'beast' },
    [ActionType.WriteChronicleStory]: { text: 'The Usurper held.' },
    [ActionType.SkipChronicleStory]: {},
    // R-8 — the steps the rules settle alone, each a System Action told by its own rows.
    [ActionType.ChronicleStart]: { source: 'system', winnerPlayerId: 'p1', rule: 'R-3.1' },
    [ActionType.ChronicleForcedVow]: { source: 'system' },
    [ActionType.ChronicleFlipCitizens]: { source: 'system' },
    [ActionType.ChronicleMap]: { source: 'system' },
    [ActionType.ChronicleSettleSuit]: { source: 'system' },
    [ActionType.ChronicleAddCards]: { source: 'system' },
    [ActionType.ChronicleHeal]: { source: 'system' },
    [ActionType.ChronicleDispossess]: { source: 'system' },
    [ActionType.ChronicleRelics]: { source: 'system' },
    [ActionType.ChronicleRebuild]: { source: 'system' }
}

describe('a history line names a site by its printed name', () => {
    const TRIBUNAL = 'site.plains'
    const board = () =>
        testState([testPlayer({ playerId: 'p1', color: Color.Red, siteId: 'c1' })], {
            siteCards: { c1: TRIBUNAL }
        })

    it('uses the site card faceup, and the region for a facedown site', () => {
        const state = board()
        expect(siteName(state, 'c1')).toBe('Plains')
        expect(siteName(state, 'p1')).toBe('a facedown site in the Provinces')
    })

    it('Setup, Travel and Campaign targets name the site through the resolver', () => {
        const printed: Record<string, string> = {
            'slot.provinces.2': 'Tribunal',
            'slot.cradle.0': 'Plains',
            'slot.hinterland.1': 'Mine'
        }
        const names = { ...nameOf, site: (slotId: string) => printed[slotId] }
        expect(
            describeAction(
                action({ type: ActionType.Travel, playerId: 'p1', siteId: 'slot.provinces.2' }),
                names
            )
        ).toContain('traveled to Tribunal')
        expect(
            describeAction(
                action({
                    type: ActionType.SetupChoice,
                    playerId: 'p1',
                    siteId: 'slot.cradle.0',
                    adviserCardId: 'x',
                    discardOrder: []
                }),
                names
            )
        ).toContain('started at Plains')
        expect(
            describeAction(
                action({
                    type: ActionType.Campaign,
                    playerId: 'p1',
                    defender: { kind: 'bandits' },
                    targets: [{ kind: 'site', siteId: 'slot.hinterland.1' }],
                    attackDice: 1,
                    plans: []
                }),
                names
            )
        ).toContain('for Mine')
    })

    it('a site id inside a power summary is named too', () => {
        const names = {
            ...nameOf,
            site: (slotId: string) => (slotId === 'slot.cradle.0' ? 'Plains' : slotId)
        }
        const line = describeAction(
            action({
                type: ActionType.UseRestPower,
                playerId: 'p1',
                cardId: 'denizen.discord.insomnia',
                powerIndex: 0,
                choices: [],
                metadata: { summary: 'moved to slot.cradle.0' }
            }),
            names
        )
        expect(line).toBe('rested with Insomnia: moved to Plains')
    })
})

describe('a skipped story has no History row (R-8)', () => {
    it('SkipChronicleStory alone of every action is left out', () => {
        for (const type of Object.values(ActionType)) {
            const shown = shownInHistory(action({ type, playerId: 'p1', ...MINIMAL[type] }))
            expect(shown, type).toBe(type !== ActionType.SkipChronicleStory)
        }
    })
})

describe('the history tab describes every action', () => {
    it('has a sentence for all 55 action types, or rows of its own, and reaches no fallback', () => {
        const types = Object.values(ActionType)
        // Pinned rather than read off the enum, so adding an action type fails here.
        expect(types).toHaveLength(55)

        for (const type of types) {
            const fields = MINIMAL[type]
            expect(fields, `no fixture for ${type}`).toBeDefined()
            // A chronicle step the rules settle alone is told by its rows, or by none (R-8).
            if (chronicleRowsOf(action({ type, ...fields })) !== undefined) continue
            const text = describeAction(action({ type, playerId: 'p1', ...fields }), nameOf)
            expect(text, `${type} fell through to the fallback`).not.toBe(UNDESCRIBED)
            expect(text.length, `${type} described as empty`).toBeGreaterThan(3)
        }
    })

    it('R-5.5.5 — the skulls’ losses name where they fell, one place or each place', () => {
        const names = {
            ...nameOf,
            site: (slotId: string) =>
                ({ 'slot.cradle.0': 'Plains', 'slot.cradle.1': 'River' })[slotId] ?? slotId
        }
        const board = { at: { kind: 'board', playerId: 'p1' }, owner: 'p1' }
        const at = (siteId: string) => ({ at: { kind: 'site', siteId }, owner: 'p1' })
        const losses = (killed: Array<Record<string, unknown>>) =>
            describeAction(
                action({
                    type: ActionType.CampaignSkullLosses,
                    playerId: 'p1',
                    kills: killed,
                    metadata: { killed }
                }),
                names
            )
        expect(losses([{ ...board, count: 2 }])).toBe('lost 2 to skulls, on their board')
        expect(
            losses([
                { ...board, count: 1 },
                { ...at('slot.cradle.0'), count: 1 },
                { ...at('slot.cradle.1'), count: 1 }
            ])
        ).toBe('lost 3 to skulls: 1 on their board, 1 at Plains, 1 at River')
    })

    it('R-10.2 — names the free action given up', () => {
        const forgo = (forgone: ActionType) =>
            describeAction(
                action({ type: ActionType.ForgoFreeAction, playerId: 'p1', metadata: { forgone } }),
                nameOf
            )
        expect(forgo(ActionType.Travel)).toBe('gave up the free Travel')
        expect(forgo(ActionType.Campaign)).toBe('gave up the free Campaign')
    })

    it('R-2.11-H1 — names who the title came from, or says nobody holds it', () => {
        const transfer = (fields: Record<string, unknown>) =>
            describeAction(
                action({ type: ActionType.TransferOathkeeper, source: 'system', ...fields }),
                nameOf
            )
        expect(transfer({ fromPlayerId: 'p2', toPlayerId: 'p1' })).toBe(
            'took the Oathkeeper title from Bob'
        )
        expect(transfer({ fromPlayerId: 'p1' })).toBe('lost the Oathkeeper title; nobody holds it')
    })

    it('R-3.3 — gives the end die’s roll', () => {
        expect(
            describeAction(
                action({
                    type: ActionType.RollEndDie,
                    playerId: 'p1',
                    metadata: { roll: 4, round: 6, threshold: 5 }
                }),
                nameOf
            )
        ).toBe('rolled the end die: 4')
    })

    it('R-5.1.2 — says a Search stopped on a Vision, from the public flag or the drawer’s own draw', () => {
        const search = (metadata: Record<string, unknown>) =>
            describeAction(
                action({
                    type: ActionType.Search,
                    playerId: 'p1',
                    drawFrom: SearchSource.WorldDeck,
                    metadata: { supplySpent: 3, cardsDrawn: 2, visionsDrawn: 3, ...metadata }
                }),
                nameOf,
                'p2'
            )
        expect(search({ stoppedOnVision: true })).toBe(
            'searched the world deck, spending 3 Supply; the draw stopped on a Vision'
        )
        expect(
            search({ draw: { drawnCardIds: [], stoppedOnVision: true, worldDeckExhausted: false } })
        ).toBe('searched the world deck, spending 3 Supply; the draw stopped on a Vision')
        expect(search({})).toBe('searched the world deck, spending 3 Supply')
    })

    it('R-7.1.4 — a Search names its toll: the favor, whom it went to and the card; a burned one; an older record as before', () => {
        const FORCED_LABOR = 'denizen.order.forced-labor'
        const search = (metadata: Record<string, unknown>) =>
            describeAction(
                action({
                    type: ActionType.Search,
                    playerId: 'p1',
                    drawFrom: SearchSource.WorldDeck,
                    metadata: { supplySpent: 2, cardsDrawn: 3, visionsDrawn: 0, ...metadata }
                }),
                nameOf,
                'p2'
            )
        expect(search({ tollsPaid: [`${FORCED_LABOR}: gave a favor to p3`] })).toBe(
            'searched the world deck, spending 2 Supply; paid Cass 1 favor (Forced Labor)'
        )
        expect(search({ tollsPaid: [`${FORCED_LABOR}: burned a favor for the bandits`] })).toBe(
            'searched the world deck, spending 2 Supply; burned 1 favor (Forced Labor)'
        )
        expect(
            search({ tollsPaid: [`${FORCED_LABOR}: gave a favor to p3`], stoppedOnVision: true })
        ).toBe(
            'searched the world deck, spending 2 Supply; paid Cass 1 favor (Forced Labor); the draw stopped on a Vision'
        )
        expect(search({ tollsPaid: ['not a toll note'] })).toBe(
            'searched the world deck, spending 2 Supply'
        )
        expect(search({})).toBe('searched the world deck, spending 2 Supply')
    })

    it('names the banners the spoils seized', () => {
        const spoils = (metadata: Record<string, unknown>) =>
            describeAction(
                action({
                    type: ActionType.CampaignResolveVictory,
                    playerId: 'p1',
                    placements: [],
                    burnFavor: false,
                    metadata: {
                        warbandsPlaced: 0,
                        seizeBurned: 0,
                        favorBurned: 0,
                        relicsTaken: [],
                        bannersSeized: [],
                        ...metadata
                    }
                }),
                nameOf
            )
        expect(
            spoils({ relicsTaken: ['relic.book-of-records'], bannersSeized: ['darkestSecret'] })
        ).toBe('took the spoils: took Book of Records; seized the Darkest Secret')
        expect(spoils({ bannersSeized: ['darkestSecret'] })).toBe(
            'took the spoils: seized the Darkest Secret'
        )
    })

    describe('a power row names its card, its printed cost, and what it did to whom', () => {
        const wolves = (actor: string, target: string, summary: string, viewer?: string) =>
            describeAction(
                action({
                    type: ActionType.UseActionPower,
                    playerId: actor,
                    cardId: 'denizen.beast.wolves',
                    powerIndex: 0,
                    metadata: { summary, targetPlayerId: target }
                }),
                nameOf,
                viewer
            )

        it('names another seat’s board, or “your” board for that seat', () => {
            expect(wolves('p1', 'p2', "killed a warband on p2's board")).toBe(
                "used Wolves, placing a secret on it: killed a warband on Bob's board"
            )
            expect(wolves('p1', 'p2', "killed a warband on p2's board", 'p2')).toBe(
                'used Wolves, placing a secret on it: killed a warband on your board'
            )
        })

        it('says “their own” for the actor’s board, “your own” to the actor', () => {
            expect(wolves('p1', 'p1', "killed a warband on p1's board", 'p2')).toBe(
                'used Wolves, placing a secret on it: killed a warband on their own board'
            )
            expect(wolves('p1', 'p1', "killed a warband on p1's board", 'p1')).toBe(
                'used Wolves, placing a secret on it: killed a warband on your own board'
            )
        })

        it('says plainly when nothing happened', () => {
            expect(wolves('p1', 'p2', "p2's board held no warbands")).toBe(
                "used Wolves, placing a secret on it: Bob's board held no warbands"
            )
        })

        it('names the seat a power took from', () => {
            const sleight = describeAction(
                action({
                    type: ActionType.UseActionPower,
                    playerId: 'p1',
                    cardId: 'denizen.discord.sleight-of-hand',
                    powerIndex: 0,
                    metadata: { summary: 'took 1 secret from p2', targetPlayerId: 'p2' }
                }),
                nameOf
            )
            expect(sleight).toBe(
                'used Sleight of Hand, placing a favor on it: took 1 secret from Bob'
            )
        })

        describe('Messenger’s row is worded from its own choices: each move’s warbands, from, to', () => {
            const MESSENGER = 'denizen.order.messenger'
            const sites = {
                ...nameOf,
                site: (slotId: string) =>
                    ({
                        'slot.cradle.0': 'Ancient City',
                        'slot.hinterland.1': 'Marshes',
                        c2: 'Steppe'
                    })[slotId] ?? slotId
            }
            const warbands = (
                at: { kind: 'board'; playerId: string } | { kind: 'site'; siteId: string },
                count: number,
                owner = 'p1'
            ) => ({ kind: PowerChoiceKind.Warbands, group: { at, owner, count } })
            const toSite = (siteId: string) => ({ kind: PowerChoiceKind.Site, siteId })
            const board = { kind: 'board' as const, playerId: 'p1' }
            const messenger = (choices: unknown[], summary: string) =>
                describeAction(
                    action({
                        type: ActionType.UseActionPower,
                        playerId: 'p1',
                        cardId: MESSENGER,
                        powerIndex: 0,
                        choices,
                        metadata: { summary }
                    }),
                    sites
                )

            it('names the sites as printed, "board" for the mover’s board, and the warbands as a count', () => {
                const row = messenger(
                    [
                        warbands({ kind: 'site', siteId: 'slot.cradle.0' }, 2),
                        warbands(board, 2),
                        toSite('slot.hinterland.1')
                    ],
                    'moved 2 slot.cradle.0 → board; 2 board → slot.hinterland.1'
                )
                expect(row).toBe(
                    'used Messenger, placing a favor on it: 2 warbands Ancient City → board; 2 warbands board → Marshes'
                )
                expect(
                    tokenParts(row, { warbands: true }).filter((part) => part.kind === 'warband')
                ).toHaveLength(2)
            })

            it('names Imperial warbands, and a single warband', () => {
                expect(
                    messenger(
                        [
                            warbands({ kind: 'site', siteId: 'c2' }, 1, IMPERIAL_WARBANDS),
                            toSite('slot.cradle.0')
                        ],
                        'moved 1 c2 → slot.cradle.0'
                    )
                ).toBe(
                    'used Messenger, placing a favor on it: 1 Imperial warband Steppe → Ancient City'
                )
            })

            it('rewords an older game’s record, a site left over after the last pair too', () => {
                expect(
                    messenger(
                        [warbands(board, 1), toSite('c2'), toSite('slot.cradle.0')],
                        'moved 1 board → c2'
                    )
                ).toBe('used Messenger, placing a favor on it: 1 warband board → Steppe')
            })

            it('names all 16 moves of a use, one clause each', () => {
                const sixteen = Array.from({ length: 16 }, (_, i) => [
                    warbands({ kind: 'site', siteId: i % 2 === 0 ? 'c2' : 'slot.cradle.0' }, 1),
                    toSite(i % 2 === 0 ? 'slot.cradle.0' : 'c2')
                ]).flat()
                const row = messenger(sixteen, 'moved …')
                expect(row.split('; ')).toHaveLength(16)
                expect(row.endsWith('1 warband Ancient City → Steppe')).toBe(true)
            })
        })

        it('names a Rest power’s card once and its bank by its printed name', () => {
            const rest = describeAction(
                action({
                    type: ActionType.UseRestPower,
                    playerId: 'p1',
                    cardId: 'denizen.order.vow-of-obedience',
                    powerIndex: 1,
                    metadata: { summary: 'Vow of Obedience: took 1 favor from the order bank' }
                }),
                nameOf
            )
            expect(rest).toBe('rested with Vow of Obedience: took 1 favor from the Order bank')
        })
    })

    describe('a power row names every seat in it, and only the viewer reads “you”', () => {
        const ENCHANTRESS_SWAP = (() => {
            const state = testState([
                testPlayer({
                    playerId: 'p1',
                    siteId: 'c1',
                    secrets: 1,
                    advisers: [{ cardId: 'denizen.discord.enchantress', faceUp: true }]
                }),
                testPlayer({
                    playerId: 'p2',
                    color: Color.Blue,
                    siteId: 'c1',
                    advisers: [{ cardId: 'denizen.beast.wolves', faceUp: true }]
                }),
                testPlayer({ playerId: 'p3', color: Color.Yellow, siteId: 'c1' })
            ])
            const use = new HydratedUseActionPower(
                buildAction(UseActionPower, {
                    playerId: 'p1',
                    cardId: 'denizen.discord.enchantress',
                    powerIndex: powerIndexOf('denizen.discord.enchantress', PowerTiming.Action),
                    choices: [{ kind: PowerChoiceKind.Card, cardId: 'denizen.beast.wolves' }]
                })
            )
            use.apply(state)
            return use.metadata?.summary ?? ''
        })()

        const names = {
            ...nameOf,
            site: (slotId: string) => (slotId === 'slot.cradle.0' ? 'Plains' : slotId)
        }
        const effect = (cardId: string, summary: string, viewer: string) => {
            const line = describeAction(
                action({
                    type: ActionType.UseActionPower,
                    playerId: 'p1',
                    cardId,
                    powerIndex: 0,
                    metadata: { summary }
                }),
                names,
                viewer
            )
            return line.slice(line.indexOf(': ') + 2)
        }

        // Alice (p1) acts; Bob (p2) is the seat acted on; Cass (p3) is a third seat.
        const ROWS: Array<{
            card: string
            summary: string
            actor: string
            target: string
            third: string
        }> = [
            {
                card: 'denizen.order.palanquin',
                summary:
                    "Palanquin: p1 and p2 went to slot.cradle.0, spending no Supply (Boiling Lake: killed 2 warbands on p2's board)",
                actor: "you and Bob went to Plains, spending no Supply (Boiling Lake: killed 2 warbands on Bob's board)",
                target: 'Alice and you went to Plains, spending no Supply (Boiling Lake: killed 2 warbands on your board)',
                third: "Alice and Bob went to Plains, spending no Supply (Boiling Lake: killed 2 warbands on Bob's board)"
            },
            {
                card: 'denizen.order.palanquin',
                summary:
                    "Palanquin: p1 went to slot.cradle.0; the Shrouded Wood's ruler chooses p2's destination",
                actor: "you went to Plains; the Shrouded Wood's ruler chooses Bob's destination",
                target: "Alice went to Plains; the Shrouded Wood's ruler chooses your destination",
                third: "Alice went to Plains; the Shrouded Wood's ruler chooses Bob's destination"
            },
            {
                card: 'denizen.arcane.dream-thief',
                summary: 'Dream Thief: swapped facedown advisers between p2 and p3',
                actor: 'swapped facedown advisers between Bob and Cass',
                target: 'swapped facedown advisers between you and Cass',
                third: 'swapped facedown advisers between Bob and you'
            },
            {
                card: 'denizen.arcane.dream-thief',
                summary: 'Dream Thief: both advisers belonged to p2, so nothing moved',
                actor: 'both advisers belonged to Bob, so nothing moved',
                target: 'both advisers belonged to you, so nothing moved',
                third: 'both advisers belonged to Bob, so nothing moved'
            },
            {
                card: 'denizen.arcane.inquisitor',
                summary: "Inquisitor: peeked at p2's adviser, not the Conspiracy; gave p2 1 favor",
                actor: "peeked at Bob's adviser, not the Conspiracy; gave Bob 1 favor",
                target: 'peeked at your adviser, not the Conspiracy; gave you 1 favor',
                third: "peeked at Bob's adviser, not the Conspiracy; gave Bob 1 favor"
            },
            {
                card: 'denizen.arcane.inquisitor',
                summary: "Inquisitor: p2's adviser is the Conspiracy — play it, or discard it",
                actor: "Bob's adviser is the Conspiracy — play it, or discard it",
                target: 'your adviser is the Conspiracy — play it, or discard it',
                third: "Bob's adviser is the Conspiracy — play it, or discard it"
            },
            {
                card: 'denizen.beast.pied-piper',
                summary: "Pied Piper: moved to p2's advisers and took 2 favor from p2",
                actor: "moved to Bob's advisers and took 2 favor from Bob",
                target: 'moved to your advisers and took 2 favor from you',
                third: "moved to Bob's advisers and took 2 favor from Bob"
            },
            {
                card: 'relic.whistle',
                summary: 'Whistle: p2 travelled to slot.cradle.0, gaining 1 secret',
                actor: 'Bob traveled to Plains, gaining 1 secret',
                target: 'you traveled to Plains, gaining 1 secret',
                third: 'Bob traveled to Plains, gaining 1 secret'
            },
            {
                card: 'denizen.discord.enchantress',
                summary: ENCHANTRESS_SWAP,
                actor: "Enchantress went to Bob's advisers; Wolves to your own advisers",
                target: "Enchantress went to your advisers; Wolves to Alice's advisers",
                third: "Enchantress went to Bob's advisers; Wolves to Alice's advisers"
            },
            {
                card: 'relic.whistle',
                summary: 'Whistle: p2 cannot travel to slot.cradle.0',
                actor: 'Bob cannot travel to Plains',
                target: 'you cannot travel to Plains',
                third: 'Bob cannot travel to Plains'
            },
            {
                card: 'denizen.arcane.witchs-bargain',
                summary:
                    "Witch's Bargain: with p2, gave 1 secrets for 2 favor and 0 favor for 0 secrets",
                actor: 'with Bob, gave 1 secret for 2 favor and 0 favor for 0 secrets',
                target: 'with you, gave 1 secret for 2 favor and 0 favor for 0 secrets',
                third: 'with Bob, gave 1 secret for 2 favor and 0 favor for 0 secrets'
            },
            {
                card: 'denizen.arcane.witchs-bargain',
                summary:
                    "Witch's Bargain: with p2, gave 1 secrets for 2 favor and 0 favor for 0 secrets; with p3, gave 0 secrets for 0 favor and 2 favor for 1 secrets",
                actor: 'with Bob, gave 1 secret for 2 favor and 0 favor for 0 secrets; with Cass, gave 0 secrets for 0 favor and 2 favor for 1 secret',
                target: 'with you, gave 1 secret for 2 favor and 0 favor for 0 secrets; with Cass, gave 0 secrets for 0 favor and 2 favor for 1 secret',
                third: 'with Bob, gave 1 secret for 2 favor and 0 favor for 0 secrets; with you, gave 0 secrets for 0 favor and 2 favor for 1 secret'
            },
            {
                // From revision 32: the steps in order, and only the exchanges made.
                card: 'denizen.arcane.witchs-bargain',
                summary:
                    "Witch's Bargain: gave p2 1 secrets for 2 favor, then gave p3 2 favor for 1 secrets",
                actor: 'gave Bob 1 secret for 2 favor, then gave Cass 2 favor for 1 secret',
                target: 'gave you 1 secret for 2 favor, then gave Cass 2 favor for 1 secret',
                third: 'gave Bob 1 secret for 2 favor, then gave you 2 favor for 1 secret'
            },
            {
                card: 'denizen.arcane.witchs-bargain',
                summary:
                    "Witch's Bargain: gave p2 1 secrets for 2 favor, then gave p3 2 favor for 1 secrets, then gave p2 2 secrets for 4 favor, then gave p2 2 favor for 1 secrets",
                actor: 'gave Bob 1 secret for 2 favor, then gave Cass 2 favor for 1 secret, then gave Bob 2 secrets for 4 favor, then gave Bob 2 favor for 1 secret',
                target: 'gave you 1 secret for 2 favor, then gave Cass 2 favor for 1 secret, then gave you 2 secrets for 4 favor, then gave you 2 favor for 1 secret',
                third: 'gave Bob 1 secret for 2 favor, then gave you 2 favor for 1 secret, then gave Bob 2 secrets for 4 favor, then gave Bob 2 favor for 1 secret'
            },
            {
                card: 'denizen.discord.relic-thief',
                summary: 'Relic Thief: rolled 1 shields; relic.brass-horse stayed with p2',
                actor: 'rolled 1 shield; Brass Horse stayed with Bob',
                target: 'rolled 1 shield; Brass Horse stayed with you',
                third: 'rolled 1 shield; Brass Horse stayed with Bob'
            },
            {
                card: 'denizen.arcane.terror-spells',
                summary: "Terror Spells: killed 2 warbands in p1's region",
                actor: 'killed 2 warbands in your own region',
                target: 'killed 2 warbands in their own region',
                third: 'killed 2 warbands in their own region'
            },
            {
                card: 'denizen.hearth.a-round-of-ale',
                summary:
                    "A Round of Ale: returned 3 favor to the banks and 2 secrets to p1's board",
                actor: 'returned 3 favor to the banks and 2 secrets to your own board',
                target: 'returned 3 favor to the banks and 2 secrets to their own board',
                third: 'returned 3 favor to the banks and 2 secrets to their own board'
            },
            {
                card: 'denizen.nomad.oracle',
                summary:
                    'Oracle: drew the next Vision; keep it or discard it as if p1 had searched',
                actor: 'drew the next Vision; keep it or discard it as if you had searched',
                target: 'drew the next Vision; keep it or discard it as if Alice had searched',
                third: 'drew the next Vision; keep it or discard it as if Alice had searched'
            }
        ]

        it.each(ROWS)('$summary', (row) => {
            expect(effect(row.card, row.summary, 'p1')).toBe(row.actor)
            expect(effect(row.card, row.summary, 'p2')).toBe(row.target)
            expect(effect(row.card, row.summary, 'p3')).toBe(row.third)
        })

        it('prints a display name as written, even one with replacement patterns in it', () => {
            const odd = "B$&b $' $$ $1"
            const named = {
                ...names,
                player: (playerId: string) => (playerId === 'p2' ? odd : nameOf.player(playerId))
            }
            const line = describeAction(
                action({
                    type: ActionType.UseActionPower,
                    playerId: 'p1',
                    cardId: 'denizen.beast.pied-piper',
                    powerIndex: 0,
                    metadata: {
                        summary: "Pied Piper: moved to p2's advisers and took 2 favor from p2"
                    }
                }),
                named,
                'p3'
            )
            expect(line).toContain(`moved to ${odd}'s advisers and took 2 favor from ${odd}`)
        })
    })

    describe('an answer row names every seat in it, and only the viewer reads “you”', () => {
        const SHROUDED_WOOD = 'site.shrouded-wood'
        const RELIC = 'relic.cup-of-plenty'

        // Alice (p1) answers; Bob (p2) is the other seat the answer names; Cass (p3) is a third seat.
        function answered(
            question: PowerQuestion,
            answer: QuestionAnswer,
            setup: {
                p1?: Partial<OathPlayerState>
                p3?: Partial<OathPlayerState>
                denizensBySite?: Record<string, string[]>
            } = {}
        ): string {
            const state = testState(
                [
                    testPlayer({ playerId: 'p1', siteId: 'c1', favor: 4, ...setup.p1 }),
                    testPlayer({ playerId: 'p2', color: Color.Blue, siteId: 'c1', favor: 4 }),
                    testPlayer({ playerId: 'p3', color: Color.Yellow, siteId: 'c1', ...setup.p3 })
                ],
                {
                    siteCards: { c1: SHROUDED_WOOD, c2: 'site.plains', h1: 'site.mountain' },
                    denizensBySite: { c1: [], c2: [], h1: [], ...setup.denizensBySite }
                }
            )
            state.pendingQuestions = {
                queue: [question],
                askingPlayerId: 'p2',
                resumeMachineState: MachineState.ActPhase
            }
            const answer_ = new HydratedAnswerQuestion(
                buildAction(AnswerQuestion, { playerId: 'p1', answer })
            )
            answer_.apply(state)
            return answer_.metadata?.summary ?? ''
        }

        const row = (cardId: string, summary: string, viewer: string, names = nameOf) => {
            const line = describeAction(
                action({
                    type: ActionType.AnswerQuestion,
                    playerId: 'p1',
                    answer: { kind: PowerQuestionKind.Exchange, accept: true },
                    metadata: {
                        cardId,
                        kind: PowerQuestionKind.Exchange,
                        summary,
                        resumeMachineState: MachineState.ActPhase,
                        last: true
                    }
                }),
                names,
                viewer
            )
            return line.slice(line.indexOf(': ') + 2)
        }

        const ROWS: Array<{
            name: string
            card: string
            summary: () => string
            answerer: string
            other: string
            third: string
        }> = [
            {
                name: 'Shrouded Wood: the ruler sends the traveler',
                card: SHROUDED_WOOD,
                summary: () =>
                    answered(
                        {
                            kind: PowerQuestionKind.ShroudedWoodDestination,
                            cardId: SHROUDED_WOOD,
                            askedPlayerId: 'p1',
                            travelerPlayerId: 'p2',
                            fromSiteId: 'c1'
                        },
                        { kind: PowerQuestionKind.ShroudedWoodDestination, siteId: 'c2' }
                    ),
                answerer: 'sent Bob to c2',
                other: 'sent you to c2',
                third: 'sent Bob to c2'
            },
            {
                name: 'an exchange refused',
                card: 'denizen.nomad.the-gathering',
                summary: () =>
                    answered(
                        {
                            kind: PowerQuestionKind.Exchange,
                            cardId: 'denizen.nomad.the-gathering',
                            askedPlayerId: 'p1',
                            proposerPlayerId: 'p2',
                            terms: {}
                        },
                        { kind: PowerQuestionKind.Exchange, accept: false }
                    ),
                answerer: "refused Bob's exchange",
                other: 'refused your exchange',
                third: "refused Bob's exchange"
            },
            {
                name: 'an exchange proposed',
                card: 'denizen.nomad.the-gathering',
                summary: () =>
                    answered(
                        {
                            kind: PowerQuestionKind.GatheringFloor,
                            cardId: 'denizen.nomad.the-gathering',
                            askedPlayerId: 'p1',
                            siteId: 'c1'
                        },
                        {
                            kind: PowerQuestionKind.GatheringFloor,
                            proposal: { withPlayerId: 'p2', terms: { fromProposer: { favor: 1 } } }
                        }
                    ),
                answerer: 'proposed an exchange to Bob',
                other: 'proposed an exchange to you',
                third: 'proposed an exchange to Bob'
            },
            {
                name: 'a relic let go rather than paid for',
                card: 'denizen.discord.blackmail',
                summary: () =>
                    answered(
                        {
                            kind: PowerQuestionKind.PayOrLoseRelic,
                            cardId: 'denizen.discord.blackmail',
                            askedPlayerId: 'p1',
                            takerPlayerId: 'p2',
                            relicCardId: RELIC,
                            price: 2
                        },
                        { kind: PowerQuestionKind.PayOrLoseRelic, pay: false },
                        { p1: { relicIds: [RELIC] } }
                    ),
                answerer: 'let Bob take Cup of Plenty',
                other: 'let you take Cup of Plenty',
                third: 'let Bob take Cup of Plenty'
            },
            {
                name: 'a Sneak Attack passed on',
                card: 'denizen.discord.sneak-attack',
                summary: () =>
                    answered(
                        {
                            kind: PowerQuestionKind.SneakAttack,
                            cardId: 'denizen.discord.sneak-attack',
                            askedPlayerId: 'p1',
                            defenderPlayerId: 'p2'
                        },
                        { kind: PowerQuestionKind.SneakAttack, campaign: false }
                    ),
                answerer: 'passed on a Sneak Attack against Bob',
                other: 'passed on a Sneak Attack against you',
                third: 'passed on a Sneak Attack against Bob'
            },
            {
                name: 'a free travel whose site hurts the answerer',
                card: 'relic.brass-horse',
                summary: () =>
                    answered(
                        {
                            kind: PowerQuestionKind.TravelFreeTo,
                            cardId: 'relic.brass-horse',
                            askedPlayerId: 'p1',
                            siteIds: ['c2']
                        },
                        { kind: PowerQuestionKind.TravelFreeTo, siteId: 'c2' },
                        {
                            p1: { warbandsOnBoard: { p1: 3 } },
                            denizensBySite: { c2: ['denizen.discord.boiling-lake'] }
                        }
                    ),
                answerer:
                    'traveled to c2 for no Supply (Boiling Lake: killed 2 warbands on your own board)',
                other: 'traveled to c2 for no Supply (Boiling Lake: killed 2 warbands on their own board)',
                third: 'traveled to c2 for no Supply (Boiling Lake: killed 2 warbands on their own board)'
            },
            {
                name: 'a relic kept, and a Relic Thief who cannot roll for it',
                card: 'relic.cup-of-plenty',
                summary: () =>
                    answered(
                        {
                            kind: PowerQuestionKind.KeepOrBottomRelic,
                            cardId: RELIC,
                            askedPlayerId: 'p1',
                            relicCardId: RELIC
                        },
                        { kind: PowerQuestionKind.KeepOrBottomRelic, keep: true },
                        {
                            p1: {
                                advisers: [{ cardId: 'denizen.nomad.lost-tongue', faceUp: true }]
                            },
                            p3: {
                                advisers: [{ cardId: 'denizen.discord.relic-thief', faceUp: true }]
                            }
                        }
                    ),
                answerer:
                    "took Cup of Plenty (Relic Thief: Cass cannot use Relic Thief: Lost Tongue: its holder's relics and banners cannot be taken without ruling a nomad card)",
                other: "took Cup of Plenty (Relic Thief: Cass cannot use Relic Thief: Lost Tongue: its holder's relics and banners cannot be taken without ruling a nomad card)",
                third: "took Cup of Plenty (Relic Thief: you cannot use Relic Thief: Lost Tongue: its holder's relics and banners cannot be taken without ruling a nomad card)"
            },
            {
                name: 'the Conspiracy played with a take',
                card: 'denizen.arcane.inquisitor',
                summary: () => 'played the Conspiracy and took from p2',
                answerer: 'played the Conspiracy and took from Bob',
                other: 'played the Conspiracy and took from you',
                third: 'played the Conspiracy and took from Bob'
            },
            {
                name: 'the Conspiracy played as an adviser, facedown',
                card: 'denizen.arcane.inquisitor',
                summary: () =>
                    answered(
                        {
                            kind: PowerQuestionKind.PlayOrDiscardConspiracy,
                            cardId: 'denizen.arcane.inquisitor',
                            askedPlayerId: 'p1',
                            holderPlayerId: 'p3',
                            index: 0
                        },
                        {
                            kind: PowerQuestionKind.PlayOrDiscardConspiracy,
                            play: true,
                            facedown: true
                        },
                        { p3: { advisers: [{ cardId: 'vision.conspiracy', faceUp: false }] } }
                    ),
                answerer: 'played the Conspiracy as an adviser, facedown',
                other: 'played the Conspiracy as an adviser, facedown',
                third: 'played the Conspiracy as an adviser, facedown'
            },
            {
                name: 'a Relic Thief roll that failed',
                card: 'denizen.discord.relic-thief',
                summary: () => `Relic Thief: rolled 1 shields; ${RELIC} stayed with p2`,
                answerer: 'rolled 1 shield; Cup of Plenty stayed with Bob',
                other: 'rolled 1 shield; Cup of Plenty stayed with you',
                third: 'rolled 1 shield; Cup of Plenty stayed with Bob'
            },
            {
                name: 'a Jinx reroll declined on a Relic Thief roll that took',
                card: 'denizen.arcane.jinx',
                summary: () =>
                    `kept the roll; Relic Thief: rolled no shields and took ${RELIC} from p2`,
                answerer:
                    'kept the roll; Relic Thief: rolled no shields and took Cup of Plenty from Bob',
                other: 'kept the roll; Relic Thief: rolled no shields and took Cup of Plenty from you',
                third: 'kept the roll; Relic Thief: rolled no shields and took Cup of Plenty from Bob'
            }
        ]

        it.each(ROWS)('$name', (entry) => {
            const summary = entry.summary()
            expect(row(entry.card, summary, 'p1')).toBe(entry.answerer)
            expect(row(entry.card, summary, 'p2')).toBe(entry.other)
            expect(row(entry.card, summary, 'p3')).toBe(entry.third)
        })

        it('names the traveler in a recorded Shrouded Wood answer instead of printing their id', () => {
            const traveler = 'fkylqsgcyczM0R0_40ImG'
            const names = {
                player: (playerId: string) =>
                    playerId === traveler ? 'Dana' : nameOf.player(playerId),
                site: (slotId: string) => (slotId === 'slot.cradle.0' ? 'The Tribunal' : slotId),
                seats: ['p1', traveler]
            }
            const line = (viewer: string) =>
                describeAction(
                    action({
                        type: ActionType.AnswerQuestion,
                        playerId: 'p1',
                        answer: {
                            kind: PowerQuestionKind.ShroudedWoodDestination,
                            siteId: 'slot.cradle.0'
                        },
                        metadata: {
                            cardId: SHROUDED_WOOD,
                            kind: PowerQuestionKind.ShroudedWoodDestination,
                            summary: `sent ${traveler} to slot.cradle.0`,
                            resumeMachineState: MachineState.ActPhase,
                            last: true
                        }
                    }),
                    names,
                    viewer
                )
            expect(line('p1')).toBe('Shrouded Wood: sent Dana to The Tribunal')
            expect(line(traveler)).toBe('Shrouded Wood: sent you to The Tribunal')
        })

        it('names an id that begins another seat’s id as its own seat', () => {
            const names = {
                ...nameOf,
                player: (playerId: string) => ({ p1: 'Alice', p10: 'Jo' })[playerId] ?? playerId,
                seats: ['p1', 'p10']
            }
            expect(row(SHROUDED_WOOD, 'sent p10 to c2', 'p1', names)).toBe('sent Jo to c2')
            expect(row(SHROUDED_WOOD, 'sent p10 to c2', 'p10', names)).toBe('sent you to c2')
        })

        it('prints a display name as written, even one with replacement patterns in it', () => {
            const odd = "B$&b $' $$ $1"
            const names = {
                ...nameOf,
                player: (playerId: string) => (playerId === 'p2' ? odd : nameOf.player(playerId))
            }
            expect(row(SHROUDED_WOOD, "refused p2's exchange", 'p3', names)).toBe(
                `refused ${odd}'s exchange`
            )
        })

        it('keeps the “you” an older record was written with', () => {
            const summary =
                "took relic.cup-of-plenty (Relic Thief: p3 cannot use Relic Thief: Lost Tongue: you cannot take its holder's relics or banners without ruling a nomad card)"
            expect(row(RELIC, summary, 'p2')).toBe(
                "took Cup of Plenty (Relic Thief: Cass cannot use Relic Thief: Lost Tongue: you cannot take its holder's relics or banners without ruling a nomad card)"
            )
        })
    })

    it('names players rather than printing their ids', () => {
        expect(
            describeAction(
                action({ type: ActionType.ExileCitizen, playerId: 'p1', citizenPlayerId: 'p2' }),
                nameOf
            )
        ).toBe('exiled Bob')
    })

    it('R-4.1.3 — says when the title flipped to Usurper', () => {
        const text = describeAction(
            action({
                type: ActionType.ResolveWake,
                playerId: 'p1',
                favorSteps: [],
                metadata: { flippedToUsurper: true }
            }),
            nameOf
        )
        expect(text).toContain('Usurper')
    })

    it('R-4.1.1, R-4.1.4 — the Wake says each People’s Favor step and the site’s take, from its own record', () => {
        const wake = (fields: Record<string, unknown>) =>
            describeAction(
                action({ type: ActionType.ResolveWake, playerId: 'p1', ...fields }),
                nameOf
            )
        expect(
            wake({
                favorSteps: [{ kind: 'place' }, { kind: 'return', toSuit: Suit.Order }],
                sitePowerTake: 'secret'
            })
        ).toBe(
            'began the turn; placed 1 favor on the People’s Favor; returned 1 favor to the Order bank; took 1 secret from their site'
        )
        expect(wake({ favorSteps: [], sitePowerTake: 'favor' })).toBe(
            'began the turn; took 1 favor from their site'
        )
        expect(wake({ favorSteps: [{ kind: 'place' }], metadata: { flippedToMob: true } })).toBe(
            'began the turn; placed 1 favor on the People’s Favor; the People’s Favor flipped to Mob'
        )
    })

    it('R-4.1.2 — a Wake that won the game took nothing from the site', () => {
        expect(
            describeAction(
                action({
                    type: ActionType.ResolveWake,
                    playerId: 'p1',
                    favorSteps: [],
                    sitePowerTake: 'favor',
                    metadata: { wonBy: 'R-3.1' }
                }),
                nameOf
            )
        ).toBe('began the turn')
    })

    it('never says "their" about the acting player', () => {
        // Listed, not banned by regex: a Campaign's "their" is the defender's.
        const cases: Array<[ActionType, Record<string, unknown>, string]> = [
            [ActionType.ResolveWake, { favorSteps: [] }, 'began the turn'],
            [ActionType.EndActPhase, {}, 'ended the Act Phase'],
            [
                ActionType.SetupChoice,
                { siteId: 'c1', adviserCardId: 'x', discardOrder: [] },
                'started at c1 and kept a card facedown'
            ],
            [
                ActionType.MoveWarbands,
                { move: { kind: 'siteToBoard' }, owner: 'p1', count: 2 },
                'moved 2 warbands from site to board'
            ],
            [
                ActionType.MoveWarbands,
                { move: { kind: 'boardToSite' }, owner: 'p2', count: 2 },
                "moved 2 of Bob's warbands from board to site"
            ]
        ]
        for (const [type, fields, expected] of cases) {
            expect(describeAction(action({ type, playerId: 'p1', ...fields }), nameOf)).toBe(
                expected
            )
        }
    })

    it('R-9.4 — names a shown adviser only to a viewer who saw it', () => {
        const shown = { type: ActionType.LetPeek, playerId: 'p1', toPlayerId: 'p2' }
        expect(
            describeAction(
                action({ ...shown, subject: { kind: 'adviser', cardId: CARD } }),
                nameOf,
                'p2'
            )
        ).toBe('let Bob peek at Errand Boy')
        expect(
            describeAction(
                action({ ...shown, subject: { kind: 'adviser', cardId: CARD } }),
                nameOf,
                'p3'
            )
        ).toBe('let Bob peek at a facedown adviser')
        expect(describeAction(action({ ...shown, subject: { kind: 'adviser' } }), nameOf)).toBe(
            'let Bob peek at a facedown adviser'
        )
    })

    it('R-6.6.1 — names a Reliquary relic to the Exile shown it, not to the Scepter holder', () => {
        const relic = action({
            type: ActionType.LetPeek,
            playerId: 'p1',
            toPlayerId: 'p2',
            subject: { kind: 'reliquary', slotId: 'reliquary.0' },
            metadata: { relicCardId: 'relic.brass-horse' }
        })
        expect(describeAction(relic, nameOf, 'p2')).toMatch(/\(Brass Horse\)$/)
        expect(describeAction(relic, nameOf, 'p1')).not.toMatch(/\(/)
        expect(describeAction(relic, nameOf, 'p3')).not.toMatch(/\(/)
    })

    it('pluralises warbands', () => {
        expect(
            describeAction(
                action({
                    type: ActionType.MoveWarbands,
                    playerId: 'p1',
                    move: { kind: 'boardToSite' },
                    owner: IMPERIAL_WARBANDS,
                    count: 1
                }),
                nameOf
            )
        ).toBe('moved 1 Imperial warband from board to site')
    })

    it('R-5.6.2 — names the site a Travel revealed, and its relics', () => {
        expect(
            describeAction(
                action({
                    type: ActionType.Travel,
                    playerId: 'p1',
                    siteId: 'slot.cradle.1',
                    metadata: {
                        supplySpent: 1,
                        supplyRemaining: 6,
                        revealedSiteCardId: 'site.mine',
                        relicsRevealed: 1
                    }
                }),
                nameOf
            )
        ).toBe('traveled to Cradle 2, spending 1 Supply; revealed Mine and 1 facedown relic')
    })

    it('Second Wind out of turn — the free Travel and Campaign end "(free, Second Wind)"', () => {
        const SECOND_WIND = 'denizen.discord.second-wind'
        const travelled = describeAction(
            action({
                type: ActionType.Travel,
                playerId: 'p1',
                siteId: 'slot.cradle.1',
                metadata: { supplySpent: 0, supplyRemaining: 0, freeActionOf: SECOND_WIND }
            }),
            nameOf
        )
        expect(travelled).toBe('traveled to Cradle 2 (free, Second Wind)')
        const campaigned = describeAction(
            action({
                type: ActionType.Campaign,
                playerId: 'p1',
                defender: { kind: 'player', playerId: 'p2' },
                targets: [{ kind: CampaignTargetKind.PawnAndFavor }],
                attackDice: 0,
                metadata: { supplySpent: 0, freeActionOf: SECOND_WIND, awaitingAllies: true }
            }),
            nameOf
        )
        expect(campaigned).toMatch(
            /^campaigned against Bob for .+ \(free, Second Wind\); Citizens may join the defense$/
        )
    })

    describe('R-10.2 — a free action names the card that granted it, as Second Wind’s does', () => {
        const travel = (metadata: Record<string, unknown>) =>
            describeAction(
                action({
                    type: ActionType.Travel,
                    playerId: 'p1',
                    siteId: 'slot.provinces.1',
                    metadata: { supplySpent: 0, supplyRemaining: 4, ...metadata }
                }),
                nameOf
            )
        const campaign = (
            metadata: Record<string, unknown>,
            plans: { cardId: string; powerIndex: number }[] = []
        ) =>
            describeAction(
                action({
                    type: ActionType.Campaign,
                    playerId: 'p1',
                    defender: { kind: 'player', playerId: 'p2' },
                    targets: [{ kind: CampaignTargetKind.PawnAndFavor }],
                    attackDice: 3,
                    plans,
                    metadata: { supplySpent: 0, ...metadata }
                }),
                nameOf
            )

        it('a free Travel: "traveled to Provinces 2 (free, Brass Horse)"', () => {
            expect(travel({ freeActionOf: 'relic.brass-horse' })).toBe(
                'traveled to Provinces 2 (free, Brass Horse)'
            )
        })

        it.each([
            ['denizen.order.knights-errant', 'Knights Errant'],
            ['denizen.order.hunting-party', 'Hunting Party'],
            ['denizen.order.captains', 'Captains'],
            ['denizen.beast.wild-allies', 'Wild Allies'],
            ['denizen.discord.second-wind', 'Second Wind']
        ])('a free Campaign granted by %s ends "(free, %s)"', (cardId, name) => {
            expect(campaign({ freeActionOf: cardId })).toBe(
                `campaigned against Bob for their pawn and favor (free, ${name})`
            )
        })

        it('a Sneak Attack reads "(Sneak Attack, free)" after its plans: "…, using Second Wind (Sneak Attack, free)"', () => {
            const SECOND_WIND = 'denizen.discord.second-wind'
            expect(campaign({ sneakAttack: true })).toBe(
                'campaigned against Bob for their pawn and favor (Sneak Attack, free)'
            )
            expect(
                campaign({ sneakAttack: true }, [
                    {
                        cardId: SECOND_WIND,
                        powerIndex: powerIndexOf(SECOND_WIND, PowerTiming.BattlePlan)
                    }
                ])
            ).toBe(
                'campaigned against Bob for their pawn and favor, using Second Wind (Sneak Attack, free)'
            )
        })

        it('a game from before the record (no card, no Sneak Attack mark) reads as it always has', () => {
            expect(travel({})).toBe('traveled to Provinces 2')
            expect(campaign({})).toBe('campaigned against Bob for their pawn and favor')
        })
    })

    describe('R-7.1.4 — a Travel names each toll it paid and a secret it flipped', () => {
        const travel = (metadata: Record<string, unknown>) =>
            describeAction(
                action({
                    type: ActionType.Travel,
                    playerId: 'p1',
                    siteId: 'slot.provinces.1',
                    metadata: { supplySpent: 2, supplyRemaining: 4, ...metadata }
                }),
                nameOf
            )

        it('a toll given to a player names them and the card', () => {
            expect(travel({ tollsPaid: ['denizen.order.toll-roads: gave a favor to p2'] })).toBe(
                'traveled to Provinces 2, spending 2 Supply; paid Bob 1 favor (Toll Roads)'
            )
        })

        it('a toll the bandits rule is burned', () => {
            expect(
                travel({ tollsPaid: ['denizen.order.toll-roads: burned a favor for the bandits'] })
            ).toBe('traveled to Provinces 2, spending 2 Supply; burned 1 favor (Toll Roads)')
        })

        it('two tolls are two clauses, in the record’s order', () => {
            expect(
                travel({
                    tollsPaid: [
                        'denizen.order.toll-roads: gave a favor to p2',
                        'denizen.nomad.way-station: gave a favor to p3'
                    ]
                })
            ).toBe(
                'traveled to Provinces 2, spending 2 Supply; paid Bob 1 favor (Toll Roads); paid Cass 1 favor (Way Station)'
            )
        })

        it('a flipped secret is named after the tolls', () => {
            expect(travel({ secretFlipped: true })).toBe(
                'traveled to Provinces 2, spending 2 Supply; flipped 1 secret'
            )
        })

        it('a note of another shape is not printed, and a record without tolls reads as before', () => {
            expect(travel({ tollsPaid: ['something else'] })).toBe(
                'traveled to Provinces 2, spending 2 Supply'
            )
            expect(travel({})).toBe('traveled to Provinces 2, spending 2 Supply')
        })
    })

    it('describes an action that has no metadata yet', () => {
        expect(() =>
            describeAction(
                action({ type: ActionType.Travel, playerId: 'p1', siteId: 'c1' }),
                nameOf
            )
        ).not.toThrow()
        expect(
            describeAction(
                action({ type: ActionType.Travel, playerId: 'p1', siteId: 'c1' }),
                nameOf
            )
        ).toBe('traveled to c1')
    })

    describe('R-9.4 — never names a card the game did not show', () => {
        // Checked by absence, not exact strings, so a rewording cannot bring the card back.
        const HIDDEN = 'denizen.order.secret-police'
        // Lines print a card's name, never its id.
        const SHOWN = 'Secret Police'

        it('R-1.23.2 — the setup adviser is kept facedown, so it is never named', () => {
            const line = describeAction(
                action({
                    type: ActionType.SetupChoice,
                    playerId: 'p1',
                    siteId: 'slot.cradle.0',
                    adviserCardId: HIDDEN,
                    discardOrder: ['a', 'b'],
                    metadata: { discardPileRegion: 'provinces' }
                }),
                nameOf
            )
            expect(line).not.toContain(SHOWN)
            expect(line).toContain('facedown')
        })

        it('R-5.1.4.II — a facedown adviser is not named, a faceup one is', () => {
            const facedown = describeAction(
                action({
                    type: ActionType.SearchResolve,
                    playerId: 'p1',
                    keptCardId: HIDDEN,
                    discardOrder: [],
                    play: SearchPlay.Adviser,
                    faceUp: false
                }),
                nameOf
            )
            expect(facedown).not.toContain(SHOWN)

            const faceup = describeAction(
                action({
                    type: ActionType.SearchResolve,
                    playerId: 'p1',
                    keptCardId: HIDDEN,
                    discardOrder: [],
                    play: SearchPlay.Adviser,
                    faceUp: true,
                    metadata: { playedCardId: HIDDEN }
                }),
                nameOf
            )
            expect(faceup).toContain(SHOWN)
        })

        it('R-5.1.4, R-10.5 — the discards: the region and count for everyone, the cards for the searcher alone', () => {
            const resolve = (metadata: Record<string, unknown>) =>
                action({
                    type: ActionType.SearchResolve,
                    playerId: 'p1',
                    keptCardId: 'x',
                    discardOrder: [],
                    play: SearchPlay.Adviser,
                    metadata: { discardedCount: 2, discardPileRegion: 'cradle', ...metadata }
                })
            const seen = resolve({ discardedCardIds: [HIDDEN, HIDDEN] })
            expect(describeAction(seen, nameOf, 'p1')).toContain(
                `${SHOWN}, ${SHOWN} went to the Cradle discard pile`
            )
            const projected = resolve({})
            expect(describeAction(projected, nameOf, 'p2')).toContain(
                '2 cards went to the Cradle discard pile'
            )
            expect(describeAction(seen, nameOf, 'p2')).not.toContain(SHOWN)
            expect(
                describeAction(
                    resolve({
                        discardedCardIds: [HIDDEN],
                        discardedCount: 1,
                        discardToWorldDeck: true
                    }),
                    nameOf,
                    'p2'
                )
            ).toContain('1 card went to the bottom of the world deck')
            expect(
                describeAction(resolve({ discardedCardIds: [], discardedCount: 0 }), nameOf, 'p1')
            ).not.toContain('went to')
        })

        it('R-5.1.4 — a card kept and then discarded is never named', () => {
            const line = describeAction(
                action({
                    type: ActionType.SearchResolve,
                    playerId: 'p1',
                    keptCardId: HIDDEN,
                    discardOrder: [],
                    play: SearchPlay.Discard
                }),
                nameOf
            )
            expect(line).not.toContain(SHOWN)
        })

        it('R-5.1.4.I — a card played to a site is named; it is on the board', () => {
            const line = describeAction(
                action({
                    type: ActionType.SearchResolve,
                    playerId: 'p1',
                    keptCardId: HIDDEN,
                    discardOrder: [],
                    play: SearchPlay.Site,
                    metadata: { playedCardId: HIDDEN }
                }),
                nameOf
            )
            expect(line).toContain(SHOWN)
        })

        it('R-6.1 — turning a facedown adviser faceup names it; discarding it does not', () => {
            expect(
                describeAction(
                    action({
                        type: ActionType.PlayFacedownAdviser,
                        playerId: 'p1',
                        cardId: HIDDEN,
                        play: SearchPlay.Adviser,
                        metadata: { playedCardId: HIDDEN }
                    }),
                    nameOf
                )
            ).toContain(SHOWN)

            expect(
                describeAction(
                    action({
                        type: ActionType.PlayFacedownAdviser,
                        playerId: 'p1',
                        cardId: HIDDEN,
                        play: SearchPlay.Discard
                    }),
                    nameOf
                )
            ).not.toContain(SHOWN)
        })

        it('R-6.7, R-6.8 — the exile lines carry the price', () => {
            // R-6.7 — the exiler pays the Citizen; neither price can be read back off the board.
            expect(
                describeAction(
                    action({
                        type: ActionType.ExileCitizen,
                        playerId: 'p1',
                        citizenPlayerId: 'p2',
                        metadata: { favorGiven: 4, replacedCount: 3, unreplacedCount: 0 }
                    }),
                    nameOf
                )
            ).toBe('exiled Bob, giving them 4 favor')

            expect(
                describeAction(
                    action({
                        type: ActionType.SelfExile,
                        playerId: 'p1',
                        metadata: { favorGiven: 4, replacedCount: 3, unreplacedCount: 0 }
                    }),
                    nameOf
                )
            ).toBe('went into exile, giving 4 favor to the Grand Scepter’s holder')
        })

        it('R-9.3 — warbands left Imperial for want of the player’s own', () => {
            expect(
                describeAction(
                    action({
                        type: ActionType.SelfExile,
                        playerId: 'p1',
                        metadata: { favorGiven: 2, replacedCount: 1, unreplacedCount: 3 }
                    }),
                    nameOf
                )
            ).toContain('with 3 warbands left Imperial')
        })

        it('R-6.7-H1 — says where an exile’s leftover Imperial warbands went', () => {
            const exile = (metadata: Record<string, unknown>) =>
                describeAction(
                    action({
                        type: ActionType.SelfExile,
                        playerId: 'p1',
                        metadata: {
                            favorGiven: 0,
                            unreplacedCount: 2,
                            endsActPhase: true,
                            ...metadata
                        }
                    }),
                    nameOf
                )
            expect(exile({})).toBe('went into exile, with 2 warbands left Imperial')
            expect(exile({ unreplacedReturned: true })).toBe(
                'went into exile, returning 2 Imperial warbands to the Chancellor’s bank'
            )
            expect(exile({ unreplacedCount: 1, unreplacedReturned: true })).toBe(
                'went into exile, returning 1 Imperial warband to the Chancellor’s bank'
            )
        })

        it('R-6.7-H1 — an exile’s row keeps today’s words before revision 5 and names the Chancellor’s bank from it', () => {
            // p1 holds the Grand Scepter, so a self-exile names them; p2's board holds 16 Imperial
            // warbands against 14 of their own.
            const row = (oathRevision: OathRevision, exile: 'self' | 'exiled') => {
                const state = testState(
                    [
                        testPlayer({
                            playerId: 'p1',
                            color: Color.Purple,
                            status: PlayerStatus.Chancellor,
                            siteId: 'c2',
                            favor: 10,
                            relicIds: ['relic.grand-scepter'],
                            warbandsInPersonalBank: { [IMPERIAL_WARBANDS]: 5 }
                        }),
                        testPlayer({
                            playerId: 'p2',
                            color: Color.Red,
                            status: PlayerStatus.Citizen,
                            siteId: 'c1',
                            favor: 20,
                            warbandsOnBoard: { [IMPERIAL_WARBANDS]: 16 },
                            warbandsInPersonalBank: { p2: 14 }
                        })
                    ],
                    { oathRevision, chancellorPlayerId: 'p1' }
                )
                const applied =
                    exile === 'self'
                        ? new HydratedSelfExile(buildAction(SelfExile, { playerId: 'p2' }))
                        : new HydratedExileCitizen(
                              buildAction(ExileCitizen, { playerId: 'p1', citizenPlayerId: 'p2' })
                          )
                applied.apply(state)
                return describeAction(applied.dehydrate(), nameOf)
            }

            expect(row(OathRevision.CardFixes1, 'self')).toBe(
                'went into exile, giving 16 favor to Alice, with 2 warbands left Imperial'
            )
            expect(row(OathRevision.EngineFixes2, 'self')).toBe(
                'went into exile, giving 16 favor to Alice, returning 2 Imperial warbands to the Chancellor’s bank'
            )
            expect(row(OathRevision.CardFixes1, 'exiled')).toBe(
                'exiled Bob, giving them 5 favor, with 2 warbands left Imperial'
            )
            expect(row(OathRevision.EngineFixes2, 'exiled')).toBe(
                'exiled Bob, giving them 5 favor, returning 2 Imperial warbands to the Chancellor’s bank'
            )
        })

        it('R-9.3 — one warband left Imperial is “1 warband”, on either exile and on a Citizenship', () => {
            const one = { favorGiven: 2, replacedCount: 1, unreplacedCount: 1 }
            expect(
                describeAction(
                    action({ type: ActionType.SelfExile, playerId: 'p1', metadata: one }),
                    nameOf
                )
            ).toBe(
                'went into exile, giving 2 favor to the Grand Scepter’s holder, with 1 warband left Imperial'
            )
            expect(
                describeAction(
                    action({
                        type: ActionType.ExileCitizen,
                        playerId: 'p1',
                        citizenPlayerId: 'p2',
                        metadata: one
                    }),
                    nameOf
                )
            ).toBe('exiled Bob, giving them 2 favor, with 1 warband left Imperial')
            expect(
                describeAction(
                    action({
                        type: ActionType.ResolveCitizenshipOffer,
                        playerId: 'p2',
                        granted: true,
                        metadata: { outcome: { unreplacedCount: 1 } }
                    }),
                    nameOf
                )
            ).toBe('accepted Citizenship, removing 1 warband for want of Imperial ones')
        })

        it("R-6.6.2-H1 — a Ring of Devotion holder's acceptance says their warbands on the map were removed", () => {
            const accepted = (outcome: {
                unreplacedCount: number
                removedFromSitesCount: number
            }) =>
                describeAction(
                    action({
                        type: ActionType.ResolveCitizenshipOffer,
                        playerId: 'p2',
                        granted: true,
                        metadata: { outcome }
                    }),
                    nameOf
                )
            expect(accepted({ unreplacedCount: 0, removedFromSitesCount: 3 })).toBe(
                'accepted Citizenship; 3 warbands on the map were removed (Ring of Devotion)'
            )
            expect(accepted({ unreplacedCount: 1, removedFromSitesCount: 1 })).toBe(
                'accepted Citizenship, removing 1 warband for want of Imperial ones; 1 warband on the map was removed (Ring of Devotion)'
            )
        })

        it('R-6.8, R-10.11 — a self-exile names who got the favor; a record without the holder keeps its words', () => {
            const paid = { favorGiven: 3, replacedCount: 2, unreplacedCount: 0 }
            expect(
                describeAction(
                    action({
                        type: ActionType.SelfExile,
                        playerId: 'p1',
                        metadata: { ...paid, scepterHolderId: 'p2' }
                    }),
                    nameOf
                )
            ).toBe('went into exile, giving 3 favor to Bob')
            expect(
                describeAction(
                    action({ type: ActionType.SelfExile, playerId: 'p1', metadata: paid }),
                    nameOf
                )
            ).toBe('went into exile, giving 3 favor to the Grand Scepter’s holder')
        })

        it('R-6.1 — names the card in place, with no dangling "it"', () => {
            const play = (p: SearchPlay) =>
                describeAction(
                    action({
                        type: ActionType.PlayFacedownAdviser,
                        playerId: 'p1',
                        cardId: 'denizen.beast.errand-boy',
                        play: p,
                        metadata:
                            p === SearchPlay.Discard
                                ? {}
                                : { playedCardId: 'denizen.beast.errand-boy' }
                    }),
                    nameOf
                )

            expect(play(SearchPlay.Site)).toBe('played Errand Boy to their site')
            expect(play(SearchPlay.Adviser)).toBe('turned Errand Boy faceup as an adviser')
            // R-10.5 — a discarded card is never named, so nothing is placed.
            expect(play(SearchPlay.Discard)).toBe('discarded a card')
        })

        it('R-6.1 — a facedown site play under Book of Records says it gained a secret, and why', () => {
            const INN = 'denizen.hearth.wayside-inn'
            const row = (oathRevision: OathRevision) => {
                const state = testState(
                    [
                        testPlayer({
                            playerId: 'p1',
                            color: Color.Red,
                            siteId: 'c1',
                            relicIds: ['relic.book-of-records'],
                            advisers: [{ cardId: INN, faceUp: false }]
                        })
                    ],
                    { oathRevision, denizensBySite: { c1: [] } }
                )
                const played = new HydratedPlayFacedownAdviser(
                    buildAction(PlayFacedownAdviser, {
                        playerId: 'p1',
                        cardId: INN,
                        play: SearchPlay.Site
                    })
                )
                played.apply(state)
                return describeAction(played.dehydrate(), nameOf)
            }

            expect(row(OathRevision.CostsAndFacedownModifiers)).toBe(
                'played Wayside Inn to their site, gaining 1 secret (Book of Records)'
            )
            expect(row(OathRevision.TurnFlow)).toBe(
                'played Wayside Inn to their site, gaining 1 favor'
            )
        })

        it('Land Warden — two cards played to the site under Book of Records: the row counts both secrets from revision 3', () => {
            const LAND_WARDEN = 'denizen.hearth.land-warden'
            const WOLVES = 'denizen.beast.wolves'
            const INN = 'denizen.hearth.wayside-inn'
            const FILLER = 'denizen.order.scouts'
            const row = (oathRevision: OathRevision) => {
                const state = testState(
                    [
                        testPlayer({
                            playerId: 'p1',
                            color: Color.Red,
                            siteId: 'c1',
                            favor: 3,
                            supply: 6,
                            relicIds: ['relic.book-of-records'],
                            advisers: [{ cardId: LAND_WARDEN, faceUp: true }]
                        })
                    ],
                    { oathRevision, denizensBySite: { c1: [] }, siteCards: { c1: 'site.plains' } }
                )
                state.requireVault().worldDeck = [WOLVES, INN, FILLER]
                const modifiers = [
                    {
                        cardId: LAND_WARDEN,
                        powerIndex: powerIndexOf(LAND_WARDEN, PowerTiming.Modifier)
                    }
                ]
                new HydratedSearch(
                    buildAction(Search, {
                        playerId: 'p1',
                        drawFrom: SearchSource.WorldDeck,
                        revealsInfo: true,
                        modifiers
                    })
                ).apply(state)
                const played = new HydratedSearchResolve(
                    buildAction(SearchResolve, {
                        playerId: 'p1',
                        keptCardId: WOLVES,
                        discardOrder: [FILLER],
                        play: SearchPlay.Site,
                        secondPlay: { cardId: INN, play: SearchPlay.Site }
                    })
                )
                played.apply(state)
                return describeAction(played.dehydrate(), nameOf)
            }

            expect(row(OathRevision.PlanCostsAndSearchPlays)).toBe(
                'kept Wolves and played it to their own site, gaining 2 secrets; played Wayside Inn to their own site; 1 card went to the Provinces discard pile'
            )
            expect(row(OathRevision.CostsAndFacedownModifiers)).toBe(
                'kept Wolves and played it to their own site, gaining 1 secret; played Wayside Inn to their own site; 1 card went to the Provinces discard pile'
            )
        })

        it("Land Warden — two cards played to the site: the row counts both cards' favor, and the second card's Homeland and triggers", () => {
            const LAND_WARDEN = 'denizen.hearth.land-warden'
            const ORDER_CARD = 'denizen.order.longbows'
            const INN = 'denizen.hearth.wayside-inn'
            const TENTS = 'denizen.nomad.tents'
            const WOLVES = 'denizen.beast.wolves'
            const SADDLE_MAKERS = 'denizen.hearth.saddle-makers'
            const row = (second: string) => {
                const state = testState(
                    [
                        testPlayer({
                            playerId: 'p1',
                            color: Color.Red,
                            siteId: 'c1',
                            favor: 3,
                            supply: 6,
                            advisers: [{ cardId: LAND_WARDEN, faceUp: true }]
                        }),
                        testPlayer({
                            playerId: 'p2',
                            color: Color.Blue,
                            siteId: 'c2',
                            advisers: [{ cardId: SADDLE_MAKERS, faceUp: true }]
                        })
                    ],
                    {
                        oathRevision: OathRevision.EngineFixes8,
                        denizensBySite: { c1: [], c2: [] },
                        siteCards: { c1: 'site.fertile-valley', c2: 'site.river' }
                    }
                )
                state.requireVault().worldDeck = [ORDER_CARD, second, WOLVES]
                const modifiers = [
                    {
                        cardId: LAND_WARDEN,
                        powerIndex: powerIndexOf(LAND_WARDEN, PowerTiming.Modifier)
                    }
                ]
                new HydratedSearch(
                    buildAction(Search, {
                        playerId: 'p1',
                        drawFrom: SearchSource.WorldDeck,
                        revealsInfo: true,
                        modifiers
                    })
                ).apply(state)
                const played = new HydratedSearchResolve(
                    buildAction(SearchResolve, {
                        playerId: 'p1',
                        keptCardId: ORDER_CARD,
                        discardOrder: [WOLVES],
                        play: SearchPlay.Site,
                        secondPlay: { cardId: second, play: SearchPlay.Site }
                    })
                )
                played.apply(state)
                return describeAction(played.dehydrate(), nameOf)
            }

            expect(row(INN)).toBe(
                'kept Longbows and played it to their own site, gaining 2 favor; played Wayside Inn to their own site; Bob gained 2 favor from the Order bank (Saddle Makers); gained 1 hearth favor (Fertile Valley, Homeland); 1 card went to the Provinces discard pile'
            )
            expect(row(TENTS)).toBe(
                'kept Longbows and played it to their own site, gaining 2 favor; played Tents to their own site; Bob gained 2 favor from the Order bank (Saddle Makers); Bob gained 2 favor from the Nomad bank (Saddle Makers); 1 card went to the Provinces discard pile'
            )
        })

        it('R-6.2 — an Action power is named, since only a faceup card has one (R-5.1.4.II)', () => {
            const line = describeAction(
                action({ type: ActionType.UseActionPower, playerId: 'p1', cardId: HIDDEN }),
                nameOf
            )
            expect(line).toContain(SHOWN)
        })

        it('R-5.1.3 — the two discarded cards are never named', () => {
            const line = describeAction(
                action({
                    type: ActionType.SearchResolve,
                    playerId: 'p1',
                    keptCardId: 'denizen.hearth.herald',
                    discardOrder: ['denizen.beast.wolves', 'denizen.nomad.tents'],
                    play: SearchPlay.Site
                }),
                nameOf
            )
            expect(line).not.toContain('denizen.beast.wolves')
            expect(line).not.toContain('denizen.nomad.tents')
        })
    })
})

describe('discarding down to the adviser limit after a swap', () => {
    const ENCHANTRESS = 'denizen.discord.enchantress'
    const discarded = (summary: string) =>
        action({
            type: ActionType.AnswerQuestion,
            playerId: 'p2',
            answer: { kind: PowerQuestionKind.DiscardAdvisers, discardedAdviserCardIds: [] },
            metadata: {
                cardId: ENCHANTRESS,
                kind: PowerQuestionKind.DiscardAdvisers,
                summary,
                resumeMachineState: MachineState.ActPhase,
                last: true
            }
        })

    it('names a faceup adviser discarded, and only counts a facedown one', () => {
        expect(
            describeAction(
                discarded('discarded denizen.beast.wolves to meet the adviser limit'),
                nameOf,
                'p1'
            )
        ).toBe('Enchantress: discarded Wolves to meet the adviser limit')
        expect(
            describeAction(
                discarded('discarded 1 facedown adviser to meet the adviser limit'),
                nameOf,
                'p1'
            )
        ).toBe('Enchantress: discarded 1 facedown adviser to meet the adviser limit')
    })
})

describe('Dragonskin Drum on a power’s move — the answer’s own row, after the move’s', () => {
    const DRUM = 'relic.dragonskin-drum'
    const drum = (gain: boolean, warbandGain?: { owner: string; count: number }) =>
        action({
            type: ActionType.AnswerQuestion,
            playerId: 'p2',
            answer: { kind: PowerQuestionKind.DragonskinDrum, gain },
            metadata: {
                cardId: DRUM,
                kind: PowerQuestionKind.DragonskinDrum,
                summary: gain ? 'gained 1 warband' : 'skipped',
                resumeMachineState: MachineState.ActPhase,
                last: true,
                ...(warbandGain ? { warbandGain } : {})
            }
        })

    it('Gain reads "+1 warband (Dragonskin Drum)", the warband its token in the History', () => {
        const line = describeAction(drum(true, { owner: 'p2', count: 1 }), nameOf, 'p1')
        expect(line).toBe('+1 warband (Dragonskin Drum)')
        expect(tokenParts(line, { warbands: true })).toEqual([
            { kind: 'text', text: '+' },
            { kind: 'warband', count: 1, whose: { kind: 'row' }, words: 'warband' },
            { kind: 'text', text: ' (Dragonskin Drum)' }
        ])
    })

    it('Skip adds nothing to the move: its row says only that it was skipped', () => {
        expect(describeAction(drum(false), nameOf, 'p1')).toBe('skipped the Dragonskin Drum')
    })

    it('the warband is the owner the answer recorded: a Citizen’s, the Empire’s', () => {
        const own = (playerId: string) => playerId
        expect(rowWarbandOwner(drum(true, { owner: IMPERIAL_WARBANDS, count: 1 }), own)).toBe(
            IMPERIAL_WARBANDS
        )
        expect(rowWarbandOwner(drum(true, { owner: 'p2', count: 1 }), own)).toBe('p2')
        expect(rowWarbandOwner(drum(false), own)).toBe('p2')
    })
})

describe('R-10.13 — whose warbands a History row counts', () => {
    const own = (playerId: string) => (playerId === 'p1' ? IMPERIAL_WARBANDS : playerId)
    const group = (owner: string, count: number) => ({
        at: { kind: 'site', siteId: 'c1' },
        owner,
        count
    })

    it('a warband move counts the owner it names', () => {
        expect(
            rowWarbandOwner(
                action({
                    type: ActionType.MoveWarbands,
                    playerId: 'p2',
                    owner: IMPERIAL_WARBANDS,
                    count: 2,
                    move: { kind: 'siteToBoard', siteId: 'c1' }
                }),
                own
            )
        ).toBe(IMPERIAL_WARBANDS)
    })

    it('a power counts the owner it recorded, a Citizen’s Imperial warbands the Empire’s', () => {
        const wolves = {
            type: ActionType.UseActionPower,
            playerId: 'p3',
            cardId: 'denizen.beast.wolves',
            powerIndex: 0
        }
        expect(
            rowWarbandOwner(
                action({
                    ...wolves,
                    metadata: {
                        summary: "killed a warband on p2's board",
                        targetPlayerId: 'p2',
                        warbandOwner: IMPERIAL_WARBANDS
                    }
                }),
                own
            )
        ).toBe(IMPERIAL_WARBANDS)
        expect(
            rowWarbandOwner(
                action({
                    ...wolves,
                    metadata: {
                        summary: "killed a warband on p1's board",
                        targetPlayerId: 'p1',
                        warbandOwner: IMPERIAL_WARBANDS
                    }
                }),
                own
            )
        ).toBe(IMPERIAL_WARBANDS)
    })

    it('a power recorded with no owner counts the seat it acted on', () => {
        expect(
            rowWarbandOwner(
                action({
                    type: ActionType.UseActionPower,
                    playerId: 'p1',
                    cardId: 'denizen.beast.wolves',
                    powerIndex: 0,
                    metadata: { summary: '', targetPlayerId: 'p2' }
                }),
                own
            )
        ).toBe('p2')
    })

    describe('R-5.2.2 — a Muster counts the owner it recorded, whatever the seat is later', () => {
        function table(status: PlayerStatus) {
            return testState(
                [
                    testPlayer({
                        playerId: 'p1',
                        status: PlayerStatus.Chancellor,
                        color: Color.Purple,
                        warbandsInPersonalBank: { [IMPERIAL_WARBANDS]: 10 }
                    }),
                    testPlayer({
                        playerId: 'p2',
                        status,
                        color: Color.Blue,
                        siteId: 'c1',
                        favor: 2
                    })
                ],
                { denizensBySite: { c1: ['card-a'] }, chancellorPlayerId: 'p1' }
            )
        }
        function musterAs(status: PlayerStatus) {
            const state = table(status)
            const muster = new HydratedMuster(
                buildAction(Muster, { playerId: 'p2', cardId: 'card-a' })
            )
            muster.apply(state)
            return { state, muster }
        }
        const ownIn = (state: ReturnType<typeof table>) => (playerId: string) =>
            ownWarbandOwner(state, playerId)

        it('an Exile’s Muster keeps their own colour after they become a Citizen', () => {
            const { state, muster } = musterAs(PlayerStatus.Exile)
            state.getPlayerState('p2').status = PlayerStatus.Citizen
            expect(rowWarbandOwner(muster, ownIn(state))).toBe('p2')
        })

        it('a Citizen’s Muster stays Imperial after they are exiled', () => {
            const { state, muster } = musterAs(PlayerStatus.Citizen)
            state.getPlayerState('p2').status = PlayerStatus.Exile
            expect(rowWarbandOwner(muster, ownIn(state))).toBe(IMPERIAL_WARBANDS)
        })

        it('a Muster recorded with no owner counts the actor’s own', () => {
            expect(
                rowWarbandOwner(
                    action({ type: ActionType.Muster, playerId: 'p2', cardId: CARD }),
                    own
                )
            ).toBe('p2')
            expect(
                rowWarbandOwner(
                    action({ type: ActionType.Muster, playerId: 'p1', cardId: CARD }),
                    own
                )
            ).toBe(IMPERIAL_WARBANDS)
        })
    })

    it('R-9.3 — an exile’s warbands left Imperial are the Empire’s', () => {
        expect(
            rowWarbandOwner(
                action({
                    type: ActionType.SelfExile,
                    playerId: 'p2',
                    metadata: { favorGiven: 0, unreplacedCount: 2 }
                }),
                own
            )
        ).toBe(IMPERIAL_WARBANDS)
        expect(
            rowWarbandOwner(
                action({
                    type: ActionType.ExileCitizen,
                    playerId: 'p1',
                    citizenPlayerId: 'p2',
                    metadata: { favorGiven: 0, unreplacedCount: 2 }
                }),
                own
            )
        ).toBe(IMPERIAL_WARBANDS)
    })

    it('R-5.5.5 — a sacrifice counts the owner the engine recorded killing, a Citizen’s Imperial force the Empire’s', () => {
        const battle = { attack: 4, defense: 3, attackerVictorious: true, sacrificed: 1 }
        expect(
            rowWarbandOwner(
                action({
                    type: ActionType.CampaignSacrifice,
                    playerId: 'p2',
                    sacrifice: 1,
                    metadata: { ...battle, sacrificedOwner: IMPERIAL_WARBANDS }
                }),
                own
            )
        ).toBe(IMPERIAL_WARBANDS)
        expect(
            rowWarbandOwner(
                action({
                    type: ActionType.CampaignSacrifice,
                    playerId: 'p2',
                    sacrifice: 2,
                    sacrificeKills: [group(IMPERIAL_WARBANDS, 2)]
                }),
                own
            )
        ).toBe(IMPERIAL_WARBANDS)
        expect(
            rowWarbandOwner(
                action({
                    type: ActionType.CampaignSacrifice,
                    playerId: 'p2',
                    sacrifice: 2,
                    sacrificeKills: [group(IMPERIAL_WARBANDS, 1), group('p2', 1)],
                    metadata: { ...battle, sacrificed: 2 }
                }),
                own
            )
        ).toBe('p2')
        expect(
            rowWarbandOwner(
                action({ type: ActionType.CampaignSacrifice, playerId: 'p2', sacrifice: 1 }),
                own
            )
        ).toBe('p2')
    })

    it('R-5.5.5 — the skulls’ losses are the attacker’s, so a battle’s row counts the actor’s own', () => {
        const battle = { attackPool: 3, defensePool: 1, defense: 2, swords: 3, skullsKilled: 1 }
        const row = action({
            type: ActionType.Campaign,
            playerId: 'p2',
            defender: { kind: 'bandits' },
            targets: [],
            attackDice: 3,
            metadata: { supplySpent: 1, battle }
        })
        expect(rowWarbandOwner(row, own)).toBe('p2')
        expect(
            rowWarbandOwner(
                action({
                    type: ActionType.CampaignAttackPlans,
                    playerId: 'p2',
                    plans: [],
                    metadata: { battle }
                }),
                own
            )
        ).toBe('p2')
        expect(describeAction(row, nameOf)).toContain('lost 1 warband to skulls')
    })

    it('R-5.5.6.a — a choice of losses counts the owner it names, when it names one', () => {
        expect(
            rowWarbandOwner(
                action({
                    type: ActionType.CampaignDefeatKills,
                    playerId: 'p1',
                    kills: [group('p2', 1), group(IMPERIAL_WARBANDS, 0)]
                }),
                own
            )
        ).toBe('p2')
        expect(
            rowWarbandOwner(
                action({
                    type: ActionType.CampaignDefeatKills,
                    playerId: 'p1',
                    kills: [group('p2', 1), group(IMPERIAL_WARBANDS, 1)]
                }),
                own
            )
        ).toBe(IMPERIAL_WARBANDS)
    })

    it('anything else counts the actor’s own, the Empire’s for the Chancellor', () => {
        expect(
            rowWarbandOwner(
                action({ type: ActionType.ResolveCitizenshipOffer, playerId: 'p2', granted: true }),
                own
            )
        ).toBe('p2')
        expect(
            rowWarbandOwner(
                action({ type: ActionType.TransferOathkeeper, source: 'system', toPlayerId: 'p1' }),
                own
            )
        ).toBeUndefined()
    })
})

describe('R-10.13 — each counted warband takes the owner its own words name, else the row’s', () => {
    // p1 is the Chancellor (the Empire's warbands), p2 a Citizen, p3 an Exile.
    const own = (playerId: string) => (playerId === 'p1' ? IMPERIAL_WARBANDS : playerId)
    const PLAINS = 'slot.provinces.0'

    function pieces(row: GameAction, viewerId?: string) {
        return tokenParts(describeAction(row, nameOf, viewerId), { warbands: true }).flatMap(
            (part) =>
                part.kind === 'warband'
                    ? [
                          {
                              count: part.count,
                              owner: phraseWarbandOwner(
                                  part.whose,
                                  row,
                                  { names: nameOf, viewerId },
                                  own
                              )
                          }
                      ]
                    : []
        )
    }

    it('"Imperial" is the Empire’s; a named seat is that seat’s, though the row counts another', () => {
        const row = action({
            type: ActionType.UseActionPower,
            playerId: 'p2',
            cardId: 'relic.obsidian-cage',
            powerIndex: 0,
            metadata: {
                summary:
                    "Obsidian Cage: moved 2 of p3's warbands and 2 Imperial warbands from the Cage to their owners' boards"
            }
        })
        expect(pieces(row)).toEqual([
            { count: 2, owner: 'p3' },
            { count: 2, owner: IMPERIAL_WARBANDS }
        ])
    })

    it('"your" is the viewer’s, "their own" the actor’s', () => {
        const row = action({
            type: ActionType.UseActionPower,
            playerId: 'p3',
            cardId: 'denizen.beast.second-chance',
            powerIndex: 0,
            metadata: {
                summary: "killed a warband on p2's board and gained 1 of p3's warbands",
                targetPlayerId: 'p2',
                warbandOwner: IMPERIAL_WARBANDS
            }
        })
        expect(describeAction(row, nameOf, 'p3')).toBe(
            "used Second Chance, placing a secret on it: killed a warband on Bob's board and gained 1 of your own warbands"
        )
        expect(pieces(row, 'p3')).toEqual([
            { count: 1, owner: IMPERIAL_WARBANDS },
            { count: 1, owner: 'p3' }
        ])
        expect(pieces(row, 'p2')).toEqual([
            { count: 1, owner: IMPERIAL_WARBANDS },
            { count: 1, owner: 'p3' }
        ])
        const alone = action({
            type: ActionType.UseRestPower,
            playerId: 'p3',
            cardId: CARD,
            powerIndex: 0,
            metadata: { summary: "gained 2 of p3's warbands" }
        })
        expect(describeAction(alone, nameOf, 'p2')).toBe(
            'rested with Errand Boy: gained 2 of their own warbands'
        )
        expect(pieces(alone, 'p2')).toEqual([{ count: 2, owner: 'p3' }])
    })

    it('a bare count takes the owner the row recorded, else the seat acted on, else the actor’s own', () => {
        const recorded = action({
            type: ActionType.UseActionPower,
            playerId: 'p2',
            cardId: 'denizen.hearth.relic-breaker',
            powerIndex: 0,
            metadata: {
                summary:
                    'Relic Breaker: the relic went to the bottom of the relic deck; gained 3 warbands',
                warbandOwner: IMPERIAL_WARBANDS
            }
        })
        expect(pieces(recorded)).toEqual([{ count: 3, owner: IMPERIAL_WARBANDS }])
        const actedOn = action({
            type: ActionType.UseActionPower,
            playerId: 'p2',
            cardId: CARD,
            powerIndex: 0,
            metadata: { summary: 'killed 2 warbands', targetPlayerId: 'p3' }
        })
        expect(pieces(actedOn)).toEqual([{ count: 2, owner: 'p3' }])
        expect(
            pieces(
                action({
                    type: ActionType.Muster,
                    playerId: 'p3',
                    cardId: CARD,
                    metadata: { warbandsGained: 2, supplySpent: 1 }
                })
            )
        ).toEqual([{ count: 2, owner: 'p3' }])
    })

    it('a Citizen’s own stay theirs: accepting Citizenship removes their own warbands', () => {
        expect(
            pieces(
                action({
                    type: ActionType.ResolveCitizenshipOffer,
                    playerId: 'p2',
                    granted: true,
                    metadata: { outcome: { unreplacedCount: 2 } }
                })
            )
        ).toEqual([{ count: 2, owner: 'p2' }])
    })

    it('a seat the reader cannot name keeps the row’s owner', () => {
        const row = action({
            type: ActionType.UseActionPower,
            playerId: 'p2',
            cardId: CARD,
            powerIndex: 0,
            metadata: { summary: "moved 2 of Dana's warbands" }
        })
        expect(pieces(row)).toEqual([{ count: 2, owner: 'p2' }])
    })

    describe('the Cage’s rows', () => {
        it('a now-Citizen’s return names them, their warbands in their colour and the Empire’s replacing them', () => {
            const row = action({
                type: ActionType.UseActionPower,
                playerId: 'p1',
                cardId: 'relic.obsidian-cage',
                powerIndex: 0,
                metadata: {
                    summary:
                        "Obsidian Cage: 3 of p2's warbands went back to p2's bank and 1 Imperial warband came from the Chancellor's bank in their place"
                }
            })
            expect(describeAction(row, nameOf)).toBe(
                "used Obsidian Cage: 3 of Bob's warbands went back to Bob's bank and 1 Imperial warband came from the Chancellor's bank in their place"
            )
            expect(pieces(row)).toEqual([
                { count: 3, owner: 'p2' },
                { count: 1, owner: IMPERIAL_WARBANDS }
            ])
        })

        it('groups of two owners draw two colours, where one count drew the actor’s', () => {
            const today = action({
                type: ActionType.UseActionPower,
                playerId: 'p2',
                cardId: 'relic.obsidian-cage',
                powerIndex: 0,
                metadata: {
                    summary: "Obsidian Cage: moved 4 warbands from the Cage to their owners' boards"
                }
            })
            expect(pieces(today)).toEqual([{ count: 4, owner: 'p2' }])
            const proposed = action({
                type: ActionType.UseActionPower,
                playerId: 'p2',
                cardId: 'relic.obsidian-cage',
                powerIndex: 0,
                metadata: {
                    summary:
                        "Obsidian Cage: moved 2 of p3's warbands and 2 Imperial warbands from the Cage to their owners' boards"
                }
            })
            expect(describeAction(proposed, nameOf)).toBe(
                "used Obsidian Cage: moved 2 of Cass's warbands and 2 Imperial warbands from the Cage to their owners' boards"
            )
            expect(pieces(proposed)).toEqual([
                { count: 2, owner: 'p3' },
                { count: 2, owner: IMPERIAL_WARBANDS }
            ])
        })
    })

    describe('R-5.5.7.I — the spoils name each placement in its owner’s colour', () => {
        it('a Citizen places the Empire’s warbands', () => {
            const row = action({
                type: ActionType.CampaignResolveVictory,
                playerId: 'p2',
                placements: [{ siteId: PLAINS, owner: IMPERIAL_WARBANDS, count: 2 }],
                burnFavor: false,
                metadata: {
                    warbandsPlaced: 2,
                    relicsTaken: ['Obsidian Cage'],
                    bannersSeized: [],
                    seizeBurned: 0,
                    favorBurned: 0
                }
            })
            expect(describeAction(row, nameOf)).toBe(
                'took the spoils: placed 2 Imperial warbands at Provinces 1; took Obsidian Cage'
            )
            expect(pieces(row)).toEqual([{ count: 2, owner: IMPERIAL_WARBANDS }])
        })

        it('each owner’s placement, and none of nothing', () => {
            const row = action({
                type: ActionType.CampaignResolveVictory,
                playerId: 'p2',
                placements: [
                    { siteId: PLAINS, owner: 'p2', count: 1 },
                    { siteId: 'slot.cradle.1', owner: IMPERIAL_WARBANDS, count: 0 },
                    { siteId: 'slot.cradle.1', owner: IMPERIAL_WARBANDS, count: 1 }
                ],
                burnFavor: false
            })
            expect(describeAction(row, nameOf)).toBe(
                'took the spoils: placed 1 warband at Provinces 1 and 1 Imperial warband at Cradle 2'
            )
            expect(pieces(row)).toEqual([
                { count: 1, owner: 'p2' },
                { count: 1, owner: IMPERIAL_WARBANDS }
            ])
            expect(
                describeAction(
                    action({
                        type: ActionType.CampaignResolveVictory,
                        playerId: 'p2',
                        placements: [{ siteId: PLAINS, owner: 'p2', count: 0 }],
                        burnFavor: false
                    }),
                    nameOf
                )
            ).toBe('took the spoils')
        })
    })

    describe('R-7.3.3, R-7.4, R-5.5.8, R-11.2 — the History shows what a play, a modifier, a battle plan or a Homeland gained, on the row that recorded it', () => {
        const searched = {
            discardedCardIds: [],
            discardedCount: 0,
            discardPileRegion: 'cradle',
            favorGained: 0
        }

        it('a When Played gain follows the kept card', () => {
            const row = action({
                type: ActionType.SearchResolve,
                playerId: 'p2',
                keptCardId: 'denizen.discord.a-small-favor',
                discardOrder: [],
                play: SearchPlay.Adviser,
                metadata: {
                    ...searched,
                    playedCardId: 'denizen.discord.a-small-favor',
                    whenPlayed: 'gained 4 Imperial warbands'
                }
            })
            expect(describeAction(row, nameOf)).toBe(
                'kept A Small Favor and played it as an adviser: gained 4 Imperial warbands'
            )
            expect(pieces(row)).toEqual([{ count: 4, owner: IMPERIAL_WARBANDS }])
        })

        it('a When Played summary that names its card is not named twice', () => {
            const row = action({
                type: ActionType.SearchResolve,
                playerId: 'p2',
                keptCardId: 'denizen.discord.key-to-the-city',
                discardOrder: [],
                play: SearchPlay.Site,
                metadata: {
                    ...searched,
                    playedCardId: 'denizen.discord.key-to-the-city',
                    whenPlayed:
                        'Key to the City: killed 1 at slot.provinces.0, gained 1 Imperial warband and placed 1 there'
                }
            })
            expect(describeAction(row, nameOf)).toBe(
                'kept Key to the City and played it to their own site: killed 1 at Provinces 1, gained 1 Imperial warband and placed 1 there'
            )
        })

        it('Land Warden’s second card Salt the Earth after the kept card: both plays, and what Salt the Earth discarded', () => {
            const row = action({
                type: ActionType.SearchResolve,
                playerId: 'p2',
                keptCardId: 'denizen.hearth.wayside-inn',
                discardOrder: [],
                play: SearchPlay.Site,
                secondPlay: { cardId: 'denizen.discord.salt-the-earth', play: SearchPlay.Site },
                metadata: {
                    ...searched,
                    favorGained: 2,
                    playedCardId: 'denizen.hearth.wayside-inn',
                    secondPlayedCardId: 'denizen.discord.salt-the-earth',
                    secondWhenPlayed:
                        'Salt the Earth: discarded 3 denizens at slot.provinces.0; its capacity is now 1'
                }
            })
            expect(describeAction(row, nameOf)).toBe(
                'kept Wayside Inn and played it to their own site, gaining 2 favor; played Salt the Earth to their own site; Salt the Earth: discarded 3 denizens at Provinces 1; its capacity is now 1'
            )
        })

        it('Land Warden’s second card into the space the kept card’s When Played power freed: the kept play, the favor both plays gained, and what the kept card discarded', () => {
            const row = action({
                type: ActionType.SearchResolve,
                playerId: 'p2',
                keptCardId: 'denizen.arcane.dazzle',
                discardOrder: ['denizen.order.wrestlers'],
                play: SearchPlay.Site,
                secondPlay: { cardId: 'denizen.beast.rangers', play: SearchPlay.Site },
                metadata: {
                    ...searched,
                    favorGained: 2,
                    playedCardId: 'denizen.arcane.dazzle',
                    secondPlayedCardId: 'denizen.beast.rangers',
                    whenPlayed: 'discarded 1 hearth and order cards in the region'
                }
            })
            expect(describeAction(row, nameOf)).toBe(
                'kept Dazzle and played it to their own site, gaining 2 favor: discarded 1 hearth and order cards in the region; played Rangers to their own site'
            )
        })

        it('Land Warden’s second card after the kept card discarded a card first: the kept play, the favor both plays gained, and the cards discarded with the one discarded first', () => {
            const row = action({
                type: ActionType.SearchResolve,
                playerId: 'p2',
                keptCardId: 'denizen.hearth.wayside-inn',
                discardOrder: ['denizen.order.wrestlers'],
                play: SearchPlay.Site,
                discardFirstCardId: 'denizen.beast.wolves',
                secondPlay: { cardId: 'denizen.order.longbows', play: SearchPlay.Site },
                metadata: {
                    ...searched,
                    discardedCardIds: ['denizen.order.wrestlers', 'denizen.beast.wolves'],
                    discardedCount: 2,
                    favorGained: 2,
                    playedCardId: 'denizen.hearth.wayside-inn',
                    secondPlayedCardId: 'denizen.order.longbows'
                }
            })
            expect(describeAction(row, nameOf)).toBe(
                'kept Wayside Inn and played it to their own site, discarding Wolves first, gaining 2 favor; played Longbows to their own site; 2 cards went to the Cradle discard pile'
            )
        })

        it('Land Warden’s second card, a triggered power, a Homeland and a modifier each follow as their own clause', () => {
            const row = action({
                type: ActionType.SearchResolve,
                playerId: 'p2',
                keptCardId: 'denizen.order.knights-errant',
                discardOrder: [],
                play: SearchPlay.Site,
                metadata: {
                    ...searched,
                    playedCardId: 'denizen.order.knights-errant',
                    secondPlayedCardId: 'denizen.discord.a-small-favor',
                    secondWhenPlayed: 'gained 4 Imperial warbands',
                    triggered: ['Saddle Makers: gained 1 favor'],
                    sitePower: 'Ancient City (Homeland): gained 2 Imperial warbands',
                    modifierNotes: ['Wild Cry: gained 1 Supply and 2 Imperial warbands']
                }
            })
            expect(describeAction(row, nameOf)).toBe(
                'kept Knights Errant and played it to their own site; A Small Favor: gained 4 Imperial warbands; gained 1 favor (Saddle Makers); gained 2 Imperial warbands (Ancient City, Homeland); gained 1 Supply and 2 Imperial warbands (Wild Cry)'
            )
            expect(pieces(row)).toEqual([
                { count: 4, owner: IMPERIAL_WARBANDS },
                { count: 2, owner: IMPERIAL_WARBANDS },
                { count: 2, owner: IMPERIAL_WARBANDS }
            ])
        })

        it('a facedown adviser’s play carries its When Played and its modifier’s gain', () => {
            const row = action({
                type: ActionType.PlayFacedownAdviser,
                playerId: 'p2',
                cardId: 'denizen.beast.animal-host',
                play: SearchPlay.Adviser,
                metadata: {
                    playedCardId: 'denizen.beast.animal-host',
                    whenPlayed: 'gained 3 Imperial warbands (3 beast cards at sites)',
                    modifiers: ['denizen.beast.wild-cry'],
                    modifierNotes: ['Wild Cry: gained 1 Supply and 2 Imperial warbands'],
                    discardedCardIds: [],
                    discardPileRegion: 'cradle',
                    favorGained: 0
                }
            })
            expect(describeAction(row, nameOf)).toBe(
                'turned Animal Host faceup as an adviser: gained 3 Imperial warbands (3 beast cards at sites); gained 1 Supply and 2 Imperial warbands (Wild Cry)'
            )
            expect(pieces(row)).toEqual([
                { count: 3, owner: IMPERIAL_WARBANDS },
                { count: 2, owner: IMPERIAL_WARBANDS }
            ])
        })

        it('Travel, Muster, Trade and Recover carry their modifiers’ gains', () => {
            const travel = action({
                type: ActionType.Travel,
                playerId: 'p2',
                siteId: PLAINS,
                metadata: {
                    supplySpent: 2,
                    modifierNotes: ['Dragonskin Drum: gained 1 Imperial warband']
                }
            })
            expect(describeAction(travel, nameOf)).toBe(
                'traveled to Provinces 1, spending 2 Supply; gained 1 Imperial warband (Dragonskin Drum)'
            )
            expect(pieces(travel)).toEqual([{ count: 1, owner: IMPERIAL_WARBANDS }])
            const modifierNotes = ['Welcoming Party: gained 1 favor from the hearth bank']
            expect(
                describeAction(
                    action({
                        type: ActionType.Muster,
                        playerId: 'p2',
                        cardId: CARD,
                        metadata: {
                            warbandsGained: 2,
                            supplySpent: 1,
                            warbandOwner: IMPERIAL_WARBANDS,
                            modifierNotes
                        }
                    }),
                    nameOf
                )
            ).toBe(
                'mustered 2 warbands at Errand Boy, spending 1 Supply; gained 1 favor from the Hearth bank (Welcoming Party)'
            )
            expect(
                describeAction(
                    action({
                        type: ActionType.Trade,
                        playerId: 'p2',
                        cardId: CARD,
                        option: 'forFavor',
                        metadata: { favorGained: 2, supplySpent: 1, modifierNotes }
                    }),
                    nameOf
                )
            ).toBe(
                'traded at Errand Boy for 2 favor, spending 1 Supply; gained 1 favor from the Hearth bank (Welcoming Party)'
            )
            expect(
                describeAction(
                    action({
                        type: ActionType.Recover,
                        playerId: 'p2',
                        target: { kind: 'relic', slotId: 's1' },
                        metadata: { supplySpent: 1, modifierNotes }
                    }),
                    nameOf
                )
            ).toBe(
                'recovered a relic at their site, spending 1 Supply; gained 1 favor from the Hearth bank (Welcoming Party)'
            )
        })

        it('Insect Swarm: the favor an enemy’s card added to the attacker’s plan follows the Campaign row', () => {
            expect(
                describeAction(
                    action({
                        type: ActionType.Campaign,
                        playerId: 'p2',
                        defender: { kind: 'player', playerId: 'p3' },
                        targets: [{ kind: CampaignTargetKind.Relic, cardId: 'relic.grand-mask' }],
                        attackDice: 7,
                        plans: [{ cardId: 'denizen.nomad.horse-archers', powerIndex: 0 }],
                        metadata: {
                            supplySpent: 2,
                            battle: {
                                attackPool: 10,
                                defensePool: 5,
                                defense: 0,
                                swords: 0,
                                skullsKilled: 0,
                                plansUsed: ['denizen.nomad.horse-archers'],
                                planNotes: ['Insect Swarm: p2 burned 1 favor'],
                                awaitingDefender: true
                            }
                        }
                    }),
                    nameOf
                )
            ).toMatch(/using Horse Archers; .*; burned 1 favor \(Insect Swarm\)$/)
        })

        it('a battle plan’s gain follows the battle row that recorded it, in its owner’s colour', () => {
            const sacrifice = action({
                type: ActionType.CampaignSacrifice,
                playerId: 'p2',
                sacrifice: 3,
                metadata: {
                    sacrificed: 3,
                    attackerVictorious: false,
                    sacrificedOwner: IMPERIAL_WARBANDS,
                    planNotes: [
                        "Field Promotion: gained 3 of p3's warbands",
                        "Cursed Cauldron: gained 2 of p3's warbands, one per enemy warband killed"
                    ]
                }
            })
            expect(describeAction(sacrifice, nameOf)).toBe(
                "sacrificed 3 warbands and lost the battle; gained 3 of Cass's warbands (Field Promotion); gained 2 of Cass's warbands, one per enemy warband killed (Cursed Cauldron)"
            )
            expect(pieces(sacrifice)).toEqual([
                { count: 3, owner: IMPERIAL_WARBANDS },
                { count: 3, owner: 'p3' },
                { count: 2, owner: 'p3' }
            ])
            const planNotes = ["Bear Traps: killed a warband on p2's board"]
            expect(
                describeAction(
                    action({
                        type: ActionType.CampaignDefend,
                        playerId: 'p3',
                        plans: [],
                        metadata: { plansUsed: ['Bear Traps'], swords: 2, defense: 3, planNotes }
                    }),
                    nameOf
                )
            ).toBe(
                "used Bear Traps; 2 swords against 3 defense; killed a warband on Bob's board (Bear Traps)"
            )
            // Hospital — the warband is held for its site, not killed (revision 13).
            const heldNotes = ["Bear Traps: a warband on p2's board goes to Hospital's site"]
            expect(
                describeAction(
                    action({
                        type: ActionType.CampaignDefend,
                        playerId: 'p3',
                        plans: [],
                        metadata: {
                            plansUsed: ['Bear Traps'],
                            swords: 2,
                            defense: 3,
                            planNotes: heldNotes
                        }
                    }),
                    nameOf
                )
            ).toBe(
                "used Bear Traps; 2 swords against 3 defense; a warband on Bob's board goes to Hospital's site (Bear Traps)"
            )
            expect(
                describeAction(
                    action({
                        type: ActionType.CampaignDefeatKills,
                        playerId: 'p3',
                        kills: [],
                        metadata: { defeatKilled: 1, planNotes }
                    }),
                    nameOf
                )
            ).toBe(
                "picked the defense's losses: 1 warband killed; killed a warband on Bob's board (Bear Traps)"
            )
            const battle = {
                attackPool: 2,
                defensePool: 1,
                swords: 2,
                defense: 1,
                skullsKilled: 0,
                planNotes
            }
            expect(
                describeAction(
                    action({
                        type: ActionType.Campaign,
                        playerId: 'p2',
                        defender: { kind: 'bandits' },
                        targets: [],
                        attackDice: 1,
                        metadata: { battle }
                    }),
                    nameOf
                )
            ).toBe(
                'campaigned against the bandits; 2 swords against 1 defense; killed a warband on their own board (Bear Traps)'
            )
            expect(
                describeAction(
                    action({
                        type: ActionType.CampaignAttackPlans,
                        playerId: 'p2',
                        plans: [],
                        metadata: { battle }
                    }),
                    nameOf
                )
            ).toBe(
                'used no battle plans; 2 swords against 1 defense; killed a warband on their own board (Bear Traps)'
            )
            expect(
                describeAction(
                    action({
                        type: ActionType.AnswerConsent,
                        playerId: 'p3',
                        granted: false,
                        metadata: { kind: 'joinDefence', askingPlayerId: 'p2', battle }
                    }),
                    nameOf
                )
            ).toBe(
                "stayed out of the battle; 2 swords against 1 defense; killed a warband on Bob's board (Bear Traps)"
            )
        })

        it('Warning Signals’ moves name each site, a site to a site among them', () => {
            const planNotes = [
                'Warning Signals: p3 moved 2 from slot.cradle.0 to slot.provinces.0; 1 from the board to slot.cradle.0'
            ]
            expect(
                describeAction(
                    action({
                        type: ActionType.CampaignDefend,
                        playerId: 'p3',
                        plans: [],
                        metadata: {
                            plansUsed: ['Warning Signals'],
                            swords: 2,
                            defense: 3,
                            planNotes
                        }
                    }),
                    nameOf
                )
            ).toBe(
                'used Warning Signals; 2 swords against 3 defense; moved 2 from Cradle 1 to Provinces 1; 1 from the board to Cradle 1 (Warning Signals)'
            )
        })

        it('Warning Signals declared with nothing to move reads that it moved nothing', () => {
            const planNotes = ['Warning Signals: p3 moved nothing']
            expect(
                describeAction(
                    action({
                        type: ActionType.CampaignDefend,
                        playerId: 'p3',
                        plans: [],
                        metadata: {
                            plansUsed: ['Warning Signals'],
                            swords: 2,
                            defense: 3,
                            planNotes
                        }
                    }),
                    nameOf
                )
            ).toBe(
                'used Warning Signals; 2 swords against 3 defense; moved nothing (Warning Signals)'
            )
        })

        it('the victor’s plans follow the spoils, after the placements', () => {
            const row = action({
                type: ActionType.CampaignResolveVictory,
                playerId: 'p2',
                placements: [{ siteId: PLAINS, owner: IMPERIAL_WARBANDS, count: 2 }],
                burnFavor: false,
                metadata: {
                    warbandsPlaced: 2,
                    relicsTaken: [],
                    bannersSeized: [],
                    seizeBurned: 0,
                    favorBurned: 0,
                    triggered: ['Field Promotion: gained 3 Imperial warbands']
                }
            })
            expect(describeAction(row, nameOf)).toBe(
                'took the spoils: placed 2 Imperial warbands at Provinces 1; gained 3 Imperial warbands (Field Promotion)'
            )
            expect(pieces(row)).toEqual([
                { count: 2, owner: IMPERIAL_WARBANDS },
                { count: 3, owner: IMPERIAL_WARBANDS }
            ])
        })

        describe('R-5.5.8 — Second Wind’s grant on the row that recorded it: "free Travel and Campaign next (Second Wind)"', () => {
            // The engine's note, unchanged since the card was built.
            const SECOND_WIND_NOTE =
                'Second Wind: the next Travel, and then a Campaign, cost no Supply'
            const spoils = (
                metadata: Record<string, unknown>,
                fields: Record<string, unknown> = {}
            ) =>
                describeAction(
                    action({
                        type: ActionType.CampaignResolveVictory,
                        playerId: 'p1',
                        placements: [{ siteId: PLAINS, owner: 'p1', count: 2 }],
                        burnFavor: false,
                        ...fields,
                        metadata: {
                            warbandsPlaced: 2,
                            relicsTaken: [],
                            bannersSeized: [],
                            seizeBurned: 0,
                            favorBurned: 0,
                            ...metadata
                        }
                    }),
                    nameOf
                )

            it('a victory on the attacker’s own turn', () => {
                expect(spoils({ triggered: [SECOND_WIND_NOTE] })).toBe(
                    'took the spoils: placed 2 warbands at Provinces 1; free Travel and Campaign next (Second Wind)'
                )
            })

            it('a victory in a Sneak Attack, out of turn, reads the same', () => {
                const row = spoils(
                    {
                        warbandsPlaced: 0,
                        favorBurned: 2,
                        defenderPlayerId: 'p2',
                        resumeMachineState: MachineState.ActPhase,
                        triggered: [SECOND_WIND_NOTE]
                    },
                    { placements: [], burnFavor: true }
                )
                expect(row).toBe(
                    'took the spoils: burned 2 favor from Bob; free Travel and Campaign next (Second Wind)'
                )
            })

            it('the answer a banish waited on carries it, after the burn kept for it', () => {
                const row = describeAction(
                    action({
                        type: ActionType.AnswerQuestion,
                        playerId: 'p3',
                        answer: {
                            kind: PowerQuestionKind.ShroudedWoodDestination,
                            siteId: 'slot.cradle.0'
                        },
                        metadata: {
                            cardId: 'site.shrouded-wood',
                            kind: PowerQuestionKind.ShroudedWoodDestination,
                            summary: 'sent p2 to slot.cradle.0',
                            triggered: ['p1 burned 2 favor', SECOND_WIND_NOTE],
                            resumeMachineState: MachineState.ActPhase,
                            last: true
                        }
                    }),
                    nameOf
                )
                expect(row).toBe(
                    'Shrouded Wood: sent Bob to Cradle 1; Alice burned 2 favor; free Travel and Campaign next (Second Wind)'
                )
            })

            it('a victory without it prints the row it always did', () => {
                expect(spoils({})).toBe('took the spoils: placed 2 warbands at Provinces 1')
                expect(
                    describeAction(
                        action({
                            type: ActionType.CampaignSacrifice,
                            playerId: 'p1',
                            sacrifice: 1,
                            metadata: { sacrificed: 1, attackerVictorious: true }
                        }),
                        nameOf
                    )
                ).toBe('sacrificed 1 warband and won the battle')
            })

            it('beside another plan’s note, each keeps the order it was recorded in, one clause each', () => {
                expect(
                    spoils({ triggered: ['Field Promotion: gained 3 warbands', SECOND_WIND_NOTE] })
                ).toBe(
                    'took the spoils: placed 2 warbands at Provinces 1; gained 3 warbands (Field Promotion); free Travel and Campaign next (Second Wind)'
                )
                expect(
                    spoils({ triggered: [SECOND_WIND_NOTE, 'Field Promotion: gained 3 warbands'] })
                ).toBe(
                    'took the spoils: placed 2 warbands at Provinces 1; free Travel and Campaign next (Second Wind); gained 3 warbands (Field Promotion)'
                )
            })
        })

        it('a record without them prints the line it always did', () => {
            expect(
                describeAction(
                    action({
                        type: ActionType.SearchResolve,
                        playerId: 'p2',
                        keptCardId: 'denizen.discord.a-small-favor',
                        discardOrder: [],
                        play: SearchPlay.Adviser,
                        metadata: { ...searched, playedCardId: 'denizen.discord.a-small-favor' }
                    }),
                    nameOf
                )
            ).toBe('kept A Small Favor and played it as an adviser')
            expect(
                describeAction(
                    action({
                        type: ActionType.Travel,
                        playerId: 'p2',
                        siteId: PLAINS,
                        metadata: { supplySpent: 2 }
                    }),
                    nameOf
                )
            ).toBe('traveled to Provinces 1, spending 2 Supply')
            expect(
                describeAction(
                    action({
                        type: ActionType.CampaignSacrifice,
                        playerId: 'p2',
                        sacrifice: 3,
                        metadata: { sacrificed: 3, attackerVictorious: true }
                    }),
                    nameOf
                )
            ).toBe('sacrificed 3 warbands and won the battle')
        })

        it('a game recorded before the gains named their owner draws a bare count as it did: the actor’s own', () => {
            const row = action({
                type: ActionType.SearchResolve,
                playerId: 'p2',
                keptCardId: 'denizen.discord.a-small-favor',
                discardOrder: [],
                play: SearchPlay.Adviser,
                metadata: {
                    ...searched,
                    playedCardId: 'denizen.discord.a-small-favor',
                    whenPlayed: 'gained 4 warbands'
                }
            })
            expect(pieces(row)).toEqual([{ count: 4, owner: 'p2' }])
        })
    })
})

describe('Vow of Kinship — what its holder paid from the Nomad bank, its own row after the power', () => {
    const PLAGUE = 'denizen.arcane.plague-engines'
    const DISSENT = 'denizen.discord.dissent'
    const paid = (cardId: string, favor: number, summary: string) =>
        action({
            type: ActionType.AnswerQuestion,
            playerId: 'p2',
            answer: { kind: PowerQuestionKind.PayFromHomeBank, favor },
            metadata: {
                cardId,
                kind: PowerQuestionKind.PayFromHomeBank,
                summary,
                resumeMachineState: MachineState.ActPhase,
                last: true
            }
        })

    it('Plague Engines: the count from the Nomad bank into the Arcane bank, or none', () => {
        const line = describeAction(
            paid(PLAGUE, 2, 'paid 2 favor from the nomad bank into the arcane bank'),
            nameOf,
            'p1'
        )
        expect(line).toBe('Plague Engines: paid 2 favor from the Nomad bank into the Arcane bank')
        expect(tokenParts(line).filter((part) => part.kind === 'suit')).toEqual([
            { kind: 'suit', suit: Suit.Nomad, bank: true },
            { kind: 'suit', suit: Suit.Arcane, bank: true }
        ])
        expect(describeAction(paid(PLAGUE, 0, 'paid no favor'), nameOf, 'p1')).toBe(
            'Plague Engines: paid no favor'
        )
    })

    it('Dissent: the count from the Nomad bank onto the card', () => {
        expect(
            describeAction(
                paid(DISSENT, 1, 'paid 1 favor from the nomad bank onto it'),
                nameOf,
                'p1'
            )
        ).toBe('Dissent: paid 1 favor from the Nomad bank onto it')
    })

    it('Dissent discarded before the answer: the count from the Nomad bank into the Discord bank, as Plague Engines reads', () => {
        const line = describeAction(
            paid(DISSENT, 2, 'paid 2 favor from the nomad bank into the discord bank'),
            nameOf,
            'p1'
        )
        expect(line).toBe('Dissent: paid 2 favor from the Nomad bank into the Discord bank')
        expect(tokenParts(line).filter((part) => part.kind === 'suit')).toEqual([
            { kind: 'suit', suit: Suit.Nomad, bank: true },
            { kind: 'suit', suit: Suit.Discord, bank: true }
        ])
    })
})

describe('a Tribunal deal claimed kept or left unconfirmed', () => {
    const DEAL = {
        id: 'd1',
        proposerPlayerId: 'p2',
        counterpartyPlayerId: 'p1',
        proposerPromise: 'I will not campaign against you',
        round: 2
    }
    it('the claim names the party asked to confirm it', () => {
        const claim = action({
            type: ActionType.ClaimDealKept,
            playerId: 'p1',
            dealId: 'd1',
            metadata: { askedPlayerId: 'p2' }
        })
        expect(describeAction(claim, nameOf)).toBe(
            'asked Bob to confirm their Tribunal deal was kept'
        )
    })
    it('leaving it unconfirmed names the other party, whichever side left it', () => {
        const left = (playerId: string) =>
            describeAction(
                action({
                    type: ActionType.LeaveDealUnconfirmed,
                    playerId,
                    dealId: 'd1',
                    metadata: { deal: DEAL }
                }),
                nameOf
            )
        expect(left('p1')).toBe('left the Tribunal deal with Bob unconfirmed; it is closed')
        expect(left('p2')).toBe('left the Tribunal deal with Alice unconfirmed; it is closed')
    })
    // The asked party is the answer's own seat; the claimant is the deal's other party, from the record.
    const answered = (playerId: string, kept: boolean) =>
        action({
            type: ActionType.AnswerQuestion,
            playerId,
            answer: { kind: PowerQuestionKind.DealKept, kept },
            metadata: {
                cardId: 'site.the-tribunal',
                kind: PowerQuestionKind.DealKept,
                summary: kept
                    ? 'confirmed the deal with p1 was kept'
                    : 'said the deal with p1 was not kept',
                resumeMachineState: MachineState.ActPhase,
                last: true,
                answeredDeal: DEAL
            }
        })
    it('"Yes, it was kept" closes the deal: "confirmed the Tribunal deal with <claimant> was kept; it is closed"', () => {
        expect(describeAction(answered('p2', true), nameOf)).toBe(
            'confirmed the Tribunal deal with Alice was kept; it is closed'
        )
        expect(describeAction(answered('p1', true), nameOf)).toBe(
            'confirmed the Tribunal deal with Bob was kept; it is closed'
        )
    })
    it('"Not kept" leaves it open: "answered not kept; the deal with <claimant> stays open"', () => {
        expect(describeAction(answered('p2', false), nameOf)).toBe(
            'answered not kept; the deal with Alice stays open'
        )
        expect(describeAction(answered('p1', false), nameOf)).toBe(
            'answered not kept; the deal with Bob stays open'
        )
    })
})

describe('R-5.1.4.IV — a Conspiracy row says what it took, and from whom', () => {
    const CONSPIRACY = 'vision.conspiracy'
    const CAULDRON = 'relic.cursed-cauldron'
    const INQUISITOR = 'denizen.arcane.inquisitor'
    const fromBob = (take: ConspiracyTake): ConspiracyPlay => ({ targetPlayerId: 'p2', take })
    const relic: ConspiracyTake = { kind: 'relic', cardId: CAULDRON }
    const banner: ConspiracyTake = { kind: 'banner', banner: Banner.PeoplesFavor }

    /** p1 turns the facedown Conspiracy faceup beside p2, who holds the Cauldron and the People's Favor. */
    function flipped(conspiracy?: ConspiracyPlay): GameAction {
        const state = testState(
            [
                testPlayer({
                    playerId: 'p1',
                    color: Color.Yellow,
                    siteId: 'c1',
                    secrets: 2,
                    advisers: [
                        { cardId: CONSPIRACY, faceUp: false },
                        { cardId: 'denizen.hearth.awaited-return', faceUp: true },
                        { cardId: 'denizen.beast.threatening-roar', faceUp: true }
                    ]
                }),
                testPlayer({
                    playerId: 'p2',
                    color: Color.Purple,
                    siteId: 'c1',
                    secrets: 2,
                    relicIds: [CAULDRON],
                    advisers: [
                        { cardId: 'denizen.hearth.saddle-makers', faceUp: true },
                        { cardId: 'denizen.beast.true-names', faceUp: true }
                    ]
                })
            ],
            {
                machineState: MachineState.ActPhase,
                denizensBySite: { c1: [] },
                banners: testBanners({ [Banner.PeoplesFavor]: 'p2' })
            }
        )
        const played = new HydratedPlayFacedownAdviser(
            buildAction(PlayFacedownAdviser, {
                playerId: 'p1',
                cardId: CONSPIRACY,
                play: SearchPlay.Conspiracy,
                ...(conspiracy ? { conspiracy } : {})
            })
        )
        played.apply(state)
        return played.dehydrate()
    }

    it('the facedown play: the secret burned, the relic taken and the seat it was taken from, to every viewer', () => {
        const took = flipped(fromBob(relic))
        // The actor, the player taken from, a third player and a spectator.
        expect(describeAction(took, nameOf, 'p1')).toBe(
            'played the Conspiracy and burned 1 secret; took Cursed Cauldron from Bob'
        )
        expect(describeAction(took, nameOf, 'p2')).toBe(
            'played the Conspiracy and burned 1 secret; took Cursed Cauldron from you'
        )
        expect(describeAction(took, nameOf, 'p3')).toBe(
            'played the Conspiracy and burned 1 secret; took Cursed Cauldron from Bob'
        )
        expect(describeAction(took, nameOf)).toBe(
            'played the Conspiracy and burned 1 secret; took Cursed Cauldron from Bob'
        )
    })

    it('the facedown play: a banner taken reads as seized, after the secret burned', () => {
        const seized = flipped(fromBob(banner))
        expect(describeAction(seized, nameOf, 'p1')).toBe(
            'played the Conspiracy and burned 1 secret; seized the People’s Favor from Bob'
        )
        expect(describeAction(seized, nameOf, 'p2')).toBe(
            'played the Conspiracy and burned 1 secret; seized the People’s Favor from you'
        )
        expect(describeAction(seized, nameOf)).toBe(
            'played the Conspiracy and burned 1 secret; seized the People’s Favor from Bob'
        )
    })

    // The action and the History rows carry no state before the play, so a declined take and
    // one no one could be the target of read alike: "took nothing".
    it('the facedown play with no take: "and took nothing", to every viewer', () => {
        const none = flipped()
        for (const viewer of ['p1', 'p2', 'p3', undefined]) {
            expect(describeAction(none, nameOf, viewer)).toBe(
                'played the Conspiracy and took nothing'
            )
        }
    })

    it('the Search keep: the take after the play', () => {
        const kept = (conspiracy?: ConspiracyPlay) =>
            describeAction(
                action({
                    type: ActionType.SearchResolve,
                    playerId: 'p1',
                    keptCardId: CONSPIRACY,
                    discardOrder: [],
                    play: SearchPlay.Conspiracy,
                    ...(conspiracy ? { conspiracy } : {}),
                    // A Search that drew the Conspiracy alone: nothing else to discard.
                    metadata: { playedCardId: CONSPIRACY, discardedCount: 0, discardedCardIds: [] }
                }),
                nameOf
            )
        expect(kept(fromBob(relic))).toBe(
            'kept Conspiracy and played the Conspiracy and burned 1 secret; took Cursed Cauldron from Bob'
        )
        expect(kept(fromBob(banner))).toBe(
            'kept Conspiracy and played the Conspiracy and burned 1 secret; seized the People’s Favor from Bob'
        )
        expect(kept()).toBe('kept Conspiracy and played the Conspiracy and took nothing')
    })

    it('the Inquisitor answer: what was taken, in place of the bare "took from"', () => {
        const answered = (conspiracy: ConspiracyPlay | undefined, summary: string) =>
            describeAction(
                action({
                    type: ActionType.AnswerQuestion,
                    playerId: 'p1',
                    answer: {
                        kind: PowerQuestionKind.PlayOrDiscardConspiracy,
                        play: true,
                        ...(conspiracy ? { conspiracy } : {})
                    },
                    metadata: {
                        cardId: INQUISITOR,
                        kind: PowerQuestionKind.PlayOrDiscardConspiracy,
                        summary
                    }
                }),
                nameOf,
                'p2'
            )
        expect(answered(fromBob(relic), 'played the Conspiracy and took from p2')).toBe(
            'Inquisitor: played the Conspiracy and burned 1 secret; took Cursed Cauldron from you'
        )
        expect(answered(fromBob(banner), 'played the Conspiracy and took from p2')).toBe(
            'Inquisitor: played the Conspiracy and burned 1 secret; seized the People’s Favor from you'
        )
        expect(answered(undefined, 'played the Conspiracy')).toBe(
            'Inquisitor: played the Conspiracy and took nothing'
        )
    })
})

describe('a History line names a discard pile by its region as the board prints it', () => {
    it('a pile deposit: "went to the bottom of the Provinces discard pile"', () => {
        const used = action({
            type: ActionType.UseActionPower,
            playerId: 'p1',
            cardId: CARD,
            powerIndex: 0,
            choices: [],
            metadata: {
                summary: 'used it',
                pileDeposits: [
                    { region: 'provinces', cardIds: ['denizen.order.messenger'], bottom: true }
                ]
            }
        })
        expect(describeAction(used, nameOf, 'p1')).toContain(
            'Messenger went to the bottom of the Provinces discard pile'
        )
        expect(describeAction(used, nameOf, 'p2')).toContain(
            'cards went to the bottom of the Provinces discard pile'
        )
    })

    it('a Search discard to a named pile: "2 cards went to the Hinterland discard pile"', () => {
        const resolved = action({
            type: ActionType.SearchResolve,
            playerId: 'p1',
            keptCardId: 'x',
            discardOrder: [],
            play: SearchPlay.Adviser,
            metadata: { discardedCount: 2, discardPileRegion: 'hinterland' }
        })
        expect(describeAction(resolved, nameOf, 'p2')).toContain(
            '2 cards went to the Hinterland discard pile'
        )
    })

    it('a discard to the bottom: "to the bottom of the Cradle discard pile (Bracken)"', () => {
        const answered = action({
            type: ActionType.AnswerQuestion,
            playerId: 'p1',
            answer: { kind: PowerQuestionKind.PlayOrDiscardVision, play: SearchPlay.Discard },
            metadata: {
                cardId: 'denizen.discord.false-prophet',
                kind: PowerQuestionKind.PlayOrDiscardVision,
                summary: 'False Prophet: discarded vision.faith',
                resumeMachineState: MachineState.ActPhase,
                last: true,
                modifiers: ['denizen.beast.bracken'],
                discardPileRegion: 'cradle',
                discardToBottom: true
            }
        })
        expect(describeAction(answered, nameOf, 'p2')).toContain(
            'discarded it to the bottom of the Cradle discard pile (Bracken)'
        )
    })

    it('a merged pile: "the Provinces discard pile went onto the Hinterland pile"', () => {
        const used = action({
            type: ActionType.UseActionPower,
            playerId: 'p1',
            cardId: CARD,
            powerIndex: 0,
            choices: [],
            metadata: { summary: 'used it', mergePiles: { from: 'provinces', to: 'hinterland' } }
        })
        expect(describeAction(used, nameOf, 'p2')).toContain(
            'the Provinces discard pile went onto the Hinterland pile'
        )
    })
})

// Land Warden: "You may play two cards you draw (instead of one) if you play at least one card to a site."
describe('Land Warden — a Search names its second card as it names the kept one', () => {
    const LAND_WARDEN = 'denizen.hearth.land-warden'
    const ALCHEMIST = 'denizen.arcane.alchemist'
    const WOLVES = 'denizen.beast.wolves'
    const LONGBOWS = 'denizen.order.longbows'
    const seats = {
        player: (playerId: string) => ({ dana: 'Dana', rhys: 'Rhys' })[playerId] ?? playerId,
        site: slotLabel,
        seats: ['dana', 'rhys']
    }

    /** Today's game: Dana, at the empty Plains with Land Warden faceup, has searched Alchemist, Wolves and Longbows. */
    function searched() {
        const state = testState(
            [
                testPlayer({
                    playerId: 'dana',
                    color: Color.Red,
                    siteId: 'c1',
                    favor: 3,
                    supply: 6,
                    advisers: [{ cardId: LAND_WARDEN, faceUp: true }]
                }),
                testPlayer({
                    playerId: 'rhys',
                    color: Color.Purple,
                    status: PlayerStatus.Chancellor,
                    siteId: 'c2',
                    favor: 2
                })
            ],
            {
                oathRevision: CURRENT_OATH_REVISION,
                round: 3,
                denizensBySite: { c1: [], c2: [], p1: [], h1: [] },
                siteCards: {
                    c1: 'site.plains',
                    c2: 'site.river',
                    p1: 'site.marshes',
                    h1: 'site.mountain'
                }
            }
        )
        openTurn(state, 'dana')
        state.requireVault().worldDeck = [ALCHEMIST, WOLVES, LONGBOWS]
        new HydratedSearch(
            buildAction(Search, {
                playerId: 'dana',
                drawFrom: SearchSource.WorldDeck,
                revealsInfo: true,
                modifiers: [
                    {
                        cardId: LAND_WARDEN,
                        powerIndex: powerIndexOf(LAND_WARDEN, PowerTiming.Modifier)
                    }
                ]
            })
        ).apply(state)
        state.machineState = MachineState.Searching
        return state
    }

    /** The resolve as the engine records it, then as Dana, Rhys and a spectator each receive it. */
    function rows(fields: Record<string, unknown>) {
        const state = searched()
        const resolve = new HydratedSearchResolve(
            buildAction(SearchResolve, { playerId: 'dana', discardOrder: [LONGBOWS], ...fields })
        )
        resolve.apply(state)
        const record = resolve.dehydrate()
        const seen = (perspective: Parameters<typeof OathVisibility.actions.project>[1]) =>
            OathVisibility.actions.project(record, perspective) as GameAction
        return {
            dana: describeAction(seen({ kind: 'player', playerId: 'dana' }), seats, 'dana'),
            rhys: describeAction(seen({ kind: 'player', playerId: 'rhys' }), seats, 'rhys'),
            spectator: describeAction(seen({ kind: 'spectator' }), seats)
        }
    }

    const ALCHEMIST_TO_SITE = { keptCardId: ALCHEMIST, play: SearchPlay.Site }

    it('Wolves to the site: "; played Wolves to your own site" to Dana, "their own site" to every other seat', () => {
        const lines = rows({
            ...ALCHEMIST_TO_SITE,
            secondPlay: { cardId: WOLVES, play: SearchPlay.Site }
        })
        expect(lines.dana).toBe(
            'kept Alchemist and played it to your own site, gaining 2 favor; played Wolves to your own site; Longbows went to the Provinces discard pile'
        )
        expect(lines.rhys).toBe(
            'kept Alchemist and played it to their own site, gaining 2 favor; played Wolves to their own site; 1 card went to the Provinces discard pile'
        )
        expect(lines.spectator).toBe(lines.rhys)
    })

    it('Wolves faceup as an adviser: "; played Wolves as an adviser"', () => {
        const lines = rows({
            ...ALCHEMIST_TO_SITE,
            secondPlay: { cardId: WOLVES, play: SearchPlay.Adviser, faceUp: true }
        })
        expect(lines.dana).toBe(
            'kept Alchemist and played it to your own site, gaining 1 favor; played Wolves as an adviser; Longbows went to the Provinces discard pile'
        )
        expect(lines.rhys).toBe(
            'kept Alchemist and played it to their own site, gaining 1 favor; played Wolves as an adviser; 1 card went to the Provinces discard pile'
        )
        expect(lines.spectator).toBe(lines.rhys)
    })

    it('R-9.4 — Wolves facedown as an adviser: "; played a card as an adviser, facedown", to Dana as well', () => {
        const lines = rows({
            ...ALCHEMIST_TO_SITE,
            secondPlay: { cardId: WOLVES, play: SearchPlay.Adviser, faceUp: false }
        })
        expect(lines.rhys).toBe(
            'kept Alchemist and played it to their own site, gaining 1 favor; played a card as an adviser, facedown; 1 card went to the Provinces discard pile'
        )
        expect(lines.spectator).toBe(lines.rhys)
        // A facedown kept card is "a card" to its own player too: the row names only what the play showed.
        expect(lines.dana).toBe(
            'kept Alchemist and played it to your own site, gaining 1 favor; played a card as an adviser, facedown; Longbows went to the Provinces discard pile'
        )
        for (const line of Object.values(lines)) expect(line).not.toContain('Wolves')
    })

    it('R-9.4 — a facedown kept card and Wolves to the site: each card is named only where its play showed it', () => {
        const lines = rows({
            keptCardId: ALCHEMIST,
            play: SearchPlay.Adviser,
            faceUp: false,
            secondPlay: { cardId: WOLVES, play: SearchPlay.Site }
        })
        expect(lines.dana).toBe(
            'kept a card and played it as an adviser, facedown, gaining 1 favor; played Wolves to your own site; Longbows went to the Provinces discard pile'
        )
        expect(lines.rhys).toBe(
            'kept a card and played it as an adviser, facedown, gaining 1 favor; played Wolves to their own site; 1 card went to the Provinces discard pile'
        )
        expect(lines.spectator).toBe(lines.rhys)
        for (const line of Object.values(lines)) expect(line).not.toContain('Alchemist')
    })

    it('a record that does not name the second card reads "a card"', () => {
        const row = action({
            type: ActionType.SearchResolve,
            playerId: 'dana',
            keptCardId: ALCHEMIST,
            discardOrder: [],
            play: SearchPlay.Site,
            secondPlay: { cardId: WOLVES, play: SearchPlay.Site },
            metadata: {
                playedCardId: ALCHEMIST,
                favorGained: 2,
                discardedCount: 0,
                discardPileRegion: 'provinces'
            }
        })
        expect(describeAction(row, seats, 'rhys')).toBe(
            'kept Alchemist and played it to their own site, gaining 2 favor; played a card to their own site'
        )
    })

    it('the Vision second card keeps its own clause, once', () => {
        const row = action({
            type: ActionType.SearchResolve,
            playerId: 'dana',
            keptCardId: ALCHEMIST,
            discardOrder: [],
            play: SearchPlay.Site,
            secondPlay: { cardId: 'vision.conquest', play: SearchPlay.RevealedVision },
            metadata: {
                playedCardId: ALCHEMIST,
                secondPlayedCardId: 'vision.conquest',
                favorGained: 1,
                discardedCount: 0,
                discardPileRegion: 'provinces'
            }
        })
        expect(describeAction(row, seats, 'rhys')).toBe(
            'kept Alchemist and played it to their own site, gaining 1 favor; revealed Vision of Conquest as their own Vision'
        )
    })
})

// New Growth: "You may play [suit:beast] and [suit:hearth] cards to any site (that has space)."
// R-5.1.4.I — the People's Favor's holder may play to any site in their region.
describe('a Search names the site its kept card went to, when another than the searcher’s own', () => {
    const NEW_GROWTH = 'denizen.beast.new-growth'
    const WOLVES = 'denizen.beast.wolves'
    const TENTS = 'denizen.nomad.tents'
    const SCOUTS = 'denizen.order.scouts'
    const seats = (state: ReturnType<typeof testState>) => ({
        player: (playerId: string) => ({ dana: 'Dana', rhys: 'Rhys' })[playerId] ?? playerId,
        site: (slotId: string) => siteName(state, slotId),
        seats: ['dana', 'rhys']
    })

    /** Dana, at the Steppe, has searched Wolves and Tents; the Plains beside it and the Marshes are empty. */
    function searched({
        newGrowth = true,
        peoplesFavor = false,
        p1 = 'site.marshes',
        atP1 = [] as string[]
    } = {}) {
        const state = testState(
            [
                testPlayer({
                    playerId: 'dana',
                    color: Color.Red,
                    siteId: 'c1',
                    favor: 3,
                    supply: 6,
                    advisers: newGrowth ? [{ cardId: NEW_GROWTH, faceUp: true }] : []
                }),
                testPlayer({
                    playerId: 'rhys',
                    color: Color.Purple,
                    status: PlayerStatus.Chancellor,
                    siteId: 'h1',
                    favor: 2
                })
            ],
            {
                oathRevision: CURRENT_OATH_REVISION,
                round: 3,
                banners: testBanners(peoplesFavor ? { [Banner.PeoplesFavor]: 'dana' } : {}),
                denizensBySite: { c1: [], c2: [], p1: atP1, h1: [] },
                siteCards: {
                    c1: 'site.steppe',
                    c2: 'site.plains',
                    p1,
                    h1: 'site.mountain'
                }
            }
        )
        openTurn(state, 'dana')
        state.requireVault().worldDeck = [WOLVES, TENTS]
        const search = new HydratedSearch(
            buildAction(Search, {
                playerId: 'dana',
                drawFrom: SearchSource.WorldDeck,
                revealsInfo: true,
                modifiers: newGrowth
                    ? [
                          {
                              cardId: NEW_GROWTH,
                              powerIndex: powerIndexOf(NEW_GROWTH, PowerTiming.Modifier)
                          }
                      ]
                    : []
            })
        )
        search.apply(state)
        state.machineState = MachineState.Searching
        return { state, search: search.dehydrate() }
    }

    type Perspective = Parameters<typeof OathVisibility.actions.project>[1]
    /** A record as Dana, Rhys and a spectator each receive it. */
    function inEachView(state: ReturnType<typeof testState>, record: GameAction) {
        const seen = (perspective: Perspective) =>
            OathVisibility.actions.project(record, perspective) as GameAction
        const names = seats(state)
        return {
            dana: describeAction(seen({ kind: 'player', playerId: 'dana' }), names, 'dana'),
            rhys: describeAction(seen({ kind: 'player', playerId: 'rhys' }), names, 'rhys'),
            spectator: describeAction(seen({ kind: 'spectator' }), names)
        }
    }

    /** Wolves kept and played to a site, Tents discarded, as the engine records it. */
    function keptWolves(setup: Parameters<typeof searched>[0], fields: Record<string, unknown>) {
        const { state, search } = searched(setup)
        const choice = {
            keptCardId: WOLVES,
            discardOrder: [TENTS],
            play: SearchPlay.Site,
            ...fields
        }
        // The scene is one the game allows.
        expect(HydratedSearchResolve.reasonCannotResolve(state, 'dana', choice)).toBeUndefined()
        const resolve = new HydratedSearchResolve(
            buildAction(SearchResolve, { playerId: 'dana', ...choice })
        )
        resolve.apply(state)
        return { search: inEachView(state, search), kept: inEachView(state, resolve.dehydrate()) }
    }

    it('New Growth to the Plains: "kept Wolves and played it to Plains" in every view', () => {
        const { kept } = keptWolves({}, { toSiteId: 'c2' })
        expect(kept.dana).toBe(
            'kept Wolves and played it to Plains, gaining 1 favor; Tents went to the Provinces discard pile'
        )
        expect(kept.rhys).toBe(
            'kept Wolves and played it to Plains, gaining 1 favor; 1 card went to the Provinces discard pile'
        )
        expect(kept.spectator).toBe(kept.rhys)
    })

    it('New Growth is named once, on the Search row: "(New Growth)"', () => {
        const { search, kept } = keptWolves({}, { toSiteId: 'c2' })
        for (const line of Object.values(search))
            expect(line.match(/\(New Growth\)/g)).toHaveLength(1)
        for (const line of Object.values(kept)) expect(line).not.toContain('New Growth')
    })

    it('New Growth to a site in another region: "played it to Marshes"', () => {
        const { kept } = keptWolves({}, { toSiteId: 'p1' })
        expect(kept.dana).toMatch(/^kept Wolves and played it to Marshes, /)
        expect(kept.rhys).toMatch(/^kept Wolves and played it to Marshes, /)
        for (const line of Object.values(kept)) expect(line).not.toContain('own site')
    })

    it('R-5.1.4.I — the People’s Favor to the Plains, in the region: the site is named, with no card in brackets', () => {
        const { search, kept } = keptWolves(
            { newGrowth: false, peoplesFavor: true },
            { toSiteId: 'c2' }
        )
        expect(kept.dana).toMatch(/^kept Wolves and played it to Plains, /)
        expect(kept.rhys).toMatch(/^kept Wolves and played it to Plains, /)
        expect(kept.spectator).toBe(kept.rhys)
        for (const line of [...Object.values(search), ...Object.values(kept)])
            expect(line).not.toContain('(')
    })

    it('R-11.10 — a card discarded first at the other site follows the site: "played it to Great Slum, discarding Scouts first"', () => {
        const { kept } = keptWolves(
            { p1: 'site.great-slums', atP1: [SCOUTS] },
            { toSiteId: 'p1', discardFirstCardIds: [SCOUTS] }
        )
        expect(kept.dana).toMatch(
            /^kept Wolves and played it to Great Slum, discarding Scouts first/
        )
        expect(kept.rhys).toMatch(
            /^kept Wolves and played it to Great Slum, discarding Scouts first/
        )
    })

    it('a kept card to the searcher’s own site, with no other site named, reads as before', () => {
        const { kept } = keptWolves({}, {})
        expect(kept.dana).toMatch(/^kept Wolves and played it to your own site, /)
        expect(kept.rhys).toMatch(/^kept Wolves and played it to their own site, /)
        expect(kept.spectator).toBe(kept.rhys)
    })
})

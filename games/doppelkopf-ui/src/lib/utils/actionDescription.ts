import {
    gameCallDescription,
    isCallGameAction,
    isCascadedSystemAction,
    type GameAction
} from '@tabletop/common'
import {
    Call,
    isAnnounce,
    isDealHand,
    isDeclineArmut,
    isForceAnnouncement,
    isPassArmut,
    isReturnArmut,
    isTakeArmut,
    Pig,
    isEndHand,
    isPlayCard,
    isReserve,
    isResolveReservations,
    Said,
    Side,
    type DealResult,
    type ForceAnnouncementResult,
    type HandResult,
    type ResolveReservationsResult,
    type PlayCard
} from '@tabletop/doppelkopf'
import { cardLabel } from './cardText.js'
import { articled, contractDescription } from './contractText.js'
import { resultTitle, signed } from './scoreText.js'
import { announcedText } from './sideText.js'

export type Names = { name: (playerId: string) => string }

// A description in pieces, so the cards in it can be drawn as chips.
export type DescriptionPart = string | { card: string }
export type Description = readonly DescriptionPart[]

// A description as plain text, its cards written as their labels.
export function descriptionText(description: Description): string {
    return description
        .map((part) => (typeof part === 'string' ? part : cardLabel(part.card)))
        .join('')
}

// The stop a description takes at the end of its sentence: none after one that ends in "!".
export function stopAfter(description: Description): string {
    const last = description.at(-1)
    return typeof last === 'string' && /[.!?]$/.test(last) ? '' : '.'
}

function cards(cardIds: readonly string[]): DescriptionPart[] {
    return cardIds.flatMap((card, index): DescriptionPart[] =>
        index === 0 ? [{ card }] : [' ', { card }]
    )
}

export function describeHandResult(result: HandResult, names: Names): string {
    const re = result.rePlayerIds.map(names.name).join(' and ')
    return `${resultTitle(result)}, ${result.points[Side.Re]} to ${result.points[Side.Kontra]}; ${re} ${result.solo ? 'was' : 'were'} Re`
}

export function describeScoreChanges(result: HandResult, names: Names): string {
    return Object.entries(result.scoreChanges)
        .map(([playerId, change]) => `${names.name(playerId)} ${signed(change)}`)
        .join(', ')
}

function hochzeitOutcome(hochzeit: { partnerId?: string }, names: Names): string {
    return hochzeit.partnerId === undefined
        ? 'the Hochzeit is played alone'
        : `${names.name(hochzeit.partnerId)} is the Hochzeit partner`
}

const PigNames: Readonly<Record<Pig, string>> = {
    [Pig.Schweine]: 'Schweine',
    [Pig.Hyperschweine]: 'Hyperschweine'
}

function describePlay({ cardId, metadata }: PlayCard, who: string, names: Names): Description {
    const winner = metadata?.trickWinnerId
    const after = [
        ...(metadata?.pig === undefined ? [] : [`${PigNames[metadata.pig]}!`]),
        ...(winner === undefined ? [] : [`${names.name(winner)} won the trick`]),
        ...(metadata?.hochzeit === undefined ? [] : [hochzeitOutcome(metadata.hochzeit, names)])
    ]
    return [`${who} played `, { card: cardId }, ...after.map((text) => `; ${text}`)]
}

// "Anna dealt hand 3", or the same hand again, after five nines were shown.
function describeDeal({ dealerId, deal, again, fiveNines }: DealResult, names: Names): Description {
    const dealt = `${names.name(dealerId)} dealt hand ${deal}${again ? ' again' : ''}`
    if (fiveNines === undefined) {
        return [dealt]
    }
    return [
        `${dealt}; ${names.name(fiveNines.playerId)} has five nines (`,
        ...cards(fiveNines.cardIds),
        '): dealt again'
    ]
}

function describeForced(result: ForceAnnouncementResult, names: Names): string {
    const trick = `${names.name(result.playerId)}’s trick of 30 or more`
    return result.announced
        ? `${trick} forced ${announcedText(result.side, Call.Side)}`
        : `${trick}: their side had already announced`
}

// "Anna and Bob": names joined for a sentence.
export function listed(items: readonly string[]): string {
    return items.length < 2
        ? items.join('')
        : `${items.slice(0, -1).join(', ')} and ${items.at(-1)}`
}

// "Anna and Carl said Vorbehalt; Anna named a Hochzeit; Carl plays a Queen solo".
function describeReservations({ answers, named }: ResolveReservationsResult, names: Names): string {
    const reserving = answers.filter(({ said }) => said === Said.Vorbehalt)
    if (reserving.length === 0) {
        return 'All said gesund'
    }
    const told = named.map((contract, index) =>
        index === named.length - 1
            ? contractDescription(contract, names)
            : `${names.name(contract.playerId ?? '')} named ${articled(contract.kind)}`
    )
    return [
        `${listed(reserving.map(({ playerId }) => names.name(playerId)))} said Vorbehalt`,
        ...told
    ].join('; ')
}

// Describes an Action from its input and metadata alone, as plain text.
export function describeAction(action: GameAction, names: Names): string | undefined {
    const description = describeActionParts(action, names)
    return description === undefined ? undefined : descriptionText(description)
}

// Describes an Action from its input and metadata alone, in pieces.
export function describeActionParts(action: GameAction, names: Names): Description | undefined {
    const text = (described?: string): Description | undefined =>
        described === undefined ? undefined : [described]
    const who = action.playerId ? names.name(action.playerId) : ''
    switch (true) {
        case isDealHand(action):
            return action.metadata ? describeDeal(action.metadata, names) : undefined
        case isPassArmut(action):
            return [`${who} passed 3 cards`]
        case isTakeArmut(action):
            return [`${who} took the Armut`]
        case isDeclineArmut(action):
            return [`${who} declined the Armut`]
        case isReturnArmut(action):
            return [`${who} gave back 3 cards`]
        case isForceAnnouncement(action):
            return text(action.metadata && describeForced(action.metadata, names))
        case isAnnounce(action):
            return text(
                action.metadata &&
                    `${who} announced ${announcedText(action.metadata.side, action.call)}`
            )
        case isReserve(action):
            return [`${who} answered`]
        case isResolveReservations(action):
            return text(action.metadata && describeReservations(action.metadata, names))
        case isPlayCard(action):
            return describePlay(action, who, names)
        case isEndHand(action):
            return text(
                action.metadata &&
                    `${describeHandResult(action.metadata, names)} (${describeScoreChanges(action.metadata, names)})`
            )
        case isCallGameAction(action):
            return [gameCallDescription(action.call, names.name)]
        default:
            return undefined
    }
}

// The History Step that led to these actions' end: the latest User Action and the System Actions it
// set off, or a called game's ending, each described in order. Before any User Action, the System
// Actions that set up the game.
export function describeStep(actions: readonly GameAction[], names: Names): Description[] {
    const start = Math.max(
        0,
        actions.findLastIndex((action) => !isCascadedSystemAction(action))
    )
    return actions.slice(start).flatMap((action) => {
        const description = describeActionParts(action, names)
        return description === undefined ? [] : [description]
    })
}

import {
    ActionSource,
    gameCallDescription,
    isCallGameAction,
    isCascadedSystemAction,
    type GameAction
} from '@tabletop/common'
import {
    Contracts,
    FourthKing,
    isAnnounce,
    isBid,
    isCallKing,
    isChooseContract,
    isChooseTalonHalf,
    isDealHand,
    isEndHand,
    isGiveUp,
    isLayAway,
    isPass,
    isPickUpTalon,
    isPlayCard,
    isGiveTalonCard,
    isRevealTalon,
    isSayMeinSpiel,
    type CalledKing,
    type HandResult
} from '@tabletop/koenigrufen'
import { announcedItems } from './announcementText.js'
import { bidName } from './contractText.js'
import { cardLabel, StandardStyle, SuitSymbols, type CardStyle } from './cardStyle.js'

export type Names = { name: (playerId: string) => string }

// A description in pieces, so the cards and Kings in it can be drawn as chips.
export type DescriptionPart = string | { card: string } | { king: CalledKing }
export type Description = readonly DescriptionPart[]

// A description as plain text, its cards and Kings written as their labels.
export function descriptionText(description: Description, style: CardStyle): string {
    return description
        .map((part) => {
            if (typeof part === 'string') {
                return part
            }
            return 'card' in part ? cardLabel(part.card, style) : calledKingName(part.king)
        })
        .join('')
}

function cards(cardIds: readonly string[]): DescriptionPart[] {
    return cardIds.flatMap((card, index): DescriptionPart[] =>
        index === 0 ? [{ card }] : [' ', { card }]
    )
}

// Short, like the cards: K♠, or the fourth king (the one not in the caller's hand).
export function calledKingName(king: CalledKing): string {
    return king === FourthKing ? '4th K' : `K${SuitSymbols[king]}`
}

export function spokenKingName(king: CalledKing): string {
    return king === FourthKing ? 'the fourth King' : `the King of ${king}`
}

function signed(value: number): string {
    return value > 0 ? `+${value}` : String(value)
}

export function describeHandResult(result: HandResult, names: Names): string {
    const contract = Contracts[result.contract].name
    const side = result.partnerId
        ? `${names.name(result.declarerId)} and ${names.name(result.partnerId)}`
        : names.name(result.declarerId)
    if (result.givenUp) {
        return `${contract}: ${side} gave up`
    }
    if (result.playerPoints !== undefined) {
        const points = Object.entries(result.playerPoints)
            .map(([playerId, value]) => `${names.name(playerId)} ${value}`)
            .join(', ')
        return `${contract}: card points ${points}`
    }
    const outcome = result.made ? 'made it' : 'lost'
    if (result.declarerTricks !== undefined) {
        const tricks = `${result.declarerTricks} ${result.declarerTricks === 1 ? 'trick' : 'tricks'}`
        return `${contract}: ${side} took ${tricks} and ${outcome}`
    }
    return `${contract}: ${side} took ${result.declarerPoints} of 70 and ${outcome}`
}

export function describeScoreChanges(result: HandResult, names: Names): string {
    return Object.entries(result.scoreChanges)
        .map(([playerId, change]) => `${names.name(playerId)} ${signed(change)}`)
        .join(', ')
}

// Describes an Action from its input and metadata alone.
export function describeAction(
    action: GameAction,
    names: Names,
    style: CardStyle
): string | undefined {
    const description = describeActionParts(action, names)
    return description === undefined ? undefined : descriptionText(description, style)
}

// Describes an Action from its input and metadata alone, in pieces.
export function describeActionParts(action: GameAction, names: Names): Description | undefined {
    const who = action.playerId ? names.name(action.playerId) : ''
    switch (true) {
        case isDealHand(action):
            return action.metadata
                ? [`${names.name(action.metadata.dealerId)} dealt hand ${action.metadata.deal}`]
                : undefined
        case isSayMeinSpiel(action):
            return [`${who} said “Mein Spiel”`]
        case isBid(action):
            return [`${who} bid ${bidName(action)}`]
        case isPass(action):
            return [`${who} passed`]
        case isChooseContract(action):
            return [`${who} named ${bidName(action)}`]
        case isCallKing(action):
            return [`${who} called `, { king: action.king }]
        case isRevealTalon(action):
            return action.metadata
                ? [
                      'The talon was turned up: ',
                      ...action.metadata.halves.flatMap((half, index) => [
                          ...(index === 0 ? [] : [' | ']),
                          ...cards(half)
                      ])
                  ]
                : ['The talon was turned up']
        case isChooseTalonHalf(action):
            return [`${who} took `, ...cards(action.cardIds)]
        case isGiveUp(action):
            return [`${who} gave up with the called King in the talon`]
        case isPickUpTalon(action):
            return ['Declarer took the whole talon']
        case isLayAway(action): {
            const shown = action.metadata?.shown ?? []
            const count = action.cardIds?.length
            const laid = count === undefined ? 'cards' : `${count} cards`
            return shown.length > 0
                ? [`${who} laid away ${laid}, showing `, ...cards(shown)]
                : [`${who} laid away ${laid}`]
        }
        case isAnnounce(action): {
            const said = announcedItems(action, names)
            if (said.length > 0) {
                return [`${who} announced ${said.join(', ')}`]
            }
            return [
                action.source === ActionSource.System
                    ? `${who} had nothing to announce`
                    : `${who} passed`
            ]
        }
        case isPlayCard(action): {
            const winner = action.metadata?.trickWinnerId
            const played: DescriptionPart[] = [`${who} played `, { card: action.cardId }]
            const trick = action.metadata?.emperorTrick ? 'the Emperor Trick' : 'the trick'
            return winner ? [...played, `; ${names.name(winner)} won ${trick}`] : played
        }
        case isGiveTalonCard(action):
            return action.metadata
                ? [
                      `${names.name(action.metadata.playerId)} took the talon card `,
                      { card: action.metadata.cardId }
                  ]
                : ['A talon card was taken']
        case isEndHand(action):
            return action.metadata
                ? [
                      `${describeHandResult(action.metadata, names)} (${describeScoreChanges(action.metadata, names)})`
                  ]
                : undefined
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

function isAuctionAction(action: GameAction): boolean {
    return isSayMeinSpiel(action) || isBid(action) || isPass(action)
}

export type BiddingSince = {
    // Whether the viewer has bid, passed or said "Mein Spiel" in this hand's auction.
    spoken: boolean
    // What the others said since, or since the deal, in order.
    said: string[]
}

// The hand's bidding since the viewer last spoke in it, so a player whose turn comes round sees
// what changed without opening the history.
export function biddingSince(
    actions: readonly GameAction[],
    playerId: string | undefined,
    names: Names
): BiddingSince {
    const hand = actions.slice(actions.findLastIndex(isDealHand) + 1)
    const last = hand.findLastIndex(
        (action) => isAuctionAction(action) && action.playerId === playerId
    )
    const said = hand
        .slice(last + 1)
        .filter(isAuctionAction)
        .flatMap((action) => describeAction(action, names, StandardStyle) ?? [])
    return { spoken: last >= 0, said }
}

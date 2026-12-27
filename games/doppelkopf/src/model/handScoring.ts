import * as Type from 'typebox'
import { cardPoints, isCharlie, isFox, TotalPoints } from '../components/cards.js'
import {
    Call,
    CallSchema,
    heldCalls,
    highestCall,
    otherSide,
    Side,
    SideSchema,
    type Announcement
} from './announcements.js'
import type { CompletedTrick } from './tricks.js'

export enum ScoreKind {
    Won = 'won',
    HeldUnder = 'heldUnder',
    Announced = 'announced',
    Defied = 'defied',
    AgainstQueens = 'againstQueens',
    Doppelkopf = 'doppelkopf',
    FoxCaught = 'foxCaught',
    Charlie = 'charlie'
}

// One line of the score, TSR 7.2.2 and 7.2.3, in favour of `side`.
export type ScoreItem = Type.Static<typeof ScoreItem>
export const ScoreItem = Type.Object({
    kind: Type.Enum(ScoreKind),
    side: SideSchema,
    points: Type.Integer({ minimum: 1 }),
    // What the other side was held under, announced, or defied.
    call: Type.Optional(CallSchema),
    // Whose announcement it was.
    caller: Type.Optional(SideSchema),
    // Who won the trick that earned it.
    playerId: Type.Optional(Type.String())
})

export const ScoreChanges = Type.Record(Type.String(), Type.Integer())

export const SideTotals = Type.Object({
    [Side.Re]: Type.Integer({ minimum: 0 }),
    [Side.Kontra]: Type.Integer({ minimum: 0 })
})
export type SideTotals = Type.Static<typeof SideTotals>

export type PlayedHand = {
    readonly tricks: readonly CompletedTrick[]
    readonly announcements: readonly Announcement[]
    readonly rePlayerIds: readonly string[]
    readonly playerIds: readonly string[]
}

export type HandScore = {
    points: SideTotals
    tricks: SideTotals
    solo: boolean
    winner?: Side
    items: ScoreItem[]
    value: number
    scoreChanges: Record<string, number>
}

type Absage = Exclude<Call, Call.Side>

const Absagen: readonly Absage[] = [Call.No90, Call.No60, Call.No30, Call.Black]

// The points an Absage denies the other side; a Black one denies it every trick.
const DeniedPoints: Readonly<Record<Absage, number>> = {
    [Call.No90]: 90,
    [Call.No60]: 60,
    [Call.No30]: 30,
    [Call.Black]: 0
}

// TSR 7.2.2 (e) and (f): the points that defy an Absage by a whole step.
const DefyingPoints: Readonly<Record<Absage, number>> = {
    [Call.No90]: 120,
    [Call.No60]: 90,
    [Call.No30]: 60,
    [Call.Black]: 30
}

const DoppelkopfPoints = 40
const SoloistShare = 3

export function trickPoints(trick: CompletedTrick): number {
    return cardPoints(trick.plays.map((play) => play.cardId))
}

export function scoreHand(hand: PlayedHand): HandScore {
    const sideOf = (playerId: string) =>
        hand.rePlayerIds.includes(playerId) ? Side.Re : Side.Kontra
    const points: SideTotals = { [Side.Re]: 0, [Side.Kontra]: 0 }
    const tricks: SideTotals = { [Side.Re]: 0, [Side.Kontra]: 0 }
    for (const trick of hand.tricks) {
        points[sideOf(trick.winnerId)] += trickPoints(trick)
        tricks[sideOf(trick.winnerId)] += 1
    }
    const solo = hand.rePlayerIds.length === 1
    const taken = { points, tricks }
    const winner = [Side.Re, Side.Kontra].find((side) =>
        reachedGoal(side, taken, hand.announcements)
    )
    const items = [
        ...gameItems(winner, taken, hand.announcements),
        ...(solo ? [] : extraItems(winner, hand.tricks, sideOf))
    ]
    const value = items.reduce(
        (sum, item) => sum + (item.side === Side.Re ? item.points : -item.points),
        0
    )
    const scoreChanges = Object.fromEntries(
        hand.playerIds.map((playerId) => [
            playerId,
            sideOf(playerId) === Side.Re ? value * (solo ? SoloistShare : 1) : -value
        ])
    )
    return { points, tricks, solo, winner, items, value, scoreChanges }
}

type Taken = { readonly points: SideTotals; readonly tricks: SideTotals }

function highestAbsage(announcements: readonly Announcement[], side: Side): Absage | undefined {
    const highest = highestCall(announcements, side)
    return Absagen.find((absage) => absage === highest)
}

function isHeldUnder(side: Side, absage: Absage, { points, tricks }: Taken): boolean {
    return absage === Call.Black ? tricks[side] === 0 : points[side] < DeniedPoints[absage]
}

// TSR 7.1
function reachedGoal(side: Side, taken: Taken, announcements: readonly Announcement[]): boolean {
    const other = otherSide(side)
    const ours = highestAbsage(announcements, side)
    if (ours !== undefined) {
        return isHeldUnder(other, ours, taken)
    }
    const theirs = highestAbsage(announcements, other)
    if (theirs !== undefined) {
        return !isHeldUnder(side, theirs, taken)
    }
    const onlyKontraSaid =
        highestCall(announcements, Side.Kontra) !== undefined &&
        highestCall(announcements, Side.Re) === undefined
    const tieWinner = onlyKontraSaid ? Side.Re : Side.Kontra
    const half = TotalPoints / 2
    return taken.points[side] > half || (taken.points[side] === half && side === tieWinner)
}

function gameItems(
    winner: Side | undefined,
    taken: Taken,
    announcements: readonly Announcement[]
): ScoreItem[] {
    const sides = [Side.Re, Side.Kontra]
    const heldUnder = (side: Side): ScoreItem[] =>
        Absagen.filter((absage) => isHeldUnder(otherSide(side), absage, taken)).map((call) => ({
            kind: ScoreKind.HeldUnder,
            side,
            points: 1,
            call
        }))
    const defied = (side: Side): ScoreItem[] =>
        Absagen.filter(
            (absage) =>
                heldCalls(announcements, otherSide(side)).includes(absage) &&
                taken.points[side] >= DefyingPoints[absage]
        ).map((call) => ({ kind: ScoreKind.Defied, side, points: 1, call }))

    // TSR 7.1.3: with no winner, only these count.
    if (winner === undefined) {
        return sides.flatMap((side) => [...heldUnder(side), ...defied(side)])
    }
    const announced = sides.flatMap((caller) =>
        heldCalls(announcements, caller).map((call): ScoreItem => ({
            kind: ScoreKind.Announced,
            side: winner,
            points: call === Call.Side ? 2 : 1,
            call,
            caller
        }))
    )
    return [
        { kind: ScoreKind.Won, side: winner, points: 1 },
        ...heldUnder(winner),
        ...announced,
        ...sides.flatMap(defied)
    ]
}

// TSR 7.2.3
function extraItems(
    winner: Side | undefined,
    tricks: readonly CompletedTrick[],
    sideOf: (playerId: string) => Side
): ScoreItem[] {
    const items: ScoreItem[] = []
    if (winner === Side.Kontra) {
        items.push({ kind: ScoreKind.AgainstQueens, side: Side.Kontra, points: 1 })
    }
    tricks.forEach((trick, index) => {
        const side = sideOf(trick.winnerId)
        const earn = (kind: ScoreKind) =>
            items.push({ kind, side, points: 1, playerId: trick.winnerId })
        if (trickPoints(trick) >= DoppelkopfPoints) {
            earn(ScoreKind.Doppelkopf)
        }
        for (const play of trick.plays) {
            if (isFox(play.cardId) && sideOf(play.playerId) !== side) {
                earn(ScoreKind.FoxCaught)
            }
        }
        const winningCard = trick.plays.find((play) => play.playerId === trick.winnerId)
        if (index === tricks.length - 1 && winningCard && isCharlie(winningCard.cardId)) {
            earn(ScoreKind.Charlie)
        }
    })
    return items
}

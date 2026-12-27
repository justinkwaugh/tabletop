import * as Type from 'typebox'

export enum Side {
    Re = 're',
    Kontra = 'kontra'
}

export const SideSchema = Type.Enum(Side)

export function otherSide(side: Side): Side {
    return side === Side.Re ? Side.Kontra : Side.Re
}

// What a side can announce, from low to high: naming itself, then what it will hold the other to.
export enum Call {
    Side = 'side',
    No90 = 'no90',
    No60 = 'no60',
    No30 = 'no30',
    Black = 'black'
}

export const CallSchema = Type.Enum(Call)

export const Calls: readonly Call[] = [Call.Side, Call.No90, Call.No60, Call.No30, Call.Black]

export function callLevel(call: Call): number {
    return Calls.indexOf(call)
}

export type Announcement = Type.Static<typeof Announcement>
export const Announcement = Type.Object({
    playerId: Type.String(),
    side: SideSchema,
    call: CallSchema,
    cardsInHand: Type.Integer({ minimum: 0 }),
    // Made for the side by the forced-announcement house rule, at whatever time.
    forced: Type.Optional(Type.Literal(true))
})

export function highestCall(announcements: readonly Announcement[], side: Side): Call | undefined {
    return announcements
        .filter((announcement) => announcement.side === side)
        .map((announcement) => announcement.call)
        .reduce<Call | undefined>(
            (highest, call) =>
                highest === undefined || callLevel(call) > callLevel(highest) ? call : highest,
            undefined
        )
}

// Every call a side is held to: its highest and all those below it (TSR 6.4.3).
export function heldCalls(announcements: readonly Announcement[], side: Side): Call[] {
    const highest = highestCall(announcements, side)
    return highest === undefined ? [] : Calls.slice(0, callLevel(highest) + 1)
}

// TSR 6.2.2, 6.3.4: the fewest cards a player may still hold to make the call.
export function fewestCards(call: Call, handSize: number): number {
    return handSize - 1 - callLevel(call)
}

export type AnnouncingPlayer = {
    readonly side: Side
    readonly cardsInHand: number
    readonly handSize: number
}

export function availableCalls(
    announcements: readonly Announcement[],
    { side, cardsInHand, handSize }: AnnouncingPlayer
): Call[] {
    const held = heldCalls(announcements, side)
    const higher = Calls.slice(held.length)
    const [next] = higher
    if (next === undefined || saidSideLate(announcements, side, handSize)) {
        return []
    }
    if (cardsInHand >= fewestCards(next, handSize)) {
        return higher
    }
    return mayReply(announcements, { side, cardsInHand, handSize }) ? [Call.Side] : []
}

// TSR 6.4.4: a reply may come with one card fewer than the call it answers needed.
function mayReply(
    announcements: readonly Announcement[],
    { side, cardsInHand, handSize }: AnnouncingPlayer
): boolean {
    const theirs = highestCall(announcements, otherSide(side))
    return (
        highestCall(announcements, side) === undefined &&
        theirs !== undefined &&
        cardsInHand >= fewestCards(theirs, handSize) - 1
    )
}

// TSR 6.4.4: a side that replied too late for a first call may announce nothing more.
function saidSideLate(
    announcements: readonly Announcement[],
    side: Side,
    handSize: number
): boolean {
    return announcements.some(
        (announcement) =>
            announcement.side === side &&
            announcement.call === Call.Side &&
            !announcement.forced &&
            announcement.cardsInHand < fewestCards(Call.Side, handSize)
    )
}

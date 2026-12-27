import { Call, callLevel, Said, Side, type Announcement } from '@tabletop/doppelkopf'

export const SideNames: Readonly<Record<Side, string>> = {
    [Side.Re]: 'Re',
    [Side.Kontra]: 'Kontra'
}

export const SaidNames: Readonly<Record<Said, string>> = {
    [Said.Gesund]: 'gesund',
    [Said.Vorbehalt]: 'Vorbehalt'
}

const AbsageNames: Readonly<Record<Exclude<Call, Call.Side>, string>> = {
    [Call.No90]: 'no 90',
    [Call.No60]: 'no 60',
    [Call.No30]: 'no 30',
    [Call.Black]: 'schwarz'
}

// A call as its speaker's side says it on its own: "Re", "no 90".
export function callName(side: Side, call: Call): string {
    return call === Call.Side ? SideNames[side] : AbsageNames[call]
}

// A call as the history tells it, with the side it was made for: "Re, no 90".
export function announcedText(side: Side, call: Call): string {
    return call === Call.Side ? SideNames[side] : `${SideNames[side]}, ${callName(side, call)}`
}

// What a player announced this hand, if anything, after the side they said it for: "Re, no 90".
export function announcedBy(
    announcements: readonly Announcement[],
    playerId: string
): string | undefined {
    const said = announcements.filter((announcement) => announcement.playerId === playerId)
    const [first] = said
    if (first === undefined) {
        return undefined
    }
    const absagen = said
        .filter(({ call }) => call !== Call.Side)
        .toSorted((a, b) => callLevel(a.call) - callLevel(b.call))
        .map(({ side, call }) => callName(side, call))
    return [SideNames[first.side], ...absagen].join(', ')
}

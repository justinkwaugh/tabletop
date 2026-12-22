import { Side, type Announcement } from '@tabletop/doppelkopf'
import { announcedBy, SideNames } from './sideText.js'

// What a player panel reads from the table.
export type PanelTable = {
    readonly dealerId: string
    readonly owedSolos: readonly string[]
    readonly announcements: readonly Announcement[]
    forehandId(): string
    publicSideOf(playerId: string): Side | undefined
}

export type PanelFacts = {
    // Seat roles for the whole hand: Dealer, Forehand.
    seatRoles: string[]
    // The player's side, once everyone knows it, or in their own panel.
    standing?: string
    // They have yet to play their compulsory solo.
    owesSolo: boolean
    // What they announced this hand.
    said?: string
}

// `mySide` is the viewer's own side, for their panel only.
export function panelFacts(
    table: PanelTable,
    playerId: string,
    mySide: Side | undefined
): PanelFacts {
    const known = table.publicSideOf(playerId)
    const said = announcedBy(table.announcements, playerId)
    const standing =
        known !== undefined
            ? SideNames[known]
            : mySide !== undefined
              ? `Secretly ${SideNames[mySide]}`
              : undefined
    return {
        seatRoles: [
            ...(table.dealerId === playerId ? ['Dealer'] : []),
            ...(table.forehandId() === playerId ? ['Forehand'] : [])
        ],
        owesSolo: table.owedSolos.includes(playerId),
        ...(standing === undefined ? {} : { standing }),
        ...(said === undefined ? {} : { said })
    }
}

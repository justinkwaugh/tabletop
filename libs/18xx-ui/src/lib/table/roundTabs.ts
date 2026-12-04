import type { EighteenXXState } from '@tabletop/18xx'
import type { EighteenXXSessionView } from '../session/eighteenXXSession.svelte.js'

export type RoundKind = 'auction' | 'stock' | 'operating' | 'other'
export const RoundKinds: readonly { kind: RoundKind; name: string }[] = [
    { kind: 'auction', name: 'Opening auction' },
    { kind: 'stock', name: 'Stock rounds' },
    { kind: 'operating', name: 'Operating rounds' },
    { kind: 'other', name: 'Merger and other rounds' }
]
/** Stands for whichever of the two a player has open. */
export const BoardOrMap = 'boardOrMap'
export const NoTab = 'none'
const DefaultTabs: Readonly<Record<RoundKind, string>> = {
    auction: 'Privates',
    stock: 'Companies',
    operating: BoardOrMap,
    other: 'Companies'
}

export function roundTabChoices(kind: RoundKind): readonly string[] {
    return [
        BoardOrMap,
        'Companies',
        'Entities',
        ...(kind === 'auction' ? ['Privates'] : []),
        'Spreadsheet',
        NoTab
    ]
}

/** The player's pick for a kind of round, or else the default of the layout they are in. */
export function roundTabChoice(
    choices: Readonly<Record<string, string>>,
    kind: RoundKind,
    leavesTabs: boolean
): string {
    const choice = choices[kind]
    if (choice && roundTabChoices(kind).includes(choice)) return choice
    return leavesTabs ? NoTab : DefaultTabs[kind]
}

/** The tab a choice brings forward, of those the player has open. */
export function openRoundTab(choice: string, open: readonly string[]): string | undefined {
    return (choice === BoardOrMap ? ['Board', 'Map'] : [choice]).find((id) => open.includes(id))
}

export type RoundSession = Pick<
    EighteenXXSessionView,
    'privateAuctionActive' | 'operatingSetUnderway'
> & {
    gameState: EighteenXXState
    presentation: Pick<EighteenXXSessionView['presentation'], 'openingRound' | 'titleRounds'>
}

export function roundKind(session: RoundSession): RoundKind {
    const { openingRound, titleRounds } = session.presentation
    const state = session.gameState
    // A title's opening round may be held again later, as 1862's Parliament is.
    if (session.privateAuctionActive || (!state.operatingSet && openingRound?.inProgress(state)))
        return 'auction'
    if (titleRounds?.some((round) => round.inProgress(state))) return 'other'
    return session.operatingSetUnderway ? 'operating' : 'stock'
}

import { assertExists } from '@tabletop/common'
import {
    type ActionCardKind,
    ActionCardKinds,
    cardOf,
    type Character,
    type Good
} from '@tabletop/feudum'
import type { BarrelArt, DiscArt, HarvestArt, PanelChoice, RewardArt } from './cardFlows.js'
import type { DraftArt, DraftChoice } from './deciderDraft.svelte.js'
import type { DieArt } from './guildDie.js'
import type { SeatPaint } from './seatPaint.js'
import type { FeudumGameSession } from './session.svelte.js'
import type { TileArt } from './tileName.js'
import type { TurnPrimary } from './turnDraft.svelte.js'
import { waitingWords } from './watching.js'

export type RowArt =
    | { readonly kind: 'good'; readonly good: Good }
    | { readonly kind: 'pawn'; readonly character?: Character; readonly paint: SeatPaint }
    | TileArt
    | DieArt
    | DiscArt
    | HarvestArt
    | RewardArt
    | BarrelArt
    | DraftArt

export interface ActionRow {
    readonly choice: PanelChoice
    readonly press: () => void | Promise<void>
    readonly art?: RowArt
    /** R-3.2 */
    readonly quiet?: true
}

export interface SeatNames {
    readonly nameOf: (playerId: string) => string
    readonly paintOf: (playerId: string) => SeatPaint
}

/** 'spoken' is a screen reader's alone. */
export type LineRole = 'flow' | 'spoken' | 'note' | 'refusal'

export type BlockPlace = 'tray'

export type ActionBlock = PanelBlock & {
    readonly stands?: BlockPlace
    readonly spent?: true
}

type PanelBlock =
    | {
          readonly kind: 'line'
          readonly role: LineRole
          readonly text: string
          readonly lead?: string
      }
    | { readonly kind: 'hand-line'; readonly card?: string }
    /** R-4.4.1 */
    | { readonly kind: 'backs'; readonly count: number }
    | { readonly kind: 'called-game' }
    | {
          readonly kind: 'rows'
          readonly name: string
          readonly heading?: string
          readonly line?: true
          readonly rows: readonly ActionRow[]
      }
    | PrimaryBlock

/** R-X.2 */
interface PrimaryBlock {
    readonly kind: 'primary'
    readonly label: string
    readonly named?: string
    readonly note?: string
    readonly ready?: true
    readonly send: () => void | Promise<void>
}

export interface ActionPanelView {
    readonly blocks: readonly ActionBlock[]
}

export function seatOf({ myPlayerId }: Pick<FeudumGameSession, 'myPlayerId'>): string {
    assertExists(myPlayerId, 'The table is played from a seat')
    return myPlayerId
}

export type PanelSession = Pick<
    FeudumGameSession,
    | 'paintOf'
    | 'colourPaintOf'
    | 'gameState'
    | 'startingGoodsPanel'
    | 'startingPawnPanel'
    | 'handPanel'
    | 'writFan'
    | 'favoursPopup'
    | 'commitPanel'
    | 'writsOverLimit'
    | 'nourishPanel'
    | 'landscapes'
    | 'atWillPanel'
    | 'discPanel'
    | 'scoresStand'
    | 'gameEnd'
    | 'endSpoken'
    | 'gameCall'
    | 'turnPanel'
    | 'movePanel'
    | 'cardSent'
    | 'guildPanel'
    | 'watchingPanel'
    | 'previousSeatLine'
    | 'isMyTurn'
    | 'myPlayerId'
    | 'getPlayerName'
    | 'pressTurnChoice'
    | 'sendTurnCard'
    | 'pressDraftChoice'
    | 'sendFollowUp'
    | 'chooseNoFavours'
    | 'answerAttack'
>

export function cardFace(kind: ActionCardKind): {
    readonly number: number
    readonly label: string
} {
    return {
        number: ActionCardKinds.indexOf(kind) + 1,
        label: cardOf(kind).printedName
    }
}

/** R-X.2 */
function sends(
    primary: (TurnPrimary & { readonly note?: string }) | undefined,
    send: () => void | Promise<void>
): PrimaryBlock[] {
    return primary?.enabled
        ? [
              {
                  kind: 'primary',
                  label: primary.label,
                  ...(primary.named ? { named: primary.named } : {}),
                  ...(primary.note ? { note: primary.note } : {}),
                  ...(primary.ready ? { ready: true as const } : {}),
                  send
              }
          ]
        : []
}

function line(role: LineRole, text: string, lead?: string): ActionBlock {
    return { kind: 'line', role, text, ...(lead ? { lead } : {}) }
}

/** Only spoken: the turn band and History draw them. */
function watchingLines(session: PanelSession): ActionBlock[] {
    const waitingOn = session.watchingPanel?.waitingOn
    if (!waitingOn) {
        return []
    }
    const names = waitingOn.map((playerId) => session.getPlayerName(playerId))
    const { previousSeatLine } = session
    return [
        ...(session.isMyTurn ? [] : [line('spoken', waitingWords(names))]),
        ...(previousSeatLine ? [line('spoken', previousSeatLine)] : [])
    ]
}

function trayLine(text: string): ActionBlock {
    return { kind: 'line', role: 'flow', text }
}

function rows(name: string, entries: readonly ActionRow[], heading?: string): ActionBlock[] {
    return entries.length > 0
        ? [{ kind: 'rows', name, rows: entries, ...(heading ? { heading } : {}) }]
        : []
}

function draftRow(
    session: PanelSession,
    choice: DraftChoice,
    art: RowArt | undefined = choice.art
): ActionRow {
    return {
        choice,
        press: () => session.pressDraftChoice(choice),
        ...(art ? { art } : {})
    }
}

function turnRow(session: PanelSession, choice: PanelChoice): ActionRow {
    const { art } = choice
    return { choice, press: () => session.pressTurnChoice(choice), ...(art ? { art } : {}) }
}

function pawnBlocks(panel: NonNullable<PanelSession['startingPawnPanel']>): ActionBlock[] {
    return panel.deciding ? [line('spoken', 'Place a pawn')] : []
}

function handBlocks(session: PanelSession): ActionBlock[] {
    // R-3.1-H1
    return atWillBlocks(session)
}

/** R-4.4-H1, R-X.2 */
function atWillBlocks(session: PanelSession): ActionBlock[] {
    return sends(session.atWillPanel?.primary, () => session.sendFollowUp('atWill'))
}

/** R-4.4-H1 */
function keepBlocks(session: PanelSession): ActionBlock[] {
    return atWillBlocks(session)
}

/** R-3.11.3, R-4.4-H1 */
function favoursBlocks(session: PanelSession): ActionBlock[] {
    return atWillBlocks(session)
}

/** R-3.7.5 */
function discBlocks(
    session: PanelSession,
    panel: NonNullable<PanelSession['discPanel']>
): ActionBlock[] {
    if ('onBoard' in panel) {
        return atWillBlocks(session)
    }
    return [
        line('flow', panel.line),
        ...(panel.covers ? [line('note', panel.covers)] : []),
        line('note', panel.freeDiscs),
        ...rows('disc', [draftRow(session, panel.keep)]),
        ...atWillBlocks(session)
    ]
}

/** R-4.8 */
function commitBlocks(session: PanelSession): ActionBlock[] {
    return atWillBlocks(session)
}

/** R-4.4.4 */
function overLimitBlocks(session: PanelSession, over: number): ActionBlock[] {
    return [line('spoken', `Discard ${over}`), ...atWillBlocks(session)]
}

function turnBlocks(session: PanelSession, turn: NonNullable<PanelSession['turnPanel']>) {
    const guild = session.guildPanel
    const flowLine = guild ? undefined : turn.flow?.line
    const primary = turn.primary
    const asTurnRows = (choices: readonly PanelChoice[] | undefined) =>
        (choices ?? []).map((choice) => turnRow(session, choice))
    const modeRows = asTurnRows(turn.modes.length > 1 ? turn.modes : [])
    const [send] = sends(primary, () => session.sendTurnCard())
    const played = turn.cards.find(({ picked }) => picked)
    // R-3.2, R-3.3, R-3.15, R-4.4-H1
    const tray: ActionBlock[] = turn.onCard
        ? [
              ...(turn.fact ? [line('refusal', turn.fact)] : []),
              ...(turn.flow?.line ? [trayLine(turn.flow.line)] : []),
              ...rows('flow', asTurnRows(turn.flow?.rows))
          ]
        : [
              ...(flowLine ? [trayLine(flowLine)] : []),
              ...rows('modes', modeRows),
              ...(turn.fact ? [line('refusal', turn.fact)] : []),
              ...rows('flow', asTurnRows(turn.flow?.rows)),
              ...(send ? [send] : [])
          ]
    return [
        { kind: 'hand-line', ...(played ? { card: played.label } : {}) },
        ...atWillBlocks(session),
        ...[turn.flow?.spoken, turn.spoken, guild?.line].flatMap((said) =>
            said ? [line('spoken', said)] : []
        ),
        ...tray.map((block): ActionBlock => ({ ...block, stands: 'tray' }))
    ] satisfies ActionBlock[]
}

function decisionBlocks(session: PanelSession): readonly ActionBlock[] {
    const goods = session.startingGoodsPanel
    const pawn = session.startingPawnPanel
    const hand = session.handPanel
    const keep = session.writFan
    const favours = session.favoursPopup
    const commit = session.commitPanel
    const disc = session.discPanel
    const { writsOverLimit } = session
    const nourish = session.nourishPanel
    const turn = session.turnPanel
    const watching = session.watchingPanel
    if (goods) {
        return []
    }
    if (pawn) {
        return pawnBlocks(pawn)
    }
    if (hand) {
        return handBlocks(session)
    }
    if (keep) {
        return keepBlocks(session)
    }
    if (favours) {
        return favoursBlocks(session)
    }
    if (commit) {
        return commitBlocks(session)
    }
    if (disc) {
        return discBlocks(session, disc)
    }
    if (writsOverLimit !== undefined) {
        return overLimitBlocks(session, writsOverLimit)
    }
    // R-4.10.1
    if (nourish) {
        return atWillBlocks(session)
    }
    // R-4.3.4
    if (session.landscapes.panel) {
        return []
    }
    if (turn) {
        return turnBlocks(session, turn)
    }
    return [
        ...(watching?.backs
            ? [{ kind: 'backs', count: watching.backs } satisfies ActionBlock]
            : []),
        ...atWillBlocks(session)
    ]
}

export function seatNames(session: PanelSession): SeatNames {
    return {
        nameOf: (playerId) => session.getPlayerName(playerId),
        paintOf: session.paintOf
    }
}

export function actionPanelOf(session: PanelSession): ActionPanelView {
    if (session.gameCall) {
        return { blocks: [{ kind: 'called-game' }] }
    }
    // R-4.12, R-6.2
    if (session.scoresStand || session.gameEnd) {
        return { blocks: session.endSpoken.map((words) => line('spoken', words)) }
    }
    const decision = decisionBlocks(session).map((block): ActionBlock =>
        session.cardSent ? { ...block, spent: true } : block
    )
    return {
        blocks: [...decision, ...watchingLines(session)]
    }
}

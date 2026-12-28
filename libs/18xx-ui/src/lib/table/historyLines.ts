import { ActionSource, type GameAction, type GameChatMessage } from '@tabletop/common'
import {
    isFinishOperatingTurn,
    isStartOperatingRound,
    isStartOperatingTurn,
    type StartOperatingTurn
} from '@tabletop/18xx'
import type { EighteenXXSessionView } from '../session/eighteenXXSession.svelte.js'
import { bankBreakCallout, descriptionCallouts, type HistoryCallout } from './historyCallouts.js'
import { describeAutomaticStep } from './historyAutomaticStep.js'
import type { HistoryCompanyChanges } from './historyCompanyChanges.js'
import {
    actionTypeName,
    type HistoryDescription,
    type TitleActionDescription
} from './historyDescription.js'
import type { HistoryBankBreak } from './historyStates.js'
import { operatingPlayerOf } from './historyGroups.js'
import { isHistoryBookkeeping } from './historyNavigation.js'
import {
    actionCredit,
    companyActedFor,
    creditedSentence,
    lastActionPrice,
    type LastActionPrice
} from './lastAction.js'
import { describeLastAction } from './lastActionDescription.js'
import type { HistoryView } from './tabSettings.js'
import type { RustedTrainKind } from '../phases/rustedTrains.js'

const LinesBelowHeight = 260
const LinesFromWidth = 520

/** Whether the history shows as lines, which suit a pane that is short and wide. */
export function readsAsLines(view: HistoryView, pane: { width: number; height: number }): boolean {
    if (view !== 'auto') return view === 'list'
    return pane.height > 0 && pane.height < LinesBelowHeight && pane.width >= LinesFromWidth
}

type HistoryLinePlayer = { id: string; name: string; color: string }

export type HistoryLine = {
    id: string
    action: GameAction
    previews: boolean
    index?: number
    time?: Date
    /** The company whose token leads the line. */
    companyId?: string
    company?: string
    actor?: string
    color?: string
    text: string
    trains: string[]
    /** The trains a phase change rusted, with who held them. */
    rustedTrains?: readonly RustedTrainKind[]
    details: string[]
    callouts: HistoryCallout[]
    price?: LastActionPrice
    /** Who operates the company whose turn the line starts. */
    operator?: HistoryLinePlayer
}

export type HistoryLineNames = {
    companyInitials(companyId: string): string
    getPlayerName(playerId: string): string
    playerColorValue(playerId: string): string
    previewsHistoryMap(action: GameAction): boolean
    trainDepot: { trainDefinition(id: string): { name: string } }
    myPlayer?: { id: string }
}

type OperatingTurn = { start: StartOperatingTurn; actions: GameAction[] }

/** The operating turns taken, oldest first, each with its actions up to its finish. */
export function operatingTurns(actions: readonly GameAction[]): OperatingTurn[] {
    const turns: OperatingTurn[] = []
    let current: OperatingTurn | undefined
    for (const action of actions) {
        if (isStartOperatingTurn(action)) {
            current = { start: action, actions: [] }
            turns.push(current)
        }
        current?.actions.push(action)
        if (isFinishOperatingTurn(action)) current = undefined
    }
    return turns
}

export function turnCompanies(turns: readonly OperatingTurn[]): Map<string, string> {
    return new Map(
        turns.flatMap(({ start, actions }) =>
            actions.map((action): [string, string] => [action.id, start.companyId])
        )
    )
}

/** Who operates each turn's company, by the action that starts the turn. */
export function turnOperators(
    turns: readonly OperatingTurn[],
    currentController: (companyId: string) => string | undefined
): Map<string, string> {
    const operators = new Map<string, string>()
    for (const { start, actions } of turns) {
        const operator = operatingPlayerOf(
            { kind: 'operation', id: start.id, companyId: start.companyId, actions },
            actions,
            currentController
        )
        if (operator) operators.set(start.id, operator)
    }
    return operators
}

function playerName(names: HistoryLineNames, playerId: string): string {
    return playerId === names.myPlayer?.id ? 'You' : names.getPlayerName(playerId)
}

function recorded(action: GameAction) {
    return {
        id: action.id,
        action,
        index: action.index,
        time: action.createdAt ? new Date(action.createdAt) : undefined
    }
}

export function operatingTurnLine(
    names: HistoryLineNames,
    action: StartOperatingTurn,
    operatorId: string | undefined
): HistoryLine {
    return {
        ...recorded(action),
        previews: false,
        companyId: action.companyId,
        company: names.companyInitials(action.companyId),
        text: 'Started operating',
        trains: [],
        details: [],
        callouts: [],
        operator: operatorId
            ? {
                  id: operatorId,
                  name: playerName(names, operatorId),
                  color: names.playerColorValue(operatorId)
              }
            : undefined
    }
}

/** An action's line, for the company or player it is credited to, or none for a routine action. */
export function historyLine(
    names: HistoryLineNames,
    action: GameAction,
    description: HistoryDescription,
    turnCompanyId: string | undefined,
    companyLabels: readonly string[],
    bankBreak?: HistoryBankBreak
): HistoryLine | undefined {
    const details = [description.detail, ...(description.detailLines ?? [])].flatMap(
        (line) => line || []
    )
    if (description.routine && !bankBreak) return undefined
    if (!description.text && !details.length) return undefined
    const undescribed = description.text === actionTypeName(action)
    if (undescribed && action.source === ActionSource.System) return undefined
    // Its round's header stands for it.
    if (isStartOperatingRound(action) && !action.metadata?.payments.length) return undefined
    const credit = actionCredit(action, description, turnCompanyId)
    const { actor, text } = creditedSentence(
        description.afterActorText ?? description.text,
        credit?.kind === 'player' ? playerName(names, credit.playerId) : undefined,
        companyLabels
    )
    const creditedId = credit?.kind === 'company' ? credit.companyId : undefined
    return {
        ...recorded(action),
        previews: names.previewsHistoryMap(action),
        companyId: creditedId ?? (actor ? undefined : companyActedFor(action)),
        company: creditedId && names.companyInitials(creditedId),
        actor,
        color: actor && action.playerId ? names.playerColorValue(action.playerId) : undefined,
        text,
        trains: (description.trainDefinitionIds ?? []).map((id, place) =>
            [id, ...(description.trainAttachments?.[place] ?? [])]
                .map((definitionId) => names.trainDepot.trainDefinition(definitionId).name)
                .join(' with ')
        ),
        rustedTrains: description.rustedTrains,
        details,
        callouts: [
            ...descriptionCallouts(description),
            ...(bankBreak ? [bankBreakCallout(bankBreak)] : [])
        ],
        price: lastActionPrice(action, description)
    }
}

export function historyLines(
    session: EighteenXXSessionView,
    {
        describeAction,
        companyChanges,
        companyLabels,
        bankBreaks,
        currentController
    }: {
        describeAction: TitleActionDescription | undefined
        companyChanges: ReadonlyMap<string, HistoryCompanyChanges>
        companyLabels: readonly string[]
        bankBreaks: ReadonlyMap<string, HistoryBankBreak>
        currentController: (companyId: string) => string | undefined
    }
): HistoryLine[] {
    const turns = operatingTurns(session.actions)
    const companies = turnCompanies(turns)
    const operators = turnOperators(turns, currentController)
    return session.actions
        .filter((action) => !isHistoryBookkeeping(action))
        .map((action) => {
            if (isStartOperatingTurn(action))
                return operatingTurnLine(session, action, operators.get(action.id))
            const description = describeLastAction(session, action, describeAction, {
                companyChanges: companyChanges.get(action.id)
            })
            return historyLine(
                session,
                action,
                describeAutomaticStep(action, description, session.terms),
                companies.get(action.id),
                companyLabels,
                bankBreaks.get(action.id)
            )
        })
        .filter((line) => line !== undefined)
}

type HistoryRow =
    { line: HistoryLine; message?: undefined } | { message: GameChatMessage; line?: undefined }
export type HistorySection<R> = { round?: R; rows: HistoryRow[] }

/**
 * Each round with its lines, which run to the start of the next, and the chat among them. Rounds,
 * lines, and chat are all oldest first.
 */
export function historySections<R extends { startActionIndex?: number }>(
    rounds: readonly R[],
    lines: readonly HistoryLine[],
    messages: readonly GameChatMessage[] = []
): HistorySection<R>[] {
    const sections: HistorySection<R>[] = rounds.map((round) => ({ round, rows: [] }))
    if (!sections.length) sections.push({ rows: [] })
    let nextLine = 0
    let nextMessage = 0
    let latest = sections[0].rows
    for (const [index, section] of sections.entries()) {
        const end = rounds[index + 1]?.startActionIndex ?? Infinity
        while (nextLine < lines.length && (lines[nextLine].index ?? 0) < end) {
            const line = lines[nextLine++]
            while (
                line.time &&
                nextMessage < messages.length &&
                messages[nextMessage].timestamp < line.time
            )
                latest.push({ message: messages[nextMessage++] })
            latest = section.rows
            latest.push({ line })
        }
    }
    latest.push(...messages.slice(nextMessage).map((message) => ({ message })))
    return sections
}

export function newestSectionsFirst<R>(sections: readonly HistorySection<R>[]) {
    return sections.map((section) => ({ ...section, rows: section.rows.toReversed() })).toReversed()
}

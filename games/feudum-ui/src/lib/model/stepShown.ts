import { ActionSource, type GameAction } from '@tabletop/common'
import { isBeginDawn, isEndRound, isScoreGame, type SpaceId, sunray } from '@tabletop/feudum'
import {
    entryAt,
    isHistoryGroup,
    linedActions,
    type HistoryEntry,
    type HistoryGroup
} from '$lib/utils/actionAggregator.js'
import { describeAction, type ActionLineView } from './actionDescription.js'
import { combatOf } from './fightRow.js'
import { entryRows, type EntryRows } from './historyLines.js'
import type { Looker } from './perspective.js'
import type { ActionPicture, CardPart, Part } from './rowParts.js'

export interface StepShown {
    readonly told: HistoryGroup
    readonly playerId?: string
}

/** `entries` end at the Action shown, so no later one is read. */
export function stepShown(
    entries: readonly HistoryEntry[],
    index: number | undefined
): StepShown | undefined {
    const entry = index === undefined ? undefined : entryAt(entries, index)
    if (!entry || !isHistoryGroup(entry)) {
        return undefined
    }
    const asked = entry.actions.findLastIndex(({ source }) => source !== ActionSource.System)
    const shared = entry.playerId === undefined && asked < entry.actions.length - 1
    const actions = entry.actions.slice(shared ? asked + 1 : Math.max(asked, 0))
    const [lead] = actions
    const { playerId: _whole, ...kept } = entry
    const seat = shared || asked < 0 ? undefined : lead.playerId
    const playerId = seat ? { playerId: seat } : {}
    const firstIndex = lead.index ?? entry.firstIndex
    return {
        told: {
            ...kept,
            ...playerId,
            id: `step-${firstIndex}-${entry.lastIndex}`,
            actions,
            firstIndex
        },
        ...playerId
    }
}

/** R-2.2 The round's end closes whatever entry came last, whose it was. */
const endsNoRound = (action: GameAction): boolean => !isEndRound(action)

export function entryTold(entry: HistoryGroup): StepShown {
    const [lead, ...others] = entry.actions.filter(endsNoRound)
    const playerId = entry.playerId ?? (others.length === 0 ? lead?.playerId : undefined)
    return playerId ? { told: { ...entry, playerId }, playerId } : { told: entry }
}

function unled(said: string, playerId: string | undefined, view: ActionLineView): string {
    if (!playerId) {
        return said
    }
    const lead = `${playerId === view.viewerId ? 'You' : view.nameOf(playerId)} `
    return said.startsWith(lead) ? said.slice(lead.length) : said
}

export function stepWords(
    { told, playerId }: StepShown,
    view: ActionLineView,
    called: (action: GameAction) => string | undefined
): string {
    const actions = linedActions(told)
    const [lead] = actions
    if (lead && isBeginDawn(lead) && lead.metadata) {
        return `Dawn of epoch ${sunray(lead.metadata.epoch).ray}`
    }
    if (lead && isScoreGame(lead)) {
        return 'The end'
    }
    const said = actions.flatMap((action, at) => {
        const line = called(action) ?? describeAction(action, { ...view, plainPlaces: true })
        return line ? [at === 0 ? unled(line, playerId, view) : line] : []
    })
    return said.join(' · ')
}

export type StepCard = CardPart | Extract<Part, { readonly kind: 'forfeit' }>

export interface StepRow {
    readonly id: string
    readonly seat?: string
    readonly parts: readonly Part[]
}

export interface StepPicture {
    readonly card?: StepCard
    readonly rows: readonly StepRow[]
    readonly spaces: readonly SpaceId[]
}

const partsOf = ({ lines }: EntryRows): readonly Part[] =>
    lines.flatMap(({ actions }) => actions.flatMap(({ picture }) => picture?.rows.flat() ?? []))

export function spacesOf(rows: EntryRows): readonly SpaceId[] {
    const drawn = partsOf(rows).flatMap((part) => (part.kind === 'space' ? [part.spaceId] : []))
    return [...new Set(drawn)]
}

function ledBy(card: CardPart | undefined, rows: ActionPicture['rows']): ActionPicture['rows'] {
    if (!card) {
        return rows
    }
    const [first = [], ...others] = rows
    return [[card, ...first], ...others]
}

export function stepPicture({ told }: StepShown, looker: Looker): StepPicture {
    const drawn = entryRows(told, looker)
    // R-4.8
    const fought = told.actions.flatMap((action) => combatOf(action)?.spaceId ?? [])
    const lines = drawn.lines.flatMap(({ actions }) => actions)
    const forfeited = partsOf(drawn).find((part) => part.kind === 'forfeit')
    const card = lines.find(({ picture }) => picture?.card)?.picture?.card ?? forfeited
    const rows = lines.flatMap(({ action, picture, seat }) =>
        ledBy(picture?.card === card ? undefined : picture?.card, picture?.rows ?? [])
            .map((row) => row.filter((part) => part !== forfeited))
            .filter((row) => row.length > 0)
            .map((row, at) => ({
                id: `${action.id}-${at}`,
                ...(seat && at === 0 ? { seat } : {}),
                parts: row
            }))
    )
    return {
        ...(card ? { card } : {}),
        rows,
        spaces: [...new Set([...spacesOf(drawn), ...fought])]
    }
}

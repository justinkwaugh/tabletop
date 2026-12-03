import { nanoid } from 'nanoid'
import { ExampleLayouts, StartingLayoutId } from './exampleLayouts.js'
import { isRecord } from './tabSettings.js'

/**
 * Panes as they are stored: a workspace with the layout it belongs to and its tabs' settings. Panes
 * stored before layouts had names, or by a table that does not know them, have no ``layoutId``.
 */
export type StoredPanes = Record<string, unknown> & {
    layoutId?: string
    settings?: unknown
    /** The panes or settings of an example differ from the example's. */
    changed?: true
    /** Arranged before rounds focused tabs, so rounds leave its tabs alone until the player picks one. */
    leavesTabs?: true
}
export type OwnLayout = { id: string; name: string; layout: StoredPanes }
export type LayoutRecord = { savedLayouts: unknown; paneLayout: unknown }
/** A change to the own layouts, whichever of them another device has stored by then. */
export type OwnLayoutEdit = (own: readonly OwnLayout[]) => OwnLayout[]

export const UnnamedLayoutId = 'own-unnamed'
export const FirstName = 'My layout'

export function newOwnId(): string {
    return `own-${nanoid(8)}`
}

/** Panes a table can open; anything else is as if none were stored. */
export function storedPanes(value: unknown): StoredPanes | undefined {
    return isRecord(value) && value.v === 1 && 'main' in value ? value : undefined
}

export function layoutIdOf(panes: StoredPanes | undefined): string {
    if (!panes) return StartingLayoutId
    return typeof panes.layoutId === 'string' ? panes.layoutId : UnnamedLayoutId
}

function isExample(id: string): boolean {
    return ExampleLayouts.some((example) => example.id === id)
}

export function ownLayouts(savedLayouts: unknown): OwnLayout[] {
    if (!isRecord(savedLayouts) || savedLayouts.v !== 1 || !Array.isArray(savedLayouts.own))
        return []
    return savedLayouts.own.flatMap((entry: unknown) =>
        isRecord(entry) &&
        typeof entry.id === 'string' &&
        typeof entry.name === 'string' &&
        isRecord(entry.layout)
            ? [{ id: entry.id, name: entry.name, layout: entry.layout }]
            : []
    )
}

function savedLayoutsOf(own: readonly OwnLayout[]) {
    return { v: 1, own }
}

/** Own layouts with the panes' layout as the panes stand, listing it if it is not among them. */
export function withPanes(
    own: readonly OwnLayout[],
    panes: StoredPanes | undefined,
    list: 'list' | 'onlyListed' = 'list'
): OwnLayout[] {
    const id = layoutIdOf(panes)
    if (!panes || isExample(id)) return [...own]
    if (own.some((entry) => entry.id === id))
        return own.map((entry) => (entry.id === id ? { ...entry, layout: panes } : entry))
    return list === 'list' ? [...own, { id, name: FirstName, layout: panes }] : [...own]
}

export function added(layout: OwnLayout): OwnLayoutEdit {
    return (own) =>
        own.some(({ id }) => id === layout.id)
            ? own.map((entry) => (entry.id === layout.id ? layout : entry))
            : [...own, layout]
}
export function renamed(id: string, name: string): OwnLayoutEdit {
    return (own) => own.map((entry) => (entry.id === id ? { ...entry, name } : entry))
}
export function removed(id: string): OwnLayoutEdit {
    return (own) => own.filter((entry) => entry.id !== id)
}
/** Panes stored before layouts had names, as a layout's own. */
export function namedPanes(panes: StoredPanes, layoutId: string): StoredPanes {
    return { ...panes, layoutId, leavesTabs: true }
}
/** Gives the panes without a layout one of their own. */
export function unnamedKept(layout: OwnLayout): OwnLayoutEdit {
    return (own) => added(layout)(removed(UnnamedLayoutId)(own))
}
export function edited(own: readonly OwnLayout[], edits: readonly OwnLayoutEdit[]): OwnLayout[] {
    return edits.reduce<OwnLayout[]>((layouts, edit) => edit(layouts), [...own])
}

export function storedOwn(
    stored: LayoutRecord,
    edits: readonly OwnLayoutEdit[]
): Pick<LayoutRecord, 'savedLayouts'> {
    return { savedLayouts: savedLayoutsOf(edited(ownLayouts(stored.savedLayouts), edits)) }
}

/**
 * What to store for panes: them, and any own layout they replace or belong to. Replaced panes that
 * have no layout get the given id.
 */
export function storedWithPanes(
    stored: LayoutRecord,
    value: unknown,
    edits: readonly OwnLayoutEdit[],
    unnamedId: string
): Partial<LayoutRecord> {
    const panes = storedPanes(value)
    const replaced = storedPanes(stored.paneLayout)
    const own = ownLayouts(stored.savedLayouts)
    const kept = layoutIdOf(replaced) === layoutIdOf(panes) ? own : withPanes(own, replaced)
    const next = withPanes(
        edited(kept, edits).map((entry) =>
            entry.id === UnnamedLayoutId
                ? { ...entry, id: unnamedId, layout: namedPanes(entry.layout, unnamedId) }
                : entry
        ),
        panes,
        'onlyListed'
    )
    return JSON.stringify(next) === JSON.stringify(own)
        ? { paneLayout: value }
        : { paneLayout: value, savedLayouts: savedLayoutsOf(next) }
}

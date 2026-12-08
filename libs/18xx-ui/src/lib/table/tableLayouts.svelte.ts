import {
    restoreWorkspaceTabs,
    saveWorkspace,
    type DebouncedLayout,
    type InitialWorkspace,
    type WorkspaceTab
} from '@tabletop/frontend-components'
import { EighteenXXPreferenceDefinition } from '@tabletop/18xx'
import { assertExists } from '@tabletop/common'
import { ExampleLayouts, StartingLayoutId, type ExampleLayout } from './exampleLayouts.js'
import {
    added,
    edited,
    FirstName,
    layoutIdOf,
    namedPanes,
    newOwnId,
    ownLayouts,
    removed,
    renamed,
    storedOwn,
    storedPanes,
    storedWithPanes,
    UnnamedLayoutId,
    unnamedKept,
    withPanes,
    type LayoutRecord,
    type OwnLayout,
    type OwnLayoutEdit,
    type StoredPanes
} from './ownLayouts.js'
import {
    resolveTabSettings,
    sharedTabSettings,
    underChangedSettings,
    withTabSetting,
    type SharedPreferences,
    type TabSettings
} from './tabSettings.js'
import { saveTableWorkspace } from './tableWorkspace.js'

export const MaxOwnLayouts = 2
export const LayoutNameLimit = 24

type LayoutValues = LayoutRecord & SharedPreferences
type LayoutPreferences = {
    readonly values: LayoutValues
    readonly unavailable: boolean
    save: (
        values: (stored: LayoutRecord) => Partial<LayoutRecord>,
        scope: 'family'
    ) => Promise<boolean>
}

/**
 * The example layouts and the player's own, and which the table stands in. The panes in use are
 * stored with the id of their layout, so panes saved elsewhere are never taken for another layout's,
 * and an own layout left for another is stored in the same save as the panes that replace it.
 */
export class TableLayouts {
    constructor(
        private readonly tabs: readonly WorkspaceTab[],
        private readonly preferences: LayoutPreferences,
        private readonly current: Pick<DebouncedLayout, 'value' | 'waiting' | 'change' | 'save'>,
        /** The account and record the layouts are stored in, none where they are not. */
        private readonly storageKey: () => string | undefined
    ) {}

    readonly examples = ExampleLayouts
    /** The changes made here to the own layouts and not yet stored. */
    private pending: { key: string | undefined; edits: readonly OwnLayoutEdit[] } | undefined =
        $state.raw()
    private redraws = $state(0)
    private keptDrawing: { id: string; drawing: string } | undefined = $state.raw()

    private get pendingEdits(): readonly OwnLayoutEdit[] {
        return this.pending?.key === this.storageKey() ? (this.pending?.edits ?? []) : []
    }
    private set pendingEdits(edits: readonly OwnLayoutEdit[]) {
        this.pending = { key: this.storageKey(), edits }
    }

    private readonly panes = $derived.by(() => storedPanes(this.current.value))
    readonly active: string = $derived.by(() => layoutIdOf(this.panes))
    private readonly activeExample = $derived.by(() =>
        this.examples.find(({ id }) => id === this.active)
    )
    /** The player's own layouts, the one in use as its panes stand. */
    readonly own: readonly OwnLayout[] = $derived.by(() =>
        withPanes(
            edited(ownLayouts(this.preferences.values.savedLayouts), this.pendingEdits),
            this.panes
        )
    )
    /** Whether the panes or settings have been moved from the example in use. */
    readonly changed: boolean = $derived.by(() => !!this.activeExample && !!this.panes?.changed)
    /** Whether rounds focus no tab here but one the player has picked. */
    readonly leavesTabs: boolean = $derived.by(
        () => this.active === UnnamedLayoutId || !!this.panes?.leavesTabs
    )
    readonly canSaveOwn: boolean = $derived.by(() => this.own.length < MaxOwnLayouts)
    readonly activeName: string = $derived.by(
        () => this.activeExample?.name ?? this.own.find(({ id }) => id === this.active)?.name ?? ''
    )
    /** The layout the panes open in: an unchanged example fits itself to the title's tabs. */
    readonly shown: StoredPanes = $derived.by(() =>
        this.activeExample && !this.changed
            ? this.exampleValue(this.activeExample)
            : (this.panes ?? this.exampleValue(this.startingExample))
    )
    /** Names the drawing of the panes, which another layout or a reset draws anew. */
    readonly drawing: string = $derived.by(() =>
        this.keptDrawing?.id === this.active
            ? this.keptDrawing.drawing
            : `${this.active} ${this.redraws}`
    )
    readonly settings: TabSettings = $derived.by(() => {
        const shared = sharedTabSettings(this.preferences.values, false)
        const settings = resolveTabSettings(this.shown.settings, shared)
        // A player who has chosen no layout keeps the settings they changed before layouts had any.
        return this.panes
            ? settings
            : underChangedSettings(
                  settings,
                  shared,
                  sharedTabSettings(EighteenXXPreferenceDefinition.family.defaults, false)
              )
    })

    move(panes: object) {
        this.record({ ...panes }, this.settings)
    }
    setTabSetting(tab: keyof TabSettings, key: string, value: string) {
        this.record({ ...this.shown }, withTabSetting(this.settings, tab, key, value))
    }
    choose(chosen: string) {
        const id = this.nameUnnamed(chosen)
        const example = this.examples.find((entry) => entry.id === id)
        const own = this.own.find((entry) => entry.id === id)
        const layout = example ? this.exampleValue(example) : own?.layout
        assertExists(layout, 'Choose a listed layout')
        this.keepUnstored()
        this.draw({ ...layout, layoutId: id })
    }
    saveOwn(): string | undefined {
        if (!this.canSaveOwn) return undefined
        this.nameUnnamed()
        this.keepUnstored()
        const id = newOwnId()
        const names = this.own.map((entry) => entry.name)
        const name = names.includes(FirstName) ? `${FirstName} ${names.length + 1}` : FirstName
        const { changed: _, ...shown } = this.shown
        const layout = { ...shown, settings: this.settings, layoutId: id }
        this.keepDrawing(id)
        this.edit(added({ id, name, layout }))
        this.current.change(layout)
        void this.current.save()
        return id
    }
    reset() {
        if (this.activeExample) this.choose(this.activeExample.id)
    }
    rename(layoutId: string, name: string) {
        const trimmed = name.trim().slice(0, LayoutNameLimit)
        if (!trimmed) return
        this.edit(renamed(this.nameUnnamed(layoutId), trimmed))
        void this.storeEdits()
    }
    remove(layoutId: string) {
        const id = this.nameUnnamed(layoutId)
        const removesActive = id === this.active
        this.edit(removed(id))
        if (!removesActive) {
            void this.storeEdits()
            return
        }
        const starting = this.startingExample
        this.draw({ ...this.exampleValue(starting), layoutId: starting.id })
    }
    exampleValue(layout: ExampleLayout): StoredPanes {
        return {
            ...this.workspaceValue(layout.build(this.tabs)),
            settings: layout.settings
        }
    }
    /**
     * Stores the panes together with any own layout they replace or belong to. Panes are never
     * stored over a layout this table has not read.
     */
    async persist(value: unknown): Promise<boolean> {
        if (this.preferences.unavailable) return false
        const unnamedId = newOwnId()
        return this.storing((stored, edits) => storedWithPanes(stored, value, edits, unnamedId))
    }

    private get startingExample(): ExampleLayout {
        const starting = this.examples.find((entry) => entry.id === StartingLayoutId)
        assertExists(starting, 'The starting layout is among the examples')
        return starting
    }
    /**
     * Gives panes without a layout an id of their own before layouts change around them, and says
     * which layout an id given for them now names.
     */
    private nameUnnamed(given = ''): string {
        if (!this.panes || this.active !== UnnamedLayoutId) return given
        const id = newOwnId()
        const layout = namedPanes(this.panes, id)
        this.keepDrawing(id)
        this.edit(unnamedKept({ id, name: FirstName, layout }))
        this.current.change(layout)
        return given === UnnamedLayoutId ? id : given
    }
    /** Keeps an own layout's moves that are not stored, before other panes take their place. */
    private keepUnstored() {
        const own = this.own.find((entry) => entry.id === this.active)
        const stored = this.preferences.values.paneLayout
        if (own && JSON.stringify(own.layout) !== JSON.stringify(stored)) this.edit(added(own))
    }
    private edit(edit: OwnLayoutEdit) {
        this.pendingEdits = [...this.pendingEdits, edit]
    }
    private record(panes: StoredPanes, settings: TabSettings) {
        const { changed: _, layoutId: __, ...rest } = panes
        const value: StoredPanes = {
            ...rest,
            settings,
            ...(this.panes?.leavesTabs ? { leavesTabs: true } : {}),
            ...(this.active === UnnamedLayoutId ? {} : { layoutId: this.active })
        }
        const example = this.activeExample
        this.current.change(
            example && !this.matches(value, example) ? { ...value, changed: true } : value
        )
    }
    private matches(panes: StoredPanes, example: ExampleLayout): boolean {
        const value = this.exampleValue(example)
        const shared = sharedTabSettings(this.preferences.values, false)
        return (
            JSON.stringify([panes.main, panes.strips ?? []]) ===
                JSON.stringify([value.main, value.strips ?? []]) &&
            JSON.stringify(resolveTabSettings(panes.settings, shared)) ===
                JSON.stringify(resolveTabSettings(value.settings, shared))
        )
    }
    /** Leaves the panes as they are drawn while they become another layout's. */
    private keepDrawing(id: string) {
        const drawing = this.drawing
        this.redraws += 1
        this.keptDrawing = { id, drawing }
    }
    private draw(panes: StoredPanes) {
        this.keptDrawing = undefined
        this.redraws += 1
        this.current.change(panes)
        void this.current.save()
    }
    private async storeEdits() {
        if (this.preferences.unavailable) return
        // Panes waiting to be stored take the edits with them.
        if (this.current.waiting) await this.current.save()
        else await this.storing(storedOwn)
    }
    private async storing(
        values: (stored: LayoutRecord, edits: readonly OwnLayoutEdit[]) => Partial<LayoutRecord>
    ): Promise<boolean> {
        const key = this.storageKey()
        const edits = this.pendingEdits
        const saved = await this.preferences.save((stored) => values(stored, edits), 'family')
        // With nowhere to store them, the preferences hold the values themselves.
        if ((saved || !key) && key === this.storageKey())
            this.pendingEdits = this.pendingEdits.filter((edit) => !edits.includes(edit))
        return saved
    }
    private workspaceValue(layout: InitialWorkspace): StoredPanes {
        const { root } = restoreWorkspaceTabs(undefined, this.tabs, { initialLayout: layout })
        const closable = this.tabs
            .filter((tab) => tab.closable !== false && !tab.optional)
            .map((tab) => tab.id)
        const { sidebarDeleted: _, ...value } = saveWorkspace(root, undefined, closable)
        return saveTableWorkspace({ ...value, sidebar: [] })
    }
}

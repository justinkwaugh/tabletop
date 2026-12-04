import { flushSync } from 'svelte'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
    DebouncedLayout,
    workspaceLayout,
    type SavedPane,
    type WorkspaceTab
} from '@tabletop/frontend-components'
import { EighteenXXPreferenceDefinition } from '@tabletop/18xx'
import type { LayoutRecord } from './ownLayouts.js'
import { TableLayouts } from './tableLayouts.svelte.js'
import { ExampleLayouts, StartingLayoutId } from './exampleLayouts.js'
import {
    initialTableLayout,
    openedPanes,
    restoreTableWorkspace,
    saveTableWorkspace
} from './tableWorkspace.js'

const tabs: WorkspaceTab[] = [
    ...['Map', 'Market', 'Spreadsheet', 'Companies', 'Tiles', 'Player Aid'].map((id) => ({
        id,
        label: id
    })),
    { id: 'Actions', label: 'Actions', closable: false },
    { id: 'Depot', label: 'Depot', optional: true },
    { id: 'Operating Order', label: 'Operating Order', optional: true, strip: true },
    { id: 'Privates', label: 'Privates', optional: true },
    { id: 'Log', label: 'Log', optional: true },
    { id: 'Stats', label: 'Stats', optional: true },
    { id: 'Entities', label: 'Entities', optional: true },
    { id: 'Board', label: 'Board', optional: true },
    { id: 'Game info', label: 'Game info', strip: true },
    { id: 'Players', label: 'Players', strip: true },
    { id: 'History', label: 'History' },
    { id: 'Chat', label: 'Chat' }
]
const mine = {
    v: 1,
    sidebar: [],
    main: ['cols', 40, ['Actions', 'Players'], ['Companies', 'Map', 'Market']],
    closed: ['History', 'Chat'],
    tableLayoutVersion: 2
}
const legacy = {
    v: 1,
    sidebar: ['Players', 'History', 'Chat'],
    main: ['rows', 40, ['Actions'], ['Map', 'Market', 'Spreadsheet', 'Companies', 'Tiles']]
}
const defaults = EighteenXXPreferenceDefinition.family.defaults

/** The family record as the backend holds it, refusing what it is told to. */
class Server {
    values: Record<string, unknown> = $state.raw({})
    refuse: (values: Record<string, unknown>) => boolean = () => false
    writes: Record<string, unknown>[] = []
}

/** A game open in a browser tab. */
class Table {
    unavailable = $state(false)
    account = $state('alice')
    /** What a device that has not heard from the server since still has. */
    private lastRead: Record<string, unknown> | undefined = $state.raw()
    layouts!: TableLayouts
    current!: DebouncedLayout
    private readonly dispose: () => void
    constructor(
        readonly server: Server,
        unavailable = false,
        account = 'alice'
    ) {
        this.account = account
        this.unavailable = unavailable
        this.dispose = $effect.root(() => {
            const loaded = () => (this.unavailable ? {} : (this.lastRead ?? server.values))
            const isUnavailable = () => this.unavailable
            const heard = () => {
                if (this.lastRead) this.lastRead = server.values
            }
            const preferences = {
                get values(): typeof defaults {
                    return Object.assign({ ...defaults }, loaded())
                },
                get unavailable() {
                    return isUnavailable()
                },
                async save(change: (stored: LayoutRecord) => Partial<LayoutRecord>) {
                    await Promise.resolve()
                    // Worked out from what is stored by then, as after a refused conflicting write.
                    const values = change({ ...defaults, ...server.values })
                    if (server.refuse(values)) return false
                    server.writes.push(values)
                    server.values = { ...server.values, ...values }
                    heard()
                    // Signed out, the values are kept only here.
                    return !!key()
                }
            }
            const key = () =>
                this.unavailable || !this.account ? undefined : `layout:${this.account}`
            this.current = new DebouncedLayout(
                () => ({
                    ready: true,
                    key: key(),
                    value: preferences.values.paneLayout
                }),
                (value) => this.layouts.persist(value)
            )
            this.layouts = new TableLayouts(tabs, preferences, this.current, key)
        })
        flushSync()
    }
    get panes() {
        return workspaceLayout(openedPanes(this.layouts.shown, tabs)).panes.map(
            ({ pane }) => pane.tabs
        )
    }
    stopHearing() {
        this.lastRead = this.server.values
    }
    async settle() {
        flushSync()
        await vi.advanceTimersByTimeAsync(3100)
        flushSync()
    }
    drag(main: SavedPane) {
        this.layouts.move(saveTableWorkspace({ v: 1, sidebar: [], main, closed: [] }))
        flushSync()
    }
    close() {
        this.dispose()
    }
}
const own = (table: Table) => table.layouts.own.map(({ name }) => name)
const panesOf = (layout: unknown) =>
    workspaceLayout(openedPanes(layout, tabs)).panes.map(({ pane }) => pane.tabs)

let storage: Record<string, string>
beforeEach(() => {
    vi.useFakeTimers()
    storage = {}
    vi.stubGlobal('localStorage', {
        getItem: (key: string) => storage[key] ?? null,
        setItem: (key: string, value: string) => (storage[key] = value),
        removeItem: (key: string) => delete storage[key]
    })
})
afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
})

describe('a player who arranged panes before layouts were kept', () => {
    it('opens on them as My layout, writing nothing', async () => {
        const server = new Server()
        server.values = { paneLayout: mine }
        const table = new Table(server)
        await table.settle()
        expect(own(table)).toEqual(['My layout'])
        expect(table.layouts.shown).toEqual(mine)
        expect(server.writes).toEqual([])
    })
    it.each([
        ['current', mine],
        ['sidebar-era', legacy]
    ])('gets %s panes back after trying an example', async (_, stored) => {
        const server = new Server()
        server.values = { paneLayout: stored }
        const table = new Table(server)
        const before = table.panes
        table.layouts.choose('familiar')
        await table.settle()
        expect(table.layouts.active).toBe('familiar')
        expect(own(table)).toEqual(['My layout'])
        table.layouts.choose(table.layouts.own[0].id)
        await table.settle()
        expect(table.panes).toEqual(before)
        const reopened = new Table(server)
        expect(reopened.panes).toEqual(before)
        expect(own(reopened)).toEqual(['My layout'])
    })
    it('has rounds leave their tabs, wherever the panes are kept and moved', async () => {
        const server = new Server()
        server.values = { paneLayout: mine }
        const table = new Table(server)
        expect(table.layouts.leavesTabs).toBe(true)
        table.layouts.choose('familiar')
        await table.settle()
        expect(table.layouts.leavesTabs).toBe(false)
        table.layouts.choose(table.layouts.own[0].id)
        await table.settle()
        table.drag(['cols', 30, ['Actions'], ['Map']])
        table.layouts.setTabSetting('Players', 'cards', 'columns')
        await table.settle()
        expect(new Table(server).layouts.leavesTabs).toBe(true)
        table.layouts.saveOwn()
        await table.settle()
        expect(new Table(server).layouts.leavesTabs).toBe(true)
    })
    it('has rounds leave their tabs where an older table stored them last', async () => {
        const server = new Server()
        const table = new Table(server)
        table.layouts.choose('familiar')
        await table.settle()
        server.values = { ...server.values, paneLayout: mine }
        table.layouts.choose('actionCentral')
        await table.settle()
        const kept = table.layouts.own[0]
        table.layouts.choose(kept.id)
        expect(table.layouts.leavesTabs).toBe(true)
    })
    it('moves them as before, without naming them', async () => {
        const server = new Server()
        server.values = { paneLayout: mine }
        const table = new Table(server)
        table.drag(['cols', 30, ['Actions'], ['Map']])
        await table.settle()
        expect(Object.keys(server.writes[0])).toEqual(['paneLayout'])
        expect(server.values.paneLayout).not.toHaveProperty('layoutId')
        expect(own(table)).toEqual(['My layout'])
    })
    it('keeps them when the save of an example fails, then is retried after a reload', async () => {
        const server = new Server()
        server.values = { paneLayout: mine }
        server.refuse = () => true
        const table = new Table(server)
        table.layouts.choose('familiar')
        await table.settle()
        expect(server.values).toEqual({ paneLayout: mine })
        table.close()
        server.refuse = () => false
        const reopened = new Table(server)
        await reopened.settle()
        expect(reopened.layouts.active).toBe('familiar')
        expect(reopened.layouts.own.map(({ layout }) => panesOf(layout))).toEqual([panesOf(mine)])
    })
    it('keeps them where the game logic does not know named layouts', async () => {
        const server = new Server()
        server.values = { paneLayout: mine }
        server.refuse = (values) => 'savedLayouts' in values
        const table = new Table(server)
        table.layouts.choose('familiar')
        await table.settle()
        expect(server.values).toEqual({ paneLayout: mine })
    })
    it('keeps them when renamed, and lists them once', async () => {
        const server = new Server()
        server.values = { paneLayout: mine }
        const table = new Table(server)
        table.layouts.rename(table.layouts.own[0].id, 'Home')
        await table.settle()
        expect(own(table)).toEqual(['Home'])
        expect(own(new Table(server))).toEqual(['Home'])
        expect(panesOf(server.values.paneLayout)).toEqual(panesOf(mine))
    })
})

describe('a player who never arranged panes', () => {
    it('starts in the starting layout, under the settings they changed', async () => {
        const server = new Server()
        server.values = { compactPlayerCards: true, historyOrder: 'newestFirst' }
        const table = new Table(server)
        expect(table.layouts.active).toBe('bigBoard')
        expect(table.layouts.settings.Players.cards).toBe('compact')
        table.drag(['cols', 30, ['Actions'], ['Map']])
        await table.settle()
        const reopened = new Table(server)
        expect(reopened.layouts.settings.Players.cards).toBe('compact')
        expect(reopened.layouts.settings.History.order).toBe('newestFirst')
        expect(reopened.layouts.settings.Companies.cards).toBe('wide')
        expect(reopened.layouts.changed).toBe(true)
        expect(own(reopened)).toEqual([])
    })
    it('sees a change marked until it is undone or reset', async () => {
        const table = new Table(new Server())
        table.layouts.setTabSetting('Players', 'cards', 'full')
        flushSync()
        expect(table.layouts.changed).toBe(true)
        table.layouts.setTabSetting('Players', 'cards', 'columns')
        flushSync()
        expect(table.layouts.changed).toBe(false)
        table.drag(['cols', 30, ['Actions'], ['Map']])
        expect(table.layouts.changed).toBe(true)
        const drawing = table.layouts.drawing
        table.layouts.reset()
        await table.settle()
        expect(table.layouts.changed).toBe(false)
        expect(table.layouts.drawing).not.toBe(drawing)
    })
})

describe('own layouts', () => {
    async function withTwo() {
        const server = new Server()
        const table = new Table(server)
        table.drag(['cols', 30, ['Actions'], ['Map']])
        table.layouts.saveOwn()
        await table.settle()
        table.layouts.choose('familiar')
        await table.settle()
        table.drag(['cols', 60, ['Actions', 'Log'], ['Map']])
        table.layouts.saveOwn()
        await table.settle()
        const [first, second] = table.layouts.own.map(({ id }) => id)
        return { server, table, first, second }
    }
    it('have rounds focus tabs where saved from an example', async () => {
        const { server } = await withTwo()
        expect(new Table(server).layouts.leavesTabs).toBe(false)
    })
    it('are kept two at most, as their panes stand, without drawing the panes again', async () => {
        const { server, table, first } = await withTwo()
        expect(own(table)).toEqual(['My layout', 'My layout 2'])
        expect(table.layouts.canSaveOwn).toBe(false)
        expect(table.layouts.saveOwn()).toBeUndefined()
        const drawing = table.layouts.drawing
        table.drag(['cols', 70, ['Actions'], ['Map']])
        await table.settle()
        expect(table.layouts.drawing).toBe(drawing)
        table.layouts.choose(first)
        await table.settle()
        expect(panesOf(table.layouts.shown)).toEqual(
            panesOf({ ...mine, main: ['cols', 30, ['Actions'], ['Map']], closed: [] })
        )
        expect(new Table(server).layouts.own.map(({ layout }) => layout.main)).toEqual([
            ['cols', 30, ['Actions'], ['Map']],
            ['cols', 70, ['Actions'], ['Map']]
        ])
    })
    it('survive another tab that still draws a different one', async () => {
        const { server, table, first, second } = await withTwo()
        const other = new Table(server)
        expect(other.layouts.active).toBe(second)
        const drawing = other.layouts.drawing
        table.layouts.choose(first)
        await table.settle()
        await other.settle()
        expect(other.layouts.drawing).not.toBe(drawing)
        // A drag the other tab made just before it heard.
        table.layouts.choose(second)
        other.drag(['cols', 22, ['Actions'], ['Map']])
        await table.settle()
        await other.settle()
        const stored = new Table(server).layouts
        expect(stored.own.map(({ id }) => id)).toEqual([first, second])
        expect(stored.own[1].layout.main).toEqual(['cols', 60, ['Actions', 'Log'], ['Map']])
    })
    it('survive a table that drops what it does not know', async () => {
        const { server, first, second } = await withTwo()
        server.values = { ...server.values, paneLayout: mine }
        const table = new Table(server)
        expect(own(table)).toEqual(['My layout', 'My layout 2', 'My layout'])
        expect(panesOf(table.layouts.shown)).toEqual(panesOf(mine))
        table.layouts.choose(first)
        await table.settle()
        const reopened = new Table(server).layouts.own
        expect(reopened.map(({ id }) => id).slice(0, 2)).toEqual([first, second])
        expect(panesOf(reopened[2].layout)).toEqual(panesOf(mine))
    })
    it('saved on one device survive a drag, a rename and a choice on another', async () => {
        const server = new Server()
        const desktop = new Table(server)
        desktop.drag(['cols', 30, ['Actions'], ['Map']])
        desktop.layouts.saveOwn()
        await desktop.settle()
        desktop.stopHearing()
        const laptop = new Table(server)
        laptop.layouts.choose('familiar')
        const second = laptop.layouts.saveOwn()
        await laptop.settle()
        expect(own(desktop)).toEqual(['My layout'])
        desktop.drag(['cols', 70, ['Actions'], ['Map']])
        await desktop.settle()
        const ids = () => new Table(server).layouts.own.map(({ id }) => id)
        expect(ids()).toContain(second)
        desktop.stopHearing()
        desktop.layouts.rename(desktop.layouts.active, 'Desk')
        await desktop.settle()
        desktop.layouts.choose('familiar')
        await desktop.settle()
        expect(ids()).toContain(second)
        expect(own(new Table(server))).toEqual(['Desk', 'My layout 2'])
    })
    it('are drawn anew when another window leaves one for the example it was saved from', async () => {
        const server = new Server()
        const table = new Table(server)
        const drawing = table.layouts.drawing
        table.layouts.saveOwn()
        await table.settle()
        expect(table.layouts.drawing).toBe(drawing)
        const other = new Table(server)
        other.layouts.choose('bigBoard')
        await other.settle()
        await table.settle()
        expect(table.layouts.active).toBe('bigBoard')
        expect(table.layouts.drawing).not.toBe(drawing)
    })
    it('are kept as moved by a player who is not signed in', async () => {
        const table = new Table(new Server(), false, '')
        const saved = table.layouts.saveOwn()
        await table.settle()
        table.drag(['cols', 71, ['Actions'], ['Map']])
        await table.settle()
        table.layouts.choose('familiar')
        await table.settle()
        table.layouts.choose(saved ?? '')
        expect(table.layouts.shown.main).toEqual(['cols', 71, ['Actions'], ['Map']])
    })
    it('are kept as moved when left before the move is stored', async () => {
        const { server, table, first, second } = await withTwo()
        table.drag(['cols', 71, ['Actions'], ['Map']])
        table.layouts.choose(first)
        await table.settle()
        const stored = new Table(server).layouts.own.find(({ id }) => id === second)
        expect(stored?.layout.main).toEqual(['cols', 71, ['Actions'], ['Map']])
    })
    it('are stored at once, with the panes, when left while a save is under way', async () => {
        const { server, table, first, second } = await withTwo()
        table.drag(['cols', 71, ['Actions'], ['Map']])
        void table.current.save()
        table.layouts.remove(second)
        flushSync()
        await vi.advanceTimersByTimeAsync(10)
        const reopened = new Table(server).layouts
        expect(reopened.own.map(({ id }) => id)).toEqual([first])
        expect(reopened.active).toBe(StartingLayoutId)
    })
    it('are removed, the one in use for the starting layout', async () => {
        const { server, table, first, second } = await withTwo()
        table.layouts.remove(first)
        await table.settle()
        table.layouts.remove(second)
        await table.settle()
        const reopened = new Table(server)
        expect(own(reopened)).toEqual([])
        expect(reopened.layouts.active).toBe('bigBoard')
    })
    it('are never saved over before preferences have loaded', async () => {
        const { server, second } = await withTwo()
        const before = server.values
        const table = new Table(server, true)
        expect(table.layouts.active).toBe('bigBoard')
        table.drag(['cols', 30, ['Actions'], ['Map']])
        table.layouts.choose('familiar')
        table.layouts.saveOwn()
        await table.settle()
        expect(server.values).toBe(before)
        table.unavailable = false
        await table.settle()
        expect(server.values).toBe(before)
        expect(table.layouts.active).toBe(second)
        expect(own(table)).toEqual(['My layout', 'My layout 2'])
    })
    it('stay with their account', async () => {
        const { server, table } = await withTwo()
        const alice = server.values
        server.values = {}
        table.account = 'blair'
        await table.settle()
        expect(table.layouts.active).toBe('bigBoard')
        expect(own(table)).toEqual([])
        expect(server.values).toEqual({})
        expect(alice).toHaveProperty('savedLayouts')
    })
})

it.each([null, 'nonsense', [], { v: 99, future: true }, { v: 1 }])(
    'opens the starting layout on stored panes it cannot read, writing nothing: %j',
    async (paneLayout) => {
        const server = new Server()
        server.values = { paneLayout, savedLayouts: { v: 1, own: 'none' } }
        const table = new Table(server)
        await table.settle()
        expect(table.layouts.active).toBe('bigBoard')
        expect(own(table)).toEqual([])
        expect(restoreTableWorkspace(table.layouts.shown, tabs)).toBe(table.layouts.shown)
        expect(server.writes).toEqual([])
    }
)

describe('the examples', () => {
    it('begin with the panes a table opens in', () => {
        const starting = ExampleLayouts.find(({ id }) => id === StartingLayoutId)
        expect(starting?.build(tabs)).toEqual(initialTableLayout(tabs))
    })
    it.each(ExampleLayouts)(
        '$name fits a title without a board, privates or depot',
        ({ build }) => {
            const bare = tabs.filter(({ id }) => !['Board', 'Privates', 'Depot'].includes(id))
            const { main, closed = [], strips = [] } = build(bare)
            const placed = JSON.stringify(main)
            expect(placed).not.toMatch(/"Board"|"Privates"|"Depot"/)
            for (const { id } of bare.filter(({ optional }) => !optional))
                expect(placed.includes(`"${id}"`) || closed.includes(id)).toBe(true)
            for (const id of strips) expect(placed).toContain(`"${id}"`)
            expect(placed).toContain('"Actions"')
        }
    )
})

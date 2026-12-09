import {
    isSavedSplit,
    restoreWorkspace,
    restoreWorkspaceTabs,
    saveWorkspace,
    workspaceLayout,
    type InitialWorkspace,
    type SavedPane,
    type SavedWorkspace,
    type WorkspaceNode,
    type WorkspaceTab
} from '@tabletop/frontend-components'
import { assertExists } from '@tabletop/common'

const sidebar = ['Players', 'History', 'Chat']
/** The panes a title can fill: its map for a board it lacks, other tabs it lacks dropped. */
function available(pane: SavedPane, ids: ReadonlySet<string>): SavedPane | undefined {
    if (isSavedSplit(pane)) {
        const [axis, ratio, first, second] = pane
        const kept = [available(first, ids), available(second, ids)]
        if (!kept[0] || !kept[1]) return kept[0] ?? kept[1]
        return [axis, ratio, kept[0], kept[1]]
    }
    const tabs = pane
        .map((id) => (id === 'Board' && !ids.has(id) ? 'Map' : id))
        .filter((id) => ids.has(id))
    return tabs.length ? tabs : undefined
}
function placed(pane: SavedPane): string[] {
    return isSavedSplit(pane) ? [...placed(pane[2]), ...placed(pane[3])] : pane
}
/** Panes fitted to a title's tabs, with every other tab it would open closed. */
export function arrangement(main: SavedPane, strips: string[] = []) {
    return (tabs: readonly WorkspaceTab[]): InitialWorkspace => {
        const fitted = available(main, new Set(tabs.map((tab) => tab.id))) ?? ['Actions']
        const shown = new Set(placed(fitted))
        return {
            main: fitted,
            closed: tabs.filter((tab) => !tab.optional && !shown.has(tab.id)).map((tab) => tab.id),
            strips: strips.filter((id) => shown.has(id))
        }
    }
}

/** Big Board's panes, where every player starts. */
export const initialTableLayout = arrangement(
    [
        'cols',
        25,
        ['rows', 45, ['Actions'], ['History', 'Chat']],
        [
            'rows',
            26,
            ['Players'],
            [
                'rows',
                50,
                ['Operating Order'],
                ['Board', 'Companies', 'Privates', 'Tiles', 'Spreadsheet', 'Player Aid']
            ]
        ]
    ],
    ['Players', 'Operating Order']
)

export function saveTableWorkspace(value: SavedWorkspace) {
    return { ...value, tableLayoutVersion: 2 }
}

export function restoreTableWorkspace(value: unknown, tabs: readonly WorkspaceTab[]): unknown {
    if (
        !value ||
        typeof value !== 'object' ||
        !('v' in value) ||
        value.v !== 1 ||
        ('tableLayoutVersion' in value && value.tableLayoutVersion === 2)
    )
        return value
    const legacyTabs = tabs.filter((tab) => tab.id !== 'Game info')
    const closable = legacyTabs
        .filter((tab) => tab.closable !== false && !tab.optional)
        .map((tab) => tab.id)
    const restored = restoreWorkspace(
        value,
        legacyTabs.map((tab) => tab.id),
        {
            sidebar,
            initialSplit: { axis: 'horizontal', first: ['Actions'] },
            optionalTabs: legacyTabs.filter((tab) => tab.optional).map((tab) => tab.id),
            closableTabs: closable
        }
    )
    const layout = workspaceLayout(restored.root)
    const saved = saveWorkspace(restored.root, restored.fixed, closable)
    if (layout.panes.length === 8) {
        layout.panes[0].pane.tabs.unshift('Game info', ...restored.fixed.tabs)
        restored.fixed.tabs = []
        return saveTableWorkspace(saveWorkspace(restored.root, restored.fixed, closable))
    }
    const left: SavedPane =
        layout.panes.length === 7
            ? ['Game info', ...saved.sidebar]
            : ['rows', 25, ['Game info'], saved.sidebar]
    return saveTableWorkspace({ ...saved, sidebar: [], main: ['cols', 20, left, saved.main] })
}

export interface TabbedTableLayout {
    tabs: WorkspaceTab[]
    sidebarAccepts: string[]
    endAccepts: string[]
    initial: InitialWorkspace
}

export function tabbedTableLayout(title: {
    board: boolean
    chat: boolean
    gameInformation: boolean
    privates: boolean
    /** What the title calls the stock market and the train depot. */
    marketLabel: string
    depotLabel: string
}): TabbedTableLayout {
    const { marketLabel, depotLabel } = title
    const sidebarTabs = sidebar.filter((id) => id !== 'Chat' || title.chat)
    const optional = [
        'Player Aid',
        'Depot',
        'Bank',
        'Stats',
        'Entities',
        'Log',
        ...(title.privates ? ['Privates'] : []),
        ...(title.gameInformation ? ['Game info'] : [])
    ]
    const tabs: WorkspaceTab[] = [
        { id: 'Map', label: title.board ? 'Board' : 'Map', closable: false },
        { id: 'Market', label: marketLabel, ...(title.board ? { optional: true } : {}) },
        { id: 'Spreadsheet', label: 'Spreadsheet', shortLabel: 'Sheet' },
        { id: 'Companies', label: 'Companies' },
        { id: 'Tiles', label: 'Tiles' },
        ...sidebarTabs.map((id) => ({ id, label: id })),
        ...optional.map((id) => ({
            id,
            label: id === 'Depot' ? depotLabel : id,
            optional: true
        }))
    ]
    return {
        tabs,
        sidebarAccepts: tabs.filter((tab) => tab.id !== 'Map').map((tab) => tab.id),
        endAccepts: tabs.map((tab) => tab.id),
        initial: {
            main: tabs
                .filter((tab) => !tab.optional && !sidebarTabs.includes(tab.id))
                .map((tab) => tab.id),
            sidebar: sidebarTabs
        }
    }
}

export function firstTabbedView(savedLayout: unknown, layout: TabbedTableLayout): string {
    const { root, end } = restoreWorkspaceTabs(savedLayout, layout.tabs, {
        sidebar: layout.sidebarAccepts,
        initialLayout: layout.initial,
        end: layout.endAccepts
    })
    const first = workspaceLayout(root).panes[0].pane.tabs[0] ?? end?.tabs[0]
    assertExists(first, 'Map cannot close, so the main or end pane holds a tab')
    return first
}

export function openedPanes(savedLayout: unknown, tabs: readonly WorkspaceTab[]): WorkspaceNode {
    return restoreWorkspaceTabs(restoreTableWorkspace(savedLayout, tabs), tabs, {
        initialLayout: initialTableLayout(tabs)
    }).root
}

export function defaultTableView(
    savedLayout: unknown,
    tabs: readonly WorkspaceTab[]
): 'Board' | 'Map' {
    const root = openedPanes(savedLayout, tabs)
    const panes = workspaceLayout(root).panes.map(({ pane }) => pane.tabs)
    const boardPane = panes.find((tabs) => tabs.includes('Board'))
    const mapPane = panes.find((tabs) => tabs.includes('Map'))
    return boardPane && (!mapPane || mapPane === boardPane) ? 'Board' : 'Map'
}

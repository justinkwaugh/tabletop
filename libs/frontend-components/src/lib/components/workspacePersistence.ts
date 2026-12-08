import type { WorkspaceTab } from './workspaceTypes.js'
import {
    clampSplitRatio,
    createWorkspace,
    homePane,
    settleStrips,
    workspaceLayout,
    MAX_WORKSPACE_PANES,
    type WorkspaceNode,
    type WorkspacePane,
    type WorkspaceInitialSplit
} from './tabWorkspace.js'

export type SavedSplit = ['rows' | 'cols', number, SavedPane, SavedPane]
export type SavedPane = string[] | SavedSplit
export interface SavedWorkspace {
    v: 1
    sidebar: string[]
    main: SavedPane
    closed?: string[]
    sidebarDeleted?: true
    /** Tabs of the end pane, beside the main pane on the far side from the sidebar; absent when it isn't shown. */
    end?: string[]
    /** Tabs whose pane is shown as a strip. */
    strips?: string[]
}
export function isSavedSplit(pane: SavedPane): pane is SavedSplit {
    return pane.length === 4 && typeof pane[1] === 'number'
}

export type InitialWorkspace = Pick<SavedWorkspace, 'main' | 'closed'> &
    Partial<Pick<SavedWorkspace, 'sidebar' | 'strips'>>

export function initialSidebarTabs(
    sidebar: readonly string[],
    initialLayout?: InitialWorkspace
): readonly string[] {
    return initialLayout?.sidebar ?? sidebar
}

export function saveWorkspace(
    root: WorkspaceNode,
    fixed: WorkspacePane | undefined,
    closableTabs: readonly string[] = [],
    end?: WorkspacePane
): SavedWorkspace {
    function encode(node: WorkspaceNode): SavedPane {
        return node.kind === 'pane'
            ? [...node.tabs]
            : [
                  node.axis === 'horizontal' ? 'rows' : 'cols',
                  Math.round(node.ratio),
                  encode(node.first),
                  encode(node.second)
              ]
    }
    const panes = workspaceLayout(root).panes.map((item) => item.pane)
    const present = new Set([
        ...(fixed?.tabs ?? []),
        ...(end?.tabs ?? []),
        ...panes.flatMap((pane) => pane.tabs)
    ])
    const strips = panes.filter((pane) => pane.strip).flatMap((pane) => pane.tabs)
    const closed = closableTabs.filter((id) => !present.has(id))
    return {
        ...(closed.length ? { closed } : {}),
        ...(fixed ? {} : { sidebarDeleted: true as const }),
        v: 1,
        sidebar: [...(fixed?.tabs ?? [])],
        main: encode(root),
        ...(end ? { end: [...end.tabs] } : {}),
        ...(strips.length ? { strips } : {})
    }
}

export interface RestoreOptions {
    /** Tabs the fixed sidebar pane accepts. */
    sidebar?: readonly string[]
    initialSplit?: WorkspaceInitialSplit
    initialLayout?: InitialWorkspace
    /** Tabs the end pane accepts; without them a saved end pane is ignored. */
    end?: readonly string[]
}

export function restoreWorkspaceTabs(
    value: unknown,
    tabs: readonly WorkspaceTab[],
    options: RestoreOptions = {}
) {
    return restoreWorkspace(
        value,
        tabs.map((tab) => tab.id),
        {
            ...options,
            optionalTabs: tabs.filter((tab) => tab.optional).map((tab) => tab.id),
            closableTabs: tabs.filter((tab) => tab.closable !== false).map((tab) => tab.id),
            stripTabs: tabs.filter((tab) => tab.strip).map((tab) => tab.id)
        }
    )
}

export interface RestoredWorkspace {
    root: WorkspaceNode
    fixed: WorkspacePane
    fixedPaneDeleted: boolean
    end?: WorkspacePane
}

export function restoreWorkspace(
    value: unknown,
    tabs: readonly string[],
    options: RestoreOptions & {
        optionalTabs?: readonly string[]
        closableTabs?: readonly string[]
        stripTabs?: readonly string[]
    } = {}
): RestoredWorkspace {
    const {
        sidebar = [],
        initialSplit,
        initialLayout,
        end,
        optionalTabs = [],
        closableTabs = [],
        stripTabs = []
    } = options
    const fallback = (): RestoredWorkspace =>
        initialLayout
            ? restoreWorkspace({ v: 1, sidebar, ...initialLayout }, tabs, {
                  sidebar,
                  initialSplit,
                  optionalTabs,
                  closableTabs,
                  stripTabs
              })
            : {
                  root: createWorkspace(
                      tabs.filter((id) => !sidebar.includes(id) && !optionalTabs.includes(id)),
                      undefined,
                      initialSplit
                  ),
                  fixed: {
                      kind: 'pane' as const,
                      id: 'fixed',
                      tabs: [...sidebar],
                      active: sidebar[0]
                  },
                  fixedPaneDeleted: false
              }
    if (
        !value ||
        typeof value !== 'object' ||
        !('v' in value) ||
        value.v !== 1 ||
        !('main' in value)
    )
        return fallback()
    const closed = new Set(
        'closed' in value && Array.isArray(value.closed)
            ? value.closed.filter((id) => typeof id === 'string' && closableTabs.includes(id))
            : []
    )
    const strips = new Set(
        'strips' in value && Array.isArray(value.strips)
            ? value.strips.filter((id) => stripTabs.includes(id))
            : []
    )
    const seen = new Set<string>()
    let serial = 0
    let leaves = 0
    function clean(ids: unknown[], allowed: readonly string[]) {
        return ids.filter((id): id is string => {
            if (typeof id !== 'string' || !allowed.includes(id) || seen.has(id)) return false
            seen.add(id)
            return true
        })
    }
    const fixedPaneDeleted = 'sidebarDeleted' in value && value.sidebarDeleted === true
    const fixedTabs = clean(
        !fixedPaneDeleted && 'sidebar' in value && Array.isArray(value.sidebar)
            ? value.sidebar
            : [],
        sidebar
    )
    const endTabs =
        end && 'end' in value && Array.isArray(value.end) ? clean(value.end, end) : undefined
    function decode(node: unknown, depth: number): WorkspaceNode {
        if (!Array.isArray(node) || depth > MAX_WORKSPACE_PANES) throw new Error('Invalid pane')
        const id = `restored-${serial++}`
        if (
            node.length === 4 &&
            (node[0] === 'rows' || node[0] === 'cols') &&
            typeof node[1] === 'number'
        ) {
            if (!Number.isFinite(node[1])) throw new Error('Invalid ratio')
            return {
                kind: 'split',
                id,
                axis: node[0] === 'rows' ? 'horizontal' : 'vertical',
                ratio: clampSplitRatio(Math.round(node[1])),
                first: decode(node[2], depth + 1),
                second: decode(node[3], depth + 1)
            }
        }
        if (!node.every((id) => typeof id === 'string') || ++leaves > MAX_WORKSPACE_PANES)
            throw new Error('Invalid tabs')
        const ids = clean(node, tabs)
        const strip = ids.length === 1 && strips.has(ids[0])
        return { kind: 'pane', id, tabs: ids, active: ids[0], ...(strip ? { strip } : {}) }
    }
    try {
        const root = settleStrips(decode(value.main, 0))
        const home = homePane(workspaceLayout(root).panes.map(({ pane }) => pane))
        const sidebarHome = fixedPaneDeleted ? [] : initialSidebarTabs(sidebar, initialLayout)
        for (const id of tabs) {
            if (seen.has(id) || optionalTabs.includes(id) || closed.has(id)) continue
            if (sidebarHome.includes(id)) fixedTabs.push(id)
            else home.tabs.push(id)
        }
        home.active ??= home.tabs[0]
        if (home.tabs.length > 1) delete home.strip
        return {
            root,
            fixed: { kind: 'pane' as const, id: 'fixed', tabs: fixedTabs, active: fixedTabs[0] },
            fixedPaneDeleted,
            ...(endTabs
                ? { end: { kind: 'pane' as const, id: 'end', tabs: endTabs, active: endTabs[0] } }
                : {})
        }
    } catch {
        return fallback()
    }
}

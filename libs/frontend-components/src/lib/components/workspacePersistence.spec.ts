import { describe, expect, it } from 'vitest'
import {
    isSavedSplit,
    restoreWorkspaceTabs,
    restoreWorkspace,
    saveWorkspace,
    type InitialWorkspace,
    type SavedPane
} from './workspacePersistence.js'
import { workspaceLayout } from './tabWorkspace.js'
const tabs = ['Map', 'Market', 'Tiles', 'Actions', 'Players', 'History', 'Chat']
const sidebar = ['Players', 'History', 'Chat']
const initial = { axis: 'horizontal' as const, first: ['Actions'] }
it('round trips order, empty panes, fixed tabs and split percentages without active tabs', () => {
    const saved = {
        v: 1,
        sidebar: ['Chat'],
        main: [
            'rows',
            38,
            ['Actions', 'History'],
            ['cols', 62, ['Map', 'Tiles', 'Players'], ['Market']]
        ]
    }
    const restored = restoreWorkspace(saved, tabs, { sidebar, initialSplit: initial })
    expect(saveWorkspace(restored.root, restored.fixed)).toEqual(saved)
    restored.fixed.active = 'anything'
    expect(saveWorkspace(restored.root, restored.fixed)).toEqual(saved)
})
it('drops unknown and duplicate tabs, rejects wrong sidebar tabs, and restores missing tabs', () => {
    const restored = restoreWorkspace(
        {
            v: 1,
            sidebar: ['Map', 'Players', 'Players', 'Alien'],
            main: ['rows', 500, ['Map', 'Map', 'OldTab'], ['History']]
        },
        tabs,
        { sidebar, initialSplit: initial }
    )
    const panes = workspaceLayout(restored.root).panes
    expect(restored.fixed.tabs).toEqual(['Players', 'Chat'])
    expect(panes.flatMap((p) => p.pane.tabs)).toEqual([
        'Map',
        'Market',
        'Tiles',
        'Actions',
        'History'
    ])
    expect(workspaceLayout(restored.root).dividers[0].split.ratio).toBe(95)
})
it('invalid, future-version, overdeep and overfull layouts fall back safely', () => {
    let deep: unknown = []
    for (let i = 0; i < 20; i++) deep = ['rows', 50, [], deep]
    for (const value of [
        null,
        {},
        'bad',
        { v: 2, main: [] },
        { v: 1, main: ['rows', NaN, [], []] },
        { v: 1, main: ['rows', 50, false, []] },
        { v: 1, main: deep }
    ]) {
        const restored = restoreWorkspace(value, tabs, { sidebar, initialSplit: initial })
        expect(workspaceLayout(restored.root).panes.map((p) => p.pane.tabs)).toEqual([
            ['Actions'],
            ['Map', 'Market', 'Tiles']
        ])
        expect(restored.fixed.tabs).toEqual(sidebar)
    }
})

it('keeps optional widgets absent by default but restores them when saved', () => {
    const catalog = [...tabs, 'Operating Order']
    const optional = ['Operating Order']
    const initialState = restoreWorkspace(null, catalog, {
        sidebar,
        initialSplit: initial,
        optionalTabs: optional
    })
    expect(workspaceLayout(initialState.root).panes.flatMap((p) => p.pane.tabs)).not.toContain(
        'Operating Order'
    )
    const restored = restoreWorkspace(
        { v: 1, sidebar, main: ['Operating Order', 'Map'] },
        catalog,
        { sidebar, initialSplit: initial, optionalTabs: optional }
    )
    expect(workspaceLayout(restored.root).panes[0].pane.tabs).toContain('Operating Order')
})

it('honors intentional closures but never closes a protected tab during restore', () => {
    const restored = restoreWorkspace(
        { v: 1, sidebar, main: ['Map'], closed: ['Tiles', 'Actions'] },
        tabs,
        { sidebar, initialSplit: initial, closableTabs: ['Tiles'] }
    )
    const ids = workspaceLayout(restored.root).panes.flatMap((item) => item.pane.tabs)
    expect(ids).not.toContain('Tiles')
    expect(ids).toContain('Actions')
    expect(saveWorkspace(restored.root, restored.fixed, ['Tiles']).closed).toEqual(['Tiles'])
})
it('drops the retired pane lock from saved layouts', () => {
    const restored = restoreWorkspace(
        { locked: true, v: 1, sidebar: ['Chat'], main: ['Actions', 'Map'] },
        tabs,
        { sidebar, initialSplit: initial }
    )
    expect(workspaceLayout(restored.root).panes[0].pane.tabs.slice(0, 2)).toEqual([
        'Actions',
        'Map'
    ])
    expect(saveWorkspace(restored.root, restored.fixed)).not.toHaveProperty('locked')
})
it('starts a sidebar that accepts more tabs with only its initial tabs, and returns missing tabs there', () => {
    const accepted = ['Market', 'Tiles', 'Players', 'History', 'Chat']
    const initialLayout: InitialWorkspace = { main: ['Map', 'Market', 'Tiles'], sidebar }
    const fresh = restoreWorkspace(null, tabs, { sidebar: accepted, initialLayout })
    expect(fresh.fixed.tabs).toEqual(sidebar)
    expect(workspaceLayout(fresh.root).panes[0].pane.tabs).toEqual([
        'Map',
        'Market',
        'Tiles',
        'Actions'
    ])
    const restored = restoreWorkspace({ v: 1, sidebar: ['Tiles'], main: ['Map'] }, tabs, {
        sidebar: accepted,
        initialLayout
    })
    expect(restored.fixed.tabs).toEqual(['Tiles', 'Players', 'History', 'Chat'])
    expect(workspaceLayout(restored.root).panes[0].pane.tabs).toEqual(['Map', 'Market', 'Actions'])
})
it('round trips a deleted sidebar and keeps its missing tabs in the main pane', () => {
    const initialLayout: InitialWorkspace = { main: ['Map'], sidebar }
    const restored = restoreWorkspace(
        { v: 1, sidebarDeleted: true, sidebar: ['Chat'], main: ['Map', 'Players'] },
        tabs,
        { sidebar, initialLayout }
    )
    expect(restored.fixedPaneDeleted).toBe(true)
    expect(restored.fixed.tabs).toEqual([])
    expect(workspaceLayout(restored.root).panes[0].pane.tabs).toEqual([
        'Map',
        'Players',
        'Market',
        'Tiles',
        'Actions',
        'History',
        'Chat'
    ])
    expect(saveWorkspace(restored.root, undefined)).toEqual({
        sidebarDeleted: true,
        v: 1,
        sidebar: [],
        main: ['Map', 'Players', 'Market', 'Tiles', 'Actions', 'History', 'Chat']
    })
})
it('round trips an end pane and leaves it out when the title offers none', () => {
    const saved = {
        v: 1,
        sidebar: ['Players', 'History'],
        main: ['Map', 'Tiles', 'Actions', 'Chat'],
        end: ['Market']
    }
    const restored = restoreWorkspace(saved, tabs, { sidebar, end: tabs })
    expect(restored.end?.tabs).toEqual(['Market'])
    expect(saveWorkspace(restored.root, restored.fixed, [], restored.end)).toEqual(saved)

    const withoutEnd = restoreWorkspace(saved, tabs, { sidebar })
    expect(withoutEnd.end).toBeUndefined()
    expect(workspaceLayout(withoutEnd.root).panes[0].pane.tabs).toEqual([
        'Map',
        'Tiles',
        'Actions',
        'Chat',
        'Market'
    ])
})
it('keeps a tab saved in both side panes in the sidebar', () => {
    const restored = restoreWorkspace(
        { v: 1, sidebar: ['Players'], main: ['Map'], end: ['Players', 'Market'] },
        tabs,
        { sidebar, end: tabs }
    )
    expect(restored.fixed.tabs).toContain('Players')
    expect(restored.end?.tabs).toEqual(['Market'])
})

describe('strips', () => {
    const strippable = tabs.map((id) => ({ id, label: id, strip: id === 'Players' }))
    const saved = {
        v: 1,
        main: ['rows', 20, ['Players'], tabs.filter((id) => id !== 'Players')],
        strips: ['Players', 'Map', 'Alien', 3]
    }
    const stripsOf = (value: unknown, initialLayout?: InitialWorkspace) =>
        saveWorkspace(restoreWorkspaceTabs(value, strippable, { initialLayout }).root, undefined)
            .strips

    it('are restored for the tabs that can be strips', () => {
        expect(stripsOf(saved)).toEqual(['Players'])
        expect(stripsOf({ ...saved, strips: 'Players' })).toBeUndefined()
    })
    it('are not taken from the initial layout by panes that were saved', () => {
        const initialLayout: InitialWorkspace = {
            main: ['rows', 20, ['Players'], ['Map']],
            strips: ['Players']
        }
        expect(stripsOf({ ...saved, strips: undefined }, initialLayout)).toBeUndefined()
        expect(stripsOf(undefined, initialLayout)).toEqual(['Players'])
    })
    it('come from the initial layout with its panes where the saved panes cannot be read', () => {
        const initialLayout: InitialWorkspace = {
            main: ['rows', 20, ['Players'], ['Map']],
            strips: ['Players']
        }
        for (const main of [null, ['rows', 20, ['Players'], 3]])
            expect(stripsOf({ ...saved, main, strips: [] }, initialLayout)).toEqual(['Players'])
    })
    it('leave a tab added since to a pane with a tab row', () => {
        const { root } = restoreWorkspaceTabs(
            { ...saved, main: ['rows', 20, ['Players'], ['Map']] },
            strippable
        )
        expect(workspaceLayout(root).panes[0].pane.tabs).toEqual(['Players'])
    })
})
it('tells a saved split from a pane of four tabs', () => {
    const split: SavedPane = ['rows', 50, ['Map'], ['Market']]
    const pane: SavedPane = ['rows', 'Map', 'Market', 'Tiles']
    expect(isSavedSplit(split)).toBe(true)
    expect(isSavedSplit(pane)).toBe(false)
})

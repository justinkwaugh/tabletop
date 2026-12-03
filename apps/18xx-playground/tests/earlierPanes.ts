import type { Page } from '@playwright/test'

/** Panes a player arranged before layouts had names, which the table keeps as they are. */
export const EarlierPanes = {
    v: 1,
    sidebar: [],
    main: [
        'cols',
        18,
        ['Players'],
        [
            'rows',
            48,
            ['cols', 55, ['cols', 38, ['History', 'Chat'], ['Actions']], ['Spreadsheet']],
            ['cols', 49, ['Board', 'Tiles'], ['Companies']]
        ]
    ],
    closed: ['Map', 'Market', 'Player Aid', 'Game info'],
    tableLayoutVersion: 2
}

/** Opens the table in those panes, for a test of what a pane holds rather than of the layouts. */
export async function startInEarlierPanes(page: Page, values: Record<string, unknown> = {}) {
    await page.addInitScript(
        (values) => {
            const key = `tabletop:harness:preferences:${JSON.stringify(['harness-user', 'family:18xx'])}`
            if (localStorage.getItem(key)) return
            localStorage.setItem(key, JSON.stringify({ version: 1, revision: 1, values }))
        },
        { paneLayout: EarlierPanes, layoutHintSeen: true, ...values }
    )
}

import type { InitialWorkspace, WorkspaceTab } from '@tabletop/frontend-components'
import { DefaultEntitySettings, type TabSettings } from './tabSettings.js'
import { arrangement, initialTableLayout } from './tableWorkspace.js'

export type ExampleLayout = {
    id: string
    name: string
    note: string
    settings: TabSettings
    build: (tabs: readonly WorkspaceTab[]) => InitialWorkspace
}

/** The layout of a player who has chosen none. */
export const StartingLayoutId = 'bigBoard'

export const ExampleLayouts: readonly ExampleLayout[] = [
    {
        id: 'bigBoard',
        name: 'Big Board',
        note: 'The board, with players above it',
        settings: {
            Players: { cards: 'columns' },
            Entities: DefaultEntitySettings,
            Companies: { cards: 'wide', rows: 'wrap', unstarted: 'shown' },
            Privates: { cards: 'wide', rows: 'wrap' },
            History: { view: 'grouped', order: 'newestLast' },
            Spreadsheet: { rows: 'player', unstarted: 'hidden' }
        },
        build: initialTableLayout
    },
    {
        id: 'familiar',
        name: 'Familiar',
        note: 'Somewhat similar to what you might be used to',
        settings: {
            Players: { cards: 'columns' },
            Entities: DefaultEntitySettings,
            Companies: { cards: 'wide', rows: 'wrap', unstarted: 'hidden' },
            Privates: { cards: 'wide', rows: 'wrap' },
            History: { view: 'auto', order: 'newestLast' },
            Spreadsheet: { rows: 'player', unstarted: 'hidden' }
        },
        build: arrangement(
            [
                'rows',
                31,
                ['cols', 32, ['Log'], ['Players']],
                [
                    'rows',
                    20,
                    ['Operating Order'],
                    [
                        'cols',
                        25,
                        ['Actions'],
                        [
                            'Entities',
                            'Map',
                            'Market',
                            'Player Aid',
                            'Tiles',
                            'Spreadsheet',
                            'Privates',
                            'Companies'
                        ]
                    ]
                ]
            ],
            ['Operating Order']
        )
    },
    {
        id: 'actionCentral',
        name: 'Action Central',
        note: 'Everything around the actions',
        settings: {
            Players: { cards: 'full' },
            Entities: DefaultEntitySettings,
            Companies: { cards: 'wide', rows: 'wrap', unstarted: 'shown' },
            Privates: { cards: 'wide', rows: 'wrap' },
            History: { view: 'grouped', order: 'newestLast' },
            Spreadsheet: { rows: 'player', unstarted: 'hidden' }
        },
        build: arrangement([
            'cols',
            18,
            ['Players'],
            [
                'rows',
                41,
                ['cols', 26, ['History'], ['cols', 50, ['Actions'], ['Chat']]],
                [
                    'cols',
                    50,
                    ['Board', 'Tiles', 'Player Aid'],
                    ['Spreadsheet', 'Companies', 'Privates']
                ]
            ]
        ])
    },
    {
        id: 'financier',
        name: 'Finance Nerd',
        note: 'The spreadsheet, history and stats',
        settings: {
            Players: { cards: 'full' },
            Entities: DefaultEntitySettings,
            Companies: { cards: 'wide', rows: 'wrap', unstarted: 'shown' },
            Privates: { cards: 'wide', rows: 'wrap' },
            History: { view: 'grouped', order: 'newestLast' },
            Spreadsheet: { rows: 'player', unstarted: 'hidden' }
        },
        build: arrangement([
            'cols',
            79,
            [
                'cols',
                30,
                ['rows', 50, ['Actions'], ['Chat']],
                ['rows', 49, ['Spreadsheet'], ['Board', 'Tiles', 'Privates', 'Player Aid']]
            ],
            ['rows', 50, ['History'], ['Stats']]
        ])
    }
]

import type { WorkspaceTabOption } from '@tabletop/frontend-components'
import type { TabSettings } from './tabSettings.js'

type SelectSetting = (tab: keyof TabSettings, key: string, value: string) => void

export function tabOptions(
    id: string,
    settings: TabSettings,
    select: SelectSetting,
    narrow: boolean
): WorkspaceTabOption[] {
    switch (id) {
        case 'Players':
        case 'Entities':
            return [
                {
                    label: 'Player cards',
                    value: settings.Players.cards,
                    choices: [
                        { value: 'full', label: 'Full' },
                        { value: 'compact', label: 'Compact' },
                        { value: 'columns', label: 'Columns' }
                    ],
                    onSelect: (value) => select('Players', 'cards', value)
                }
            ]
        case 'Companies':
        case 'Privates':
            return [
                {
                    label: 'Cards',
                    value: settings[id].cards,
                    choices: [
                        { value: 'narrow', label: 'Narrow' },
                        { value: 'wide', label: 'Wide' }
                    ],
                    onSelect: (value) => select(id, 'cards', value)
                },
                {
                    label: 'Rows',
                    value: settings[id].rows,
                    choices: [
                        { value: 'wrap', label: 'Wrap' },
                        { value: 'one', label: 'One row' }
                    ],
                    onSelect: (value) => select(id, 'rows', value)
                }
            ]
        case 'Spreadsheet':
            return [
                {
                    label: 'Rows',
                    value: settings.Spreadsheet.rows,
                    choices: [
                        { value: 'player', label: 'Players' },
                        { value: 'company', label: 'Companies' }
                    ],
                    onSelect: (value) => select('Spreadsheet', 'rows', value)
                }
            ]
        case 'History':
            return [
                {
                    label: 'View',
                    value: settings.History.view,
                    choices: [
                        // A narrow screen has no pane whose shape could choose.
                        ...(narrow ? [] : [{ value: 'auto', label: 'Auto' }]),
                        { value: 'grouped', label: 'Grouped' },
                        { value: 'list', label: 'List' }
                    ],
                    onSelect: (value) => select('History', 'view', value)
                },
                {
                    label: 'Order',
                    value: settings.History.order,
                    choices: [
                        { value: 'newestLast', label: 'Newest last' },
                        { value: 'newestFirst', label: 'Newest first' }
                    ],
                    onSelect: (value) => select('History', 'order', value)
                }
            ]
        default:
            return []
    }
}

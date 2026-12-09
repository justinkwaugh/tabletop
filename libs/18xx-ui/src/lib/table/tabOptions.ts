import type { WorkspaceTabOption } from '@tabletop/frontend-components'
import type { TabSettings } from './tabSettings.js'

type SelectSetting = (tab: keyof TabSettings, key: string, value: string) => void

export function tabOptions(
    id: string,
    settings: TabSettings,
    select: SelectSetting,
    narrow: boolean
): WorkspaceTabOption[] {
    const playerCards: WorkspaceTabOption = {
        label: 'Player cards',
        value: settings.Players.cards,
        choices: [
            { value: 'full', label: 'Full' },
            { value: 'compact', label: 'Compact' },
            { value: 'columns', label: 'Columns' }
        ],
        onSelect: (value) => select('Players', 'cards', value)
    }
    const rows = (tab: 'Entities' | 'Companies' | 'Privates'): WorkspaceTabOption => ({
        label: 'Rows',
        value: settings[tab].rows,
        choices: [
            { value: 'wrap', label: 'Wrap' },
            { value: 'one', label: 'One row' }
        ],
        onSelect: (value) => select(tab, 'rows', value)
    })
    switch (id) {
        case 'Players':
            return [playerCards]
        case 'Entities':
            return [
                playerCards,
                {
                    label: 'Columns',
                    value: settings.Entities.columns,
                    choices: [
                        { value: 'plain', label: 'Plain' },
                        { value: 'tray', label: 'Tray' },
                        { value: 'lane', label: 'Lane' },
                        { value: 'joined', label: 'Joined' }
                    ],
                    onSelect: (value) => select('Entities', 'columns', value)
                },
                ...(settings.Entities.columns === 'plain'
                    ? []
                    : [
                          {
                              label: 'Tint',
                              value: settings.Entities.tint,
                              choices: [
                                  { value: 'tinted', label: 'On' },
                                  { value: 'untinted', label: 'Off' }
                              ],
                              onSelect: (value: string) => select('Entities', 'tint', value)
                          }
                      ]),
                rows('Entities')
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
                rows(id)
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

import { expect, it } from 'vitest'
import { tabOptions } from './tabOptions.js'
import type { TabSettings } from './tabSettings.js'

const settings: TabSettings = {
    Players: { cards: 'columns' },
    Entities: { columns: 'lane', tint: 'untinted', rows: 'one' },
    Companies: { cards: 'wide', rows: 'one', unstarted: 'hidden' },
    Privates: { cards: 'narrow', rows: 'wrap' },
    History: { view: 'list', order: 'newestLast' },
    Spreadsheet: { rows: 'company', unstarted: 'hidden' }
}
const changes = (id: string) => {
    const made: string[][] = []
    for (const option of tabOptions(id, settings, (...change) => made.push(change), false))
        option.onSelect(option.choices[0].value)
    return made
}

it('shows each choice as it is set, among the choices offered', () => {
    const shown = (id: string) =>
        tabOptions(id, settings, () => {}, false).map(({ value }) => value)
    expect(shown('Entities')).toEqual(['columns', 'lane', 'untinted', 'one'])
    expect(shown('Companies')).toEqual(['wide', 'one'])
    expect(shown('Privates')).toEqual(['narrow', 'wrap'])
    expect(shown('History')).toEqual(['list', 'newestLast'])
    for (const id of ['Players', 'Entities', 'Companies', 'Privates', 'Spreadsheet', 'History'])
        for (const { value, choices } of tabOptions(id, settings, () => {}, false))
            expect(choices.map((choice) => choice.value)).toContain(value)
})
it('changes the tab’s own setting, with Entities sharing the player cards', () => {
    expect(changes('Privates')).toEqual([
        ['Privates', 'cards', 'narrow'],
        ['Privates', 'rows', 'wrap']
    ])
    expect(changes('Entities')).toEqual([
        ['Players', 'cards', 'full'],
        ['Entities', 'columns', 'plain'],
        ['Entities', 'tint', 'tinted'],
        ['Entities', 'rows', 'wrap']
    ])
    expect(changes('Spreadsheet')).toEqual([['Spreadsheet', 'rows', 'player']])
})
it('offers nothing for other tabs', () => {
    expect(tabOptions('Map', settings, () => {}, false)).toEqual([])
})
it('offers Auto only where the history has a pane of its own shape', () => {
    const views = (narrow: boolean) =>
        tabOptions('History', settings, () => {}, narrow)[0].choices.map(({ value }) => value)
    expect(views(false)).toEqual(['auto', 'grouped', 'list'])
    expect(views(true)).toEqual(['grouped', 'list'])
})
it('offers no tint for plain Entities columns, which have nothing to tint', () => {
    const plain: TabSettings = {
        ...settings,
        Entities: { columns: 'plain', tint: 'tinted', rows: 'wrap' }
    }
    expect(tabOptions('Entities', plain, () => {}, false).map(({ label }) => label)).toEqual([
        'Player cards',
        'Columns',
        'Rows'
    ])
})

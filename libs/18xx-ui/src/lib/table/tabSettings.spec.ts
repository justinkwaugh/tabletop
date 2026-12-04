import { EighteenXXPreferenceDefinition } from '@tabletop/18xx'
import { expect, it } from 'vitest'
import {
    resolveTabSettings,
    sharedTabSettings,
    underChangedSettings,
    withTabSetting
} from './tabSettings.js'

const fresh = sharedTabSettings(EighteenXXPreferenceDefinition.family.defaults, false)

it('leaves panes saved before they had settings on the grouped history', () => {
    expect(fresh.History.view).toBe('grouped')
})
it('gives settings saved before Entities had its own a tinted tray that wraps', () => {
    const { Entities: _, ...older } = fresh
    expect(resolveTabSettings(older, fresh).Entities).toEqual({
        columns: 'tray',
        tint: 'tinted',
        rows: 'wrap'
    })
})
it('takes a player’s settings from the preferences they were kept in', () => {
    const values = {
        ...EighteenXXPreferenceDefinition.family.defaults,
        compactPlayerCards: true,
        companyCardsWide: true,
        companyCardsWrapTabbed: false
    }
    expect(sharedTabSettings(values, false)).toMatchObject({
        Players: { cards: 'compact' },
        Companies: { cards: 'wide', rows: 'wrap' }
    })
    expect(sharedTabSettings(values, true)).toMatchObject({
        Players: { cards: 'compact' },
        Companies: { cards: 'narrow', rows: 'one' }
    })
})
it('fills in what is not saved, and ignores what cannot be', () => {
    expect(resolveTabSettings({ Players: { cards: 'columns' }, History: 7 }, fresh)).toEqual({
        ...fresh,
        Players: { cards: 'columns' }
    })
    for (const saved of [
        null,
        undefined,
        'x',
        [],
        { Players: { cards: 3 } },
        { Players: { cards: 'huge' } }
    ])
        expect(resolveTabSettings(saved, fresh)).toEqual(fresh)
})
it('keeps a changed setting over a layout’s, and the layout’s over an unchanged one', () => {
    const layout = withTabSetting(
        withTabSetting(fresh, 'Players', 'cards', 'columns'),
        'Companies',
        'cards',
        'wide'
    )
    const player = withTabSetting(fresh, 'Players', 'cards', 'compact')
    expect(underChangedSettings(layout, player, fresh)).toEqual(
        withTabSetting(layout, 'Players', 'cards', 'compact')
    )
})

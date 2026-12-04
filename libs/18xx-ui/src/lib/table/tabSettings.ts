const CardWidths = ['narrow', 'wide'] as const
const CardRows = ['wrap', 'one'] as const
const Shown = ['shown', 'hidden'] as const
const PlayerCards = ['full', 'compact', 'columns'] as const
const EntityColumnStyles = ['plain', 'tray', 'lane', 'joined'] as const
const EntityColumnTints = ['tinted', 'untinted'] as const
const HistoryViews = ['auto', 'grouped', 'list'] as const
const HistoryOrders = ['newestLast', 'newestFirst'] as const
const SpreadsheetRows = ['player', 'company'] as const

export type PlayerCardFormat = (typeof PlayerCards)[number]
export type HistoryView = (typeof HistoryViews)[number]

/** How each tab shows its content. A pane layout keeps its own; narrow screens keep one set. */
export type TabSettings = {
    /** Entities shows the same player cards. */
    Players: { cards: PlayerCardFormat }
    Entities: {
        columns: (typeof EntityColumnStyles)[number]
        tint: (typeof EntityColumnTints)[number]
        rows: (typeof CardRows)[number]
    }
    Companies: {
        cards: (typeof CardWidths)[number]
        rows: (typeof CardRows)[number]
        unstarted: (typeof Shown)[number]
    }
    Privates: { cards: (typeof CardWidths)[number]; rows: (typeof CardRows)[number] }
    History: { view: HistoryView; order: (typeof HistoryOrders)[number] }
    /** Whether players or companies are its rows. */
    Spreadsheet: {
        rows: (typeof SpreadsheetRows)[number]
        unstarted: (typeof Shown)[number]
    }
}

export const DefaultEntitySettings: TabSettings['Entities'] = {
    columns: 'tray',
    tint: 'tinted',
    rows: 'wrap'
}

/** The preferences that held a player's settings before layouts did. Only older tables write them. */
export type SharedPreferences = {
    compactPlayerCards: boolean
    companyCardsWide: boolean
    companyCardsWrap: boolean
    companyCardsWideTabbed: boolean
    companyCardsWrapTabbed: boolean
    companyCardsUnstarted: boolean
    historyOrder: TabSettings['History']['order']
    spreadsheetView: TabSettings['Spreadsheet']['rows']
}

/** The settings a player has from before layouts kept any, which fill in what a layout lacks. */
export function sharedTabSettings(values: SharedPreferences, narrow: boolean): TabSettings {
    const wide = narrow ? values.companyCardsWideTabbed : values.companyCardsWide
    const wrap = narrow ? values.companyCardsWrapTabbed : values.companyCardsWrap
    const layout = { cards: wide ? 'wide' : 'narrow', rows: wrap ? 'wrap' : 'one' } as const
    return {
        Players: { cards: values.compactPlayerCards ? 'compact' : 'full' },
        Entities: DefaultEntitySettings,
        Companies: { ...layout, unstarted: values.companyCardsUnstarted ? 'shown' : 'hidden' },
        Privates: layout,
        History: { view: 'grouped', order: values.historyOrder },
        Spreadsheet: { rows: values.spreadsheetView, unstarted: 'hidden' }
    }
}

function choiceOf<Choice extends string>(
    choices: readonly Choice[],
    saved: unknown,
    otherwise: Choice
): Choice {
    return choices.find((choice) => choice === saved) ?? otherwise
}

/** Saved settings, with those they lack as the player otherwise has them. */
export function resolveTabSettings(saved: unknown, shared: TabSettings): TabSettings {
    const tabs = isRecord(saved) ? saved : {}
    function of(tab: keyof TabSettings): Record<string, unknown> {
        const own = tabs[tab]
        return isRecord(own) ? own : {}
    }
    const [players, entities] = [of('Players'), of('Entities')]
    const [companies, privates] = [of('Companies'), of('Privates')]
    const [history, spreadsheet] = [of('History'), of('Spreadsheet')]
    return {
        Players: { cards: choiceOf(PlayerCards, players.cards, shared.Players.cards) },
        Entities: {
            columns: choiceOf(EntityColumnStyles, entities.columns, shared.Entities.columns),
            tint: choiceOf(EntityColumnTints, entities.tint, shared.Entities.tint),
            rows: choiceOf(CardRows, entities.rows, shared.Entities.rows)
        },
        Companies: {
            cards: choiceOf(CardWidths, companies.cards, shared.Companies.cards),
            rows: choiceOf(CardRows, companies.rows, shared.Companies.rows),
            unstarted: choiceOf(Shown, companies.unstarted, shared.Companies.unstarted)
        },
        Privates: {
            cards: choiceOf(CardWidths, privates.cards, shared.Privates.cards),
            rows: choiceOf(CardRows, privates.rows, shared.Privates.rows)
        },
        History: {
            view: choiceOf(HistoryViews, history.view, shared.History.view),
            order: choiceOf(HistoryOrders, history.order, shared.History.order)
        },
        Spreadsheet: {
            rows: choiceOf(SpreadsheetRows, spreadsheet.rows, shared.Spreadsheet.rows),
            unstarted: choiceOf(Shown, spreadsheet.unstarted, shared.Spreadsheet.unstarted)
        }
    }
}

/** A layout's settings under those the player has changed from what a new player has. */
export function underChangedSettings(
    layout: TabSettings,
    shared: TabSettings,
    fresh: TabSettings
): TabSettings {
    const freshTabs: Record<string, Record<string, string>> = fresh
    const changed = Object.entries(shared).map(([tab, settings]) => [
        tab,
        Object.fromEntries(
            Object.entries(settings).filter(([key, value]) => freshTabs[tab][key] !== value)
        )
    ])
    return resolveTabSettings(Object.fromEntries(changed), layout)
}

export function withTabSetting(
    settings: TabSettings,
    tab: keyof TabSettings,
    key: string,
    value: string
): TabSettings {
    return resolveTabSettings({ ...settings, [tab]: { ...settings[tab], [key]: value } }, settings)
}

export function isRecord(value: unknown): value is Record<string, unknown> {
    return !!value && typeof value === 'object' && !Array.isArray(value)
}

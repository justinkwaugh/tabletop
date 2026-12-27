export enum Mode {
    Military = 'military',
    Intelligence = 'intelligence',
    Political = 'political',
    Economic = 'economic'
}

export const MODES: readonly Mode[] = Object.values(Mode)

export const REGIME_NAMES: Record<Mode, string> = {
    [Mode.Military]: 'Military Struggle',
    [Mode.Intelligence]: 'Intelligence War',
    [Mode.Political]: 'Political Fragmentation',
    [Mode.Economic]: 'Economic Boom'
}

export enum UnitKind {
    Army = 'army',
    Spy = 'spy',
    Tribe = 'tribe',
    Road = 'road'
}

export const UNIT_OF_MODE: Record<Mode, UnitKind> = {
    [Mode.Military]: UnitKind.Army,
    [Mode.Intelligence]: UnitKind.Spy,
    [Mode.Political]: UnitKind.Tribe,
    [Mode.Economic]: UnitKind.Road
}

export enum SpecialAction {
    Campaign = 'campaign',
    Assassinate = 'assassinate',
    Bribe = 'bribe',
    CounterEspionage = 'counterEspionage',
    Travel = 'travel',
    Tax = 'tax',
    Commerce = 'commerce',
    Gift = 'gift',
    // Wazir cards only.
    Consolidate = 'consolidate',
    RegimeChange = 'regimeChange'
}

export const MODE_OF_ACTION: Record<SpecialAction, Mode> = {
    [SpecialAction.Campaign]: Mode.Military,
    [SpecialAction.Assassinate]: Mode.Intelligence,
    [SpecialAction.Bribe]: Mode.Intelligence,
    [SpecialAction.CounterEspionage]: Mode.Intelligence,
    [SpecialAction.Travel]: Mode.Intelligence,
    [SpecialAction.Tax]: Mode.Political,
    [SpecialAction.Commerce]: Mode.Economic,
    [SpecialAction.Gift]: Mode.Economic,
    [SpecialAction.Consolidate]: Mode.Political,
    [SpecialAction.RegimeChange]: Mode.Political
}

export const SPECIAL_ACTION_NAMES: Record<SpecialAction, string> = {
    [SpecialAction.Campaign]: 'Campaign',
    [SpecialAction.Assassinate]: 'Assassinate',
    [SpecialAction.Bribe]: 'Bribe',
    [SpecialAction.CounterEspionage]: 'Counter-Espionage',
    [SpecialAction.Travel]: 'Travel',
    [SpecialAction.Tax]: 'Tax',
    [SpecialAction.Commerce]: 'Commerce',
    [SpecialAction.Gift]: 'Gifts',
    [SpecialAction.Consolidate]: 'Consolidate',
    [SpecialAction.RegimeChange]: 'Regime Change'
}

export enum Impact {
    Garrison = 'garrison',
    Informants = 'informants',
    Leveraged = 'leveraged'
}

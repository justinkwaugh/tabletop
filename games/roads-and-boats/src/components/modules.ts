export enum Module {
    Electricity = 'electricity',
    Management = 'management',
    Art = 'art',
    Trade = 'trade',
    FundamentalResearch = 'fundamentalResearch',
    Planes = 'planes',
    Bombs = 'bombs',
    Jumpstart = 'jumpstart'
}

export const MODULES: readonly Module[] = Object.values(Module)

export const JUMPSTART_PLAYER_COUNTS = [3, 4, 5, 6]

export const MODULE_NAMES: Record<Module, string> = {
    [Module.Electricity]: 'Electricity',
    [Module.Management]: 'Management',
    [Module.Art]: 'Art',
    [Module.Trade]: 'Trade',
    [Module.FundamentalResearch]: 'Fundamental research',
    [Module.Planes]: 'Planes',
    [Module.Bombs]: 'Bombs',
    [Module.Jumpstart]: 'Jumpstart'
}

const LIST = new Intl.ListFormat('en')

export function moduleWords(modules: readonly Module[]): string {
    return LIST.format(modules.map((module) => MODULE_NAMES[module].toLowerCase()))
}

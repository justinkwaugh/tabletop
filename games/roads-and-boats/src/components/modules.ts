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

import {
    BUILDINGS,
    BUILDING_TYPES,
    BuildingType,
    GOODS_RECIPES,
    Site,
    TRANSPORTER_RECIPES,
    batchesPerTurn,
    isPrimary,
    type Module
} from '@tabletop/roads-and-boats'

export type BuildingGroup = {
    readonly title: string
    readonly note: string
    readonly types: readonly BuildingType[]
}

export const SITE_WORDS: Record<Site, string | undefined> = {
    [Site.Land]: undefined,
    [Site.Shore]: 'on a shore',
    [Site.Woods]: 'in the woods',
    [Site.Rock]: 'on the rocks',
    [Site.Mountain]: 'in the mountains',
    [Site.Sea]: 'at sea',
    [Site.Seabed]: 'at sea',
    [Site.School]: 'one for each kind of land'
}

export function buildingGroups(modules: readonly Module[]): BuildingGroup[] {
    const inPlay = BUILDING_TYPES.filter((type) => {
        const { module } = BUILDINGS[type]
        return module === undefined || modules.includes(module)
    })
    const launches = (type: BuildingType) =>
        TRANSPORTER_RECIPES[type] !== undefined && GOODS_RECIPES[type] === undefined
    return [
        { title: 'Producers', note: 'Each makes 1 a turn.', types: inPlay.filter(isPrimary) },
        {
            title: 'Factories',
            note: 'They use what lies on their tile or on your transporters there.',
            types: inPlay.filter((type) => !isPrimary(type) && !launches(type))
        },
        {
            title: 'Transporter factories',
            note: 'Each makes 1 a turn.',
            types: inPlay.filter(launches)
        }
    ]
}

export function mostGoodsPerTurn(type: BuildingType): number | undefined {
    const [recipe] = GOODS_RECIPES[type] ?? []
    return recipe && recipe.output.count * batchesPerTurn(type)
}

import { type Item, ITEMS, type Recipe, type SomeStock, TILES } from '@tabletop/cannes'

export const RECIPES: ReadonlyMap<Item, Recipe> = new Map(
    TILES.flatMap(({ recipe }) => (recipe ? [[recipe.output, recipe]] : []))
)

export interface RecipePart {
    item: Item
    isHeld: boolean
}

export function recipeParts(inputs: SomeStock, stock: SomeStock): RecipePart[] {
    return ITEMS.flatMap((item) =>
        Array.from({ length: inputs[item] ?? 0 }, (_, index) => ({
            item,
            isHeld: index < (stock[item] ?? 0)
        }))
    )
}

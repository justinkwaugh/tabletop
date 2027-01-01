import type { BeginDawn, ReplenishMap, SpaceId } from '@tabletop/feudum'

type DawnMetadata = NonNullable<BeginDawn['metadata']>
type LandscapeFilled = DawnMetadata['fills'][number]
type MapGood = NonNullable<ReplenishMap['metadata']>['goods'][number]

export type PlaceName = (spaceId: SpaceId) => string

export function fillLine({ spaceId, landscape, added }: LandscapeFilled, place: PlaceName): string {
    return `${place(spaceId)}: ${landscape} +${added}`
}

export function goodsLine(goods: readonly MapGood[], at: PlaceName): string {
    const named = goods.map(({ spaceId, good }) => `${good} ${at(spaceId)}`)
    return `New goods: ${named.join(', ')}`
}

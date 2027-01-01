import type { SpaceId } from '@tabletop/feudum'
import { getContext, setContext } from 'svelte'
import type { BoardOffer } from '$lib/model/boardOffer.js'

export interface GlassCopy {
    readonly offer: BoardOffer
    readonly spaceId: SpaceId
    readonly inTray: (piece: string) => boolean
}

/** A copy's pieces carry none of the names a flight, a pick or a press finds the table's own by. */
export interface MapCopy {
    readonly glass?: GlassCopy
}

const Key = Symbol('feudum-map-copy')

export function setMapCopy(copy: MapCopy): void {
    setContext(Key, copy)
}

export function getMapCopy(): MapCopy | undefined {
    return getContext<MapCopy | undefined>(Key)
}

import { isListConfigOption } from '@tabletop/common'
import { RoadsAndBoatsInfo } from '@tabletop/roads-and-boats'
import { expect, it } from 'vitest'
import { mapPictures } from './mapPictures.js'

it('has a picture of every map there is to choose', () => {
    const maps = (RoadsAndBoatsInfo.configurator?.options ?? [])
        .filter(isListConfigOption)
        .filter(({ id }) => id === 'map')
        .flatMap(({ options }) => options.map(({ value }) => value))
    expect(Object.keys(mapPictures).toSorted()).toEqual(
        maps.filter((map) => map !== 'random-scenario').toSorted()
    )
})

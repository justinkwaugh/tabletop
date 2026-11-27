import { describe, expect, it } from 'vitest'
import { WabashInfo } from '@tabletop/wabash-cannonball'
import { UiDefinition } from './definition.js'

describe('the UI definition', () => {
    it('lists the logic package’s title with a cover drawn as SVG', () => {
        expect(UiDefinition.info.id).toBe(WabashInfo.id)
        expect(UiDefinition.info.metadata).toEqual(WabashInfo.metadata)
        expect(UiDefinition.info.thumbnailUrl).toMatch(/svg/)
    })
})

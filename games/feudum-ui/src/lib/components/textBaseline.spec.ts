// @vitest-environment node
import { describe, expect, it } from 'vitest'

const sources = import.meta.glob<string>('/src/lib/components/**/*.svelte', {
    query: '?raw',
    import: 'default',
    eager: true
})

describe('docs/phone-rendering.md: centred SVG text', () => {
    it('no component centres its text with dominant-baseline, which WebKit draws high or low', () => {
        expect(Object.keys(sources).length).toBeGreaterThan(50)
        const using = Object.entries(sources)
            .filter(([, source]) => source.includes('dominant-baseline'))
            .map(([path]) => path)
        expect(using).toEqual([])
    })
})

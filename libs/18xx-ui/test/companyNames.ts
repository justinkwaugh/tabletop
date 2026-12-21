import { expect, it } from 'vitest'

export function companyNamingTests(
    companyIds: readonly string[],
    names: Readonly<Record<string, unknown>>
) {
    it('names every company', () => {
        expect(companyIds.filter((id) => !names[id])).toEqual([])
    })
}

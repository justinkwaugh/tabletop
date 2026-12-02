import { describe, expect, it } from 'vitest'
import { RAILROADS } from '@tabletop/wabash-cannonball'
import { certificateOf } from './certificate.js'
import { RAILROAD_STYLE } from './railroadStyle.js'

describe('share certificates', () => {
    it('each railroad’s certificate reads its name in capitals, its kind of company and its real founding year', () => {
        expect(
            RAILROADS.map((railroad) => {
                const certificate = certificateOf(railroad.id)
                return [certificate.name, certificate.kind, certificate.year]
            })
        ).toEqual([
            ['PENNSYLVANIA', 'Rail Road Company', 1846],
            ['BALTIMORE & OHIO', 'Rail Road Company', 1827],
            ['NEW YORK CENTRAL', 'Rail Road Company', 1853],
            ['CHESAPEAKE & OHIO', 'Railway Company', 1868],
            ['WABASH', 'Railway Company', 1877]
        ])
    })

    it('engraves in a darker ink exactly the railroads whose bands carry dark text', () => {
        for (const railroad of RAILROADS) {
            const dark = RAILROAD_STYLE[railroad.id].text !== 'var(--wc-on-railroad)'
            expect(certificateOf(railroad.id).light).toBe(dark)
        }
    })

    it('engraves each railroad in its own declared ink', () => {
        expect(RAILROADS.map((railroad) => certificateOf(railroad.id).ink)).toEqual([
            'var(--wc-engrave-pa)',
            'var(--wc-engrave-bo)',
            'var(--wc-engrave-nyc)',
            'var(--wc-engrave-co)',
            'var(--wc-engrave-wabash)'
        ])
    })

    it('sets a longer name smaller and tighter on the arc', () => {
        const sizes = RAILROADS.map((railroad) => {
            const certificate = certificateOf(railroad.id)
            return [certificate.nameSize, certificate.nameSpacing]
        })
        expect(sizes).toEqual([
            [24, 1],
            [19, 1],
            [19, 1],
            [16.5, 0.4],
            [24, 1]
        ])
    })
})

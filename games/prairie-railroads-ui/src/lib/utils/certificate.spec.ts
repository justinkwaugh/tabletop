import { describe, expect, it } from 'vitest'
import { RAILROADS } from '@tabletop/prairie-railroads'
import { certificateIds, certificateOf } from './certificate.js'

describe('share certificates', () => {
    it('each railroad’s certificate reads its period name in capitals, its kind of company and its year', () => {
        expect(
            RAILROADS.map((railroad) => {
                const certificate = certificateOf(railroad.id)
                return [certificate.lines, certificate.kind, certificate.incorporated]
            })
        ).toEqual([
            [['CHICAGO, ROCK ISLAND', '& PACIFIC'], 'Railroad Company', 'INCORPORATED 1866'],
            [['ATCHISON, TOPEKA', '& SANTA FE'], 'Railroad Company', 'INCORPORATED 1863'],
            [['KANSAS PACIFIC'], 'Railway Company', 'INCORPORATED 1869'],
            [['MISSOURI, KANSAS', '& TEXAS'], 'Railway Company', 'INCORPORATED 1870'],
            [['ST. LOUIS &', 'SAN FRANCISCO'], 'Railway Company', 'INCORPORATED 1876'],
            [['MISSOURI PACIFIC'], 'Railway Company', 'INCORPORATED']
        ])
    })

    it('gives the Missouri Pacific no year and every other railroad one', () => {
        expect(
            RAILROADS.filter((railroad) => certificateOf(railroad.id).year === undefined).map(
                (railroad) => railroad.shortName
            )
        ).toEqual(['MP'])
    })

    it('sets a size and a letter spacing for every line of the name, a long single line smaller', () => {
        for (const railroad of RAILROADS) {
            const certificate = certificateOf(railroad.id)
            expect(certificate.sizes).toHaveLength(certificate.lines.length)
            expect(certificate.spacings).toHaveLength(certificate.lines.length)
        }
        const single = RAILROADS.filter(
            (railroad) => certificateOf(railroad.id).lines.length === 1
        ).map((railroad) => [railroad.shortName, certificateOf(railroad.id).sizes[0]])
        expect(single).toEqual([
            ['KP', 24],
            ['MP', 19]
        ])
    })

    it('numbers a certificate’s drawing ids by its own instance, so two certificates never share one', () => {
        const first = Object.values(certificateIds('a1'))
        const second = Object.values(certificateIds('a2'))
        expect(first.length).toBe(4)
        expect(new Set(first).size).toBe(first.length)
        expect(first.filter((id) => second.includes(id))).toEqual([])
        expect(first.every((id) => id.startsWith('a1'))).toBe(true)
    })
})

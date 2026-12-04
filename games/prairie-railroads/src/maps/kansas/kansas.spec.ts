import { describe, expect, it } from 'vitest'
import { railroadIncome, cityIncome, linkIncome } from '../../model/economy.js'
import { INITIAL_OFFERING } from '../../model/railroads.js'
import { freeFirstLinks } from '../../model/track.js'
import { built } from '../../testing/state.js'
import { PRAIRIE_MAP } from '../maps.js'
import { CityKind, RailroadId } from '../types.js'

const { CRIP, ATSF, KP, MKT, SLSF, MP } = RailroadId

function onKansas(track: ReturnType<typeof built>, grown: string[] = []) {
    return { map: PRAIRIE_MAP, track, westernBuilds: [], grown }
}

function cityNamed(name: string) {
    return PRAIRIE_MAP.cities.find((city) => city.name === name)
}

describe('the Kansas board', () => {
    it('has every city the rulebook names', () => {
        const named = [
            'Troy',
            'Whiting',
            'Marysville',
            'Atchison',
            'Topeka',
            'Leavenworth',
            'Kansas City',
            'Fort Scott',
            'Paola',
            'Columbus',
            'Girard',
            'Coffeyville',
            'Sedan',
            'Winfield',
            'Wichita',
            'El Dorado',
            'Wellington',
            'St. Francis',
            'Atwood',
            'Pratt',
            'Ransom',
            'Cuba',
            'Concordia'
        ]
        expect(named.filter((name) => cityNamed(name) === undefined)).toEqual([])
    })

    it('pays the incomes of the rulebook’s examples', () => {
        expect(linkIncome(onKansas([]), 'marysville-troy')).toBe(2)
        expect(linkIncome(onKansas([]), 'troy-whiting')).toBe(1)
        expect(linkIncome(onKansas([]), 'coffeyville-columbus')).toBe(2)

        const toCoffeyville = built(SLSF, 'coffeyville-columbus')
        const toSedan = [...toCoffeyville, ...built(SLSF, 'coffeyville-sedan')]
        const toWichita = [...toSedan, ...built(SLSF, 'sedan-winfield', 'winfield-wichita')]
        expect(railroadIncome(onKansas(toCoffeyville), SLSF)).toBe(2)
        expect(railroadIncome(onKansas(toSedan), SLSF)).toBe(2 + 3)
        expect(railroadIncome(onKansas(toWichita), SLSF)).toBe(2 + 3 + 10)
    })

    it('reads row 12 of the growth chart as Pratt, then Ransom, and grows Pratt from $2 to $3', () => {
        expect(PRAIRIE_MAP.growthRow(12)).toEqual({
            roll: 12,
            primaryId: 'pratt',
            secondaryId: 'ransom'
        })
        expect(cityIncome(onKansas([]), 'pratt')).toBe(2)
        expect(cityIncome(onKansas([], ['pratt']), 'pratt')).toBe(3)
    })

    it('joins every city to every other by its segments', () => {
        const reached = new Set(['troy'])
        const frontier = ['troy']
        for (let cityId = frontier.pop(); cityId !== undefined; cityId = frontier.pop()) {
            for (const trackLink of PRAIRIE_MAP.links) {
                if (trackLink.ends.includes(cityId)) {
                    const other = PRAIRIE_MAP.otherEnd(trackLink, cityId)
                    if (!reached.has(other)) {
                        reached.add(other)
                        frontier.push(other)
                    }
                }
            }
        }
        expect(PRAIRIE_MAP.cities.filter((city) => !reached.has(city.id))).toEqual([])
    })

    it('leaves each railroad an open free first segment from every one of its cities', () => {
        for (const railroadId of INITIAL_OFFERING) {
            const { originIds, destinationIds } = PRAIRIE_MAP.freeFirstBuild(railroadId)
            const open = freeFirstLinks(onKansas([]), railroadId).map((linkId) =>
                PRAIRIE_MAP.link(linkId)
            )
            for (const origin of originIds) {
                expect(
                    open.some((trackLink) => trackLink.ends.includes(origin)),
                    `${railroadId} from ${origin}`
                ).toBe(true)
            }
            for (const destination of destinationIds ?? []) {
                expect(open.some((trackLink) => trackLink.ends.includes(destination))).toBe(true)
            }
        }
        expect(freeFirstLinks(onKansas([]), CRIP).sort()).toEqual([
            'marysville-troy',
            'troy-whiting'
        ])
    })

    it('has eight start cities with no income, east of the grid: Troy and Atchison in row A, then Leavenworth, Kansas City, Paola, Fort Scott, Girard and Columbus in rows B to G', () => {
        const starts = PRAIRIE_MAP.cities.filter((city) => city.kind === CityKind.Start)
        expect(starts.map((city) => [city.id, city.position.row])).toEqual([
            ['troy', 'A'],
            ['atchison', 'A'],
            ['leavenworth', 'B'],
            ['kansas-city', 'C'],
            ['paola', 'D'],
            ['fort-scott', 'E'],
            ['girard', 'F'],
            ['columbus', 'G']
        ])
        expect(starts.every((city) => city.position.column === 10)).toBe(true)
        expect(starts.every((city) => city.baseIncome === 0 && city.grownIncome === 0)).toBe(true)
    })

    it('lists the start cities each railroad may leave by its free first segment, MP at Kansas City too', () => {
        expect(
            INITIAL_OFFERING.map((railroadId) => [
                railroadId,
                PRAIRIE_MAP.freeFirstBuild(railroadId).originIds.toSorted()
            ])
        ).toEqual([
            [CRIP, ['troy']],
            [ATSF, ['atchison']],
            [KP, ['kansas-city', 'leavenworth']],
            [MKT, ['fort-scott', 'kansas-city', 'paola']],
            [SLSF, ['columbus', 'fort-scott', 'girard', 'paola']],
            [
                MP,
                ['columbus', 'fort-scott', 'girard', 'kansas-city', 'leavenworth', 'paola', 'troy']
            ]
        ])
        expect(freeFirstLinks(onKansas([]), MP)).toEqual(
            expect.arrayContaining(['lawrence-kansas-city', 'ottawa-kansas-city'])
        )
    })

    it('runs eight segments into Topeka and six into Wichita', () => {
        const neighbours = (cityId: string) =>
            PRAIRIE_MAP.links
                .filter((trackLink) => trackLink.ends.includes(cityId))
                .map((trackLink) => PRAIRIE_MAP.otherEnd(trackLink, cityId))
                .toSorted()
        expect(neighbours('topeka')).toEqual([
            'atchison',
            'council-grove',
            'duluth',
            'emporia',
            'lawrence',
            'manhattan',
            'ottawa',
            'whiting'
        ])
        expect(neighbours('wichita')).toEqual([
            'el-dorado',
            'hutchinson',
            'kingman',
            'newton',
            'wellington',
            'winfield'
        ])
    })

    it('has a segment from Newton into Wichita, one way, and one between Pratt and Belvidere', () => {
        expect(PRAIRIE_MAP.link('newton-wichita')).toEqual({
            id: 'newton-wichita',
            ends: ['newton', 'wichita'],
            oneWayFrom: 'newton'
        })
        expect(PRAIRIE_MAP.link('belvidere-pratt')).toEqual({
            id: 'belvidere-pratt',
            ends: ['belvidere', 'pratt']
        })
    })

    it('pays $4 at Topeka and $5 at Wichita, which never grow', () => {
        const hubs = PRAIRIE_MAP.cities.filter((city) => city.kind === CityKind.Hub)
        expect(hubs.map((city) => [city.id, city.baseIncome, city.grownIncome])).toEqual([
            ['topeka', 4, 4],
            ['wichita', 5, 5]
        ])
        const chartCities = PRAIRIE_MAP.growthChart.flatMap((row) => [
            row.primaryId,
            row.secondaryId
        ])
        expect(chartCities).not.toContain('topeka')
        expect(chartCities).not.toContain('wichita')
    })

    it('puts every town and city on the growth chart exactly once, and nothing else', () => {
        const chartCities = PRAIRIE_MAP.growthChart.flatMap((row) => [
            row.primaryId,
            row.secondaryId
        ])
        const growing = PRAIRIE_MAP.cities
            .filter((city) => city.kind === CityKind.Town || city.kind === CityKind.City)
            .map((city) => city.id)
        expect(growing).toHaveLength(72)
        expect(chartCities.toSorted()).toEqual(growing.toSorted())
    })

    it('has seven Western Build boxes, one a row from A to G, each beside the one segment of a west-edge town', () => {
        const boxes = PRAIRIE_MAP.westernBuildBoxes
        expect(boxes.map((box) => box.id)).toEqual([
            'west-a',
            'west-b',
            'west-c',
            'west-d',
            'west-e',
            'west-f',
            'west-g'
        ])
        for (const [index, box] of boxes.entries()) {
            const town = PRAIRIE_MAP.link(box.linkId)
                .ends.map((cityId) => PRAIRIE_MAP.city(cityId))
                .find((city) => city.position.column === 1)
            expect(town?.position.row).toBe('ABCDEFG'[index])
            expect(
                PRAIRIE_MAP.links.filter((trackLink) => trackLink.ends.includes(town?.id ?? ''))
            ).toHaveLength(1)
        }
        expect(boxes[0].linkId).toBe('st-francis-atwood')
    })

    it('builds the arrowed segments into Topeka and Wichita only from their other ends', () => {
        const oneWay = PRAIRIE_MAP.links.filter((trackLink) => trackLink.oneWayFrom !== undefined)
        expect(oneWay.map((trackLink) => trackLink.id).sort()).toEqual(
            [
                'whiting-topeka',
                'atchison-topeka',
                'lawrence-topeka',
                'ottawa-topeka',
                'newton-wichita',
                'el-dorado-wichita',
                'wellington-wichita',
                'winfield-wichita'
            ].sort()
        )
        for (const trackLink of oneWay) {
            expect(['topeka', 'wichita']).toContain(
                PRAIRIE_MAP.otherEnd(trackLink, trackLink.oneWayFrom ?? '')
            )
        }
    })
})

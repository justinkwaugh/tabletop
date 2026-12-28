import { describe, expect, it } from 'vitest'
import { BidColour, BidLadder, Contract } from '@tabletop/vira'
import {
    BidGroupKind,
    bidTable,
    cellTitle,
    openBands,
    rankedBands,
    shortName,
    spanOf
} from './bidTable.js'

describe('the bid table', () => {
    const groups = bidTable({ tringel: true })
    const group = (kind: BidGroupKind) => groups.find((candidate) => candidate.kind === kind)

    it('offers every bid of the ladder once', () => {
        const cells = groups.flatMap((group) => group.rows.flatMap((row) => row.cells))
        expect(cells).toHaveLength(BidLadder.length)
    })

    it('groups the contracts as Gallardo’s table does, each in rank order', () => {
        expect(groups.map((group) => group.rows.map((row) => row.contract))).toEqual([
            [Contract.Begar, Contract.SevenSpel, Contract.EightSpel, Contract.NineSpel],
            [
                Contract.Turne6,
                Contract.Vingel6,
                Contract.Turne7,
                Contract.Vingel7,
                Contract.Turne8,
                Contract.Vingel8,
                Contract.Tringel9
            ],
            [
                Contract.KopMisar1,
                Contract.KopMisar2,
                Contract.KopMisar3,
                Contract.KopMisar4,
                Contract.KopMisar5,
                Contract.KopMisar6
            ],
            [
                Contract.Gask0,
                Contract.Gok,
                Contract.Gask1,
                Contract.Gask2,
                Contract.Gask3,
                Contract.Gask4,
                Contract.Gask6,
                Contract.Gask5,
                Contract.Vira
            ],
            [
                Contract.Solo6,
                Contract.Solo7,
                Contract.Solo8,
                Contract.Solo9,
                Contract.Solo10,
                Contract.Solo11,
                Contract.Solo12,
                Contract.SoloVira
            ],
            [
                Contract.SoloPetiteMisar,
                Contract.SoloGrandeMisar,
                Contract.SoloPetiteMisarOuverte,
                Contract.SoloPetiteMisarOuverteRoyale,
                Contract.SoloGrandeMisarOuverte,
                Contract.SoloGrandeMisarOuverteRoyale
            ]
        ])
    })

    it('shows the pinnar of each trump category under its bid', () => {
        const vira = group(BidGroupKind.Gask)?.rows.find((row) => row.contract === Contract.Vira)
        expect(vira?.cells.map((cell) => [cell.bid.colour, cell.pinnar])).toEqual([
            [BidColour.Plain, 2],
            [BidColour.Colour, 4],
            [BidColour.Preference, 8]
        ])
        const royale = group(BidGroupKind.SoloMisar)?.rows.at(-1)
        expect(royale?.cells).toEqual([
            { bid: { contract: Contract.SoloGrandeMisarOuverteRoyale }, pinnar: 32 }
        ])
        expect(royale?.rank).toBe(38)
    })

    it('makes a turned contract one bid, paying the pinnar of the trumps turned', () => {
        const tringel = group(BidGroupKind.Turned)?.rows.at(-1)
        expect(tringel?.cells).toEqual([
            { bid: { contract: Contract.Tringel9 }, pinnar: 3, turnedPinnar: [3, 5, 11] }
        ])
        const cell = tringel?.cells[0]
        expect(tringel && cell && cellTitle(tringel, cell)).toBe(
            'Tringel 9: 3, 5 or 11 pinnar from or to each opponent with Common, Second Preference or Preference trumps turned. Pool: won +3 betar, lost −3 betar, codille −6 betar'
        )
    })

    it('gives gök one cell among gask’s three, and says a plain gask may be a misär', () => {
        const gask = group(BidGroupKind.Gask)
        const gok = gask?.rows.find((row) => row.contract === Contract.Gok)
        expect(gok && spanOf(gok)).toBe(1)
        const gask2 = gask?.rows.find((row) => row.contract === Contract.Gask2)
        const [plain, colour] = gask2?.cells ?? []
        expect(gask2 && plain && cellTitle(gask2, plain)).toBe(
            'Gask 2: 0 pinnar from or to each opponent with Common trumps or as a misär. Pool: won +1 bet, lost −1 bet, codille −2 betar'
        )
        expect(colour?.orMisar).toBeUndefined()
    })

    it('leaves tringel 9 out of a game set up without it', () => {
        const rows = bidTable({ tringel: false }).flatMap((candidate) => candidate.rows)
        expect(rows.some((row) => row.contract === Contract.Tringel9)).toBe(false)
    })

    it('says in each cell’s tooltip what the bid pays', () => {
        const begar = groups[0]?.rows[0]
        const cell = begar?.cells[2]
        expect(begar && cell && cellTitle(begar, cell)).toBe(
            'Begär in Preference: 1 pinne from or to each opponent with Preference trumps. Pool: won +1 bet, lost −1 bet, codille −2 betar'
        )
    })
})

describe('Ray Gallardo’s layout', () => {
    // Band by band, the misär first (it lies to the left), then the slots left to right.
    function readingOrder(tringel: boolean): number[] {
        return rankedBands(bidTable({ tringel })).flatMap((band) =>
            [band.misar, ...band.slots].flatMap((row) => (row ? [row.rank] : []))
        )
    }

    it('reads from 1 to 40, band by band, in 18 bands', () => {
        expect(readingOrder(true)).toEqual(Array.from({ length: 40 }, (_, index) => index + 1))
        expect(rankedBands(bidTable({ tringel: true }))).toHaveLength(18)
    })

    it('sets the bands as the printed sheet does', () => {
        const bands = rankedBands(bidTable({ tringel: true }))
        const ranks = (index: number) =>
            [bands[index]?.misar, ...(bands[index]?.slots ?? [])].map((row) => row?.rank)
        expect(ranks(0)).toEqual([undefined, 1, 2, undefined, undefined, undefined])
        expect(ranks(2)).toEqual([undefined, undefined, undefined, undefined, 6, undefined])
        expect(ranks(5)).toEqual([undefined, undefined, 12, 13, 14, 15])
        expect(ranks(10)).toEqual([undefined, undefined, undefined, undefined, 29, undefined])
        expect(bands[10]?.misarHeading).toBe(true)
        expect(ranks(11)).toEqual([30, undefined, undefined, undefined, undefined, 31])
        expect(ranks(16)).toEqual([38, undefined, undefined, undefined, undefined, 39])
        expect(ranks(17)).toEqual([undefined, undefined, undefined, undefined, undefined, 40])
    })

    it('still reads in order without tringel 9', () => {
        const order = readingOrder(false)
        expect(order).toEqual([...order].sort((a, b) => a - b))
        expect(order).not.toContain(22)
    })

    it('starts on a phone at the lowest contract with a bid open, keeping its columns', () => {
        const ranked = rankedBands(bidTable({ tringel: true }))
        const from = (contract: Contract) =>
            BidLadder.slice(BidLadder.findIndex((bid) => bid.contract === contract))
        const bands = openBands(ranked, from(Contract.KopMisar1))
        expect(bands[0]?.slots.map((row) => row?.name)).toEqual([
            undefined,
            'Turné 7',
            'Köpmisär 1',
            'Gask 1',
            undefined
        ])
        expect(openBands(ranked, BidLadder)).toEqual(ranked)
    })

    it('keeps the negative solos’ heading only while one of them is open', () => {
        const ranked = rankedBands(bidTable({ tringel: true }))
        const headed = (contract: Contract) =>
            openBands(
                ranked,
                BidLadder.filter((bid) => bid.contract === contract)
            ).some((band) => band.misarHeading)
        expect(headed(Contract.SoloGrandeMisar)).toBe(true)
        expect(headed(Contract.EightSpel)).toBe(false)
    })

    it('shortens the names too long for a phone’s columns', () => {
        const names = bidTable({ tringel: true }).flatMap((group) => group.rows.map(shortName))
        expect(names).toContain('Köpm. 1')
        expect(names).toContain('Petite ouverte royale')
        expect(new Set(names).size).toBe(names.length)
    })
})

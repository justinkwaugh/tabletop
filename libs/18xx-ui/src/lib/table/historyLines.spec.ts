import { describe, expect, it } from 'vitest'
import { ActionSource, type GameAction, type GameChatMessage } from '@tabletop/common'
import type { FinishOperatingTurn, StartOperatingTurn } from '@tabletop/18xx'
import {
    historyLine,
    historySections,
    newestSectionsFirst,
    operatingTurnLine,
    operatingTurns,
    readsAsLines,
    turnCompanies,
    turnOperators,
    type HistoryLine,
    type HistoryLineNames
} from './historyLines.js'

const names: HistoryLineNames = {
    companyInitials: (id) => id.toUpperCase(),
    getPlayerName: (id) => `${id[0].toUpperCase()}${id.slice(1)}`,
    playerColorValue: (id) => `${id}-color`,
    previewsHistoryMap: (action) => action.type === 'LayTile',
    myPlayer: { id: 'blake' },
    trainDepot: { trainDefinition: (id) => ({ name: `${id}-train` }) }
}

let index = 0
const recorded = (id: string, type: string, fields: Partial<GameAction> = {}): GameAction => ({
    id,
    gameId: 'g',
    type,
    source: ActionSource.User,
    index: index++,
    ...fields
})
const start = (id: string, companyId: string): StartOperatingTurn => ({
    id,
    gameId: 'g',
    type: 'StartOperatingTurn',
    source: ActionSource.System,
    companyId
})
const finish = (id: string, companyId: string, playerId: string): FinishOperatingTurn => ({
    id,
    gameId: 'g',
    type: 'FinishOperatingTurn',
    source: ActionSource.User,
    playerId,
    companyId
})

it('reads as lines where chosen, and by Auto in a short wide pane', () => {
    const short = { width: 520, height: 259 }
    expect(readsAsLines('auto', short)).toBe(true)
    expect(readsAsLines('auto', { ...short, width: 519 })).toBe(false)
    expect(readsAsLines('auto', { ...short, height: 260 })).toBe(false)
    expect(readsAsLines('auto', { width: 0, height: 0 })).toBe(false)
    expect(readsAsLines('grouped', short)).toBe(false)
    expect(readsAsLines('list', { width: 300, height: 900 })).toBe(true)
})

describe('operating turns', () => {
    const lay = recorded('lay', 'LayTile', { playerId: 'alex' })
    const buy = recorded('buy', 'BuyShares', { playerId: 'blake' })
    const run = recorded('run', 'RunTrains', { playerId: 'blake' })
    const turns = operatingTurns([
        start('s1', 'prr'),
        lay,
        finish('f1', 'prr', 'alex'),
        buy,
        start('s2', 'nyc'),
        run
    ])

    it('credits a turn’s actions to its company, and none between turns', () => {
        const companies = turnCompanies(turns)
        expect(companies.get('lay')).toBe('prr')
        expect(companies.get('f1')).toBe('prr')
        expect(companies.get('buy')).toBeUndefined()
        expect(companies.get('run')).toBe('nyc')
    })
    it('is operated by whoever finishes it, or the controller while it is under way', () => {
        const operators = turnOperators(turns, (id) => (id === 'nyc' ? 'blake' : undefined))
        expect([...operators]).toEqual([
            ['s1', 'alex'],
            ['s2', 'blake']
        ])
    })
    it('names no one for a turn no player can be said to operate', () => {
        expect([...turnOperators(turns, () => undefined)]).toEqual([['s1', 'alex']])
    })
})

describe('a line', () => {
    const text = 'Laid tile 9'
    it('has the operating company as its subject for an action of its turn', () => {
        const lay = Object.assign(recorded('lay', 'LayTile', { playerId: 'alex' }), {
            companyId: 'prr'
        })
        expect(historyLine(names, lay, { text }, 'prr', [])).toMatchObject({
            companyId: 'prr',
            company: 'PRR',
            actor: undefined,
            text,
            previews: true
        })
    })
    it('has the player otherwise, with the viewer as You', () => {
        const pass = recorded('pass', 'FinishStockTurn', { playerId: 'alex' })
        const own = recorded('own', 'FinishStockTurn', { playerId: 'blake' })
        const described = { text: 'Passed' }
        expect(historyLine(names, pass, described, undefined, [])).toMatchObject({
            actor: 'Alex',
            color: 'alex-color',
            company: undefined
        })
        expect(historyLine(names, own, described, undefined, [])?.actor).toBe('You')
    })
    it('is left out for a routine action, one with nothing to say, or a bare round start', () => {
        const action = recorded('a', 'Anything')
        expect(historyLine(names, action, { text, routine: true }, undefined, [])).toBeUndefined()
        expect(historyLine(names, action, { text: '' }, undefined, [])).toBeUndefined()
        const round = recorded('round', 'StartOperatingRound', { source: ActionSource.System })
        expect(historyLine(names, round, { text }, undefined, [])).toBeUndefined()
    })
    it('is left out for a system action nothing describes, but not for a player’s', () => {
        const described = { text: 'Start Merger Round' }
        const started = recorded('m', 'StartMergerRound', { source: ActionSource.System })
        expect(historyLine(names, started, described, undefined, [])).toBeUndefined()
        const chosen = recorded('c', 'Choose', { playerId: 'alex' })
        expect(historyLine(names, chosen, { text: 'Choose' }, undefined, [])).toBeDefined()
    })
    it('says everything an action did, and calls out what it did to the whole table', () => {
        const settled = recorded('s', 'SettleBoxes', { source: ActionSource.System })
        const description = {
            text: 'Settled the bidding boxes',
            detail: 'In order',
            detailLines: ['Alex bought M5 for £120', 'P3 passed to Blake'],
            certificateLimit: { from: 20, to: 16 },
            callouts: [{ title: 'Earthquake' }]
        }
        const line = historyLine(names, settled, description, undefined, [], {})
        expect(line?.details).toEqual(['In order', ...description.detailLines])
        expect(line?.callouts.map(({ kind }) => kind)).toEqual([
            'certificate-limit',
            'title-event',
            'bank-broken'
        ])
        expect(
            historyLine(names, settled, { text: '', detailLines: ['One'] }, undefined, [])?.details
        ).toEqual(['One'])
    })
    it('names a train with the rolling stock it ran with', () => {
        const run = recorded('run', 'RunTrains', { playerId: 'alex' })
        const description = {
            text: 'Ran',
            trainDefinitionIds: ['3', '4'],
            trainAttachments: [[], ['pullman']]
        }
        expect(historyLine(names, run, description, 'prr', [])?.trains).toEqual([
            '3-train',
            '4-train with pullman-train'
        ])
    })
    it('names the trains it describes', () => {
        const buy = recorded('buy', 'BuyTrain', { playerId: 'alex' })
        const described = { text: 'Bought', trainDefinitionIds: ['3', '3'] }
        expect(historyLine(names, buy, described, undefined, [])?.trains).toEqual([
            '3-train',
            '3-train'
        ])
    })
    it('starts a company’s turn with who operates it', () => {
        expect(operatingTurnLine(names, start('s', 'prr'), 'blake')).toMatchObject({
            company: 'PRR',
            text: 'Started operating',
            operator: { id: 'blake', name: 'You', color: 'blake-color' }
        })
        expect(operatingTurnLine(names, start('s', 'prr'), undefined).operator).toBeUndefined()
    })
})

describe('sections', () => {
    const line = (at: number, time?: number): HistoryLine => ({
        id: `line-${at}`,
        action: recorded(`line-${at}`, 'Anything'),
        previews: false,
        index: at,
        time: time === undefined ? undefined : new Date(time),
        text: `${at}`,
        trains: [],
        details: [],
        callouts: []
    })
    const message = (id: string, time: number): GameChatMessage => ({
        id,
        playerId: 'alex',
        timestamp: new Date(time),
        text: id
    })
    const read = (sections: ReturnType<typeof historySections>) =>
        sections.map(({ rows }) => rows.map((row) => row.line?.id ?? row.message?.id))
    const rounds = [{ startActionIndex: 0 }, { startActionIndex: 2 }]

    it('run each round’s lines to the start of the next', () => {
        const lines = [line(0), line(1), line(2), line(5)]
        expect(read(historySections(rounds, lines))).toEqual([
            ['line-0', 'line-1'],
            ['line-2', 'line-5']
        ])
    })
    it('keep a round with no lines, and hold chat with no rounds', () => {
        expect(read(historySections(rounds, [line(3)]))).toEqual([[], ['line-3']])
        expect(read(historySections([], [], [message('hi', 1)]))).toEqual([['hi']])
    })
    it('put chat before the first line after it, in the round it was sent in', () => {
        const lines = [line(0, 10), line(1, 20), line(2, 30)]
        const chat = [message('before', 5), message('between', 25), message('after', 40)]
        expect(read(historySections(rounds, lines, chat))).toEqual([
            ['before', 'line-0', 'line-1', 'between'],
            ['line-2', 'after']
        ])
    })
    it('reverse whole for newest first, without changing the originals', () => {
        const sections = historySections(rounds, [line(0), line(1), line(2)])
        expect(read(newestSectionsFirst(sections))).toEqual([['line-2'], ['line-1', 'line-0']])
        expect(read(sections)).toEqual([['line-0', 'line-1'], ['line-2']])
    })
})

it('keeps the holders of rusted trains on the phase change’s line', () => {
    const rustedTrains = [
        { definitionId: '4', holders: [{ companyId: 'prr', name: 'PRR', count: 2 }] }
    ]
    const phase = recorded('phase', 'AdvancePhase', { source: ActionSource.System })
    expect(
        historyLine(names, phase, { text: 'Phase 7', rustedTrains }, undefined, [])
    ).toMatchObject({ text: 'Phase 7', rustedTrains })
})

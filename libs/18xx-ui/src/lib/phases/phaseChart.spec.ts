import { expect, it } from 'vitest'
import { PhaseTable, TrainDepot, type Train } from '@tabletop/18xx'
import {
    certificateRemaining,
    createPhaseChart,
    currentDepotCertificates,
    marketCertificates,
    phaseLabel,
    phaseName,
    trainRosterRows
} from './phaseChart.js'

const distance = (maximum: number) => ({ measure: 'revenue-centers' as const, maximum })

it('lists every face of paired certificates by price with one shared supply identity', () => {
    const depot = new TrainDepot({
        id: 'paired',
        trains: [
            {
                id: '4',
                name: '4',
                price: 180,
                distance: { measure: 'revenue-centers', maximum: 4 }
            },
            {
                id: '3/5',
                name: '3/5',
                price: 160,
                distance: { measure: 'revenue-centers', maximum: 5 }
            }
        ],
        supply: [{ definitionId: '4', variantDefinitionIds: ['3/5'], count: 4 }]
    })
    const phases = new PhaseTable(
        [{ id: 'II', startedBy: [], tileColors: ['yellow'], operatingRounds: 2, trainLimit: 4 }],
        depot
    )
    const chart = createPhaseChart({ phases, depot })
    expect(chart.trains.map(({ id, price, supplyId }) => ({ id, price, supplyId }))).toEqual([
        { id: '3/5', price: 160, supplyId: '4' },
        { id: '4', price: 180, supplyId: '4' }
    ])
})

it('counts a paired certificate once, cheaper face first, and other trains separately', () => {
    const depot = new TrainDepot({
        id: 'paired',
        trains: [
            { id: '4', name: '4', price: 180, distance: distance(4) },
            { id: '3/5', name: '3/5', price: 160, distance: distance(5) },
            { id: '6', name: '6', price: 300, distance: distance(6) },
            { id: 'D', name: 'D', price: 900, distance: distance(99) },
            { id: '8', name: '8', price: 800, distance: distance(8) }
        ],
        supply: [
            { definitionId: '4', variantDefinitionIds: ['3/5'], count: 4 },
            { definitionId: '6', count: 1 },
            { definitionId: '8', count: 2 },
            { definitionId: 'D', count: 'unlimited' }
        ]
    })
    const inventory = depot.createInventory()
    inventory.trains = inventory.trains.filter((train) => train.definitionId !== '6')
    expect(
        currentDepotCertificates({
            depot,
            inventory,
            availableDefinitionIds: ['4', '3/5', '6', '8', 'D']
        })
    ).toEqual([
        { definitionIds: ['3/5', '4'], remaining: 4 },
        { definitionIds: ['8'], remaining: 2 },
        { definitionIds: ['D'], remaining: 'unlimited' }
    ])
})

it('counts discarded trains in the open market by certificate, in supply order', () => {
    const depot = new TrainDepot({
        id: 'paired',
        trains: [
            { id: '2', name: '2', price: 80, distance: distance(2) },
            { id: '4', name: '4', price: 180, distance: distance(4) },
            { id: '3/5', name: '3/5', price: 160, distance: distance(5) },
            { id: '6', name: '6', price: 300, distance: distance(6) }
        ],
        supply: [
            { definitionId: '2', count: 3 },
            { definitionId: '4', variantDefinitionIds: ['3/5'], count: 3 },
            { definitionId: '6', count: 2 }
        ]
    })
    const owner = { kind: 'company' as const, companyId: 'A' }
    const trains: Train[] = [
        { id: '2/1', definitionId: '2', status: 'market' },
        { id: '2/2', definitionId: '2', status: 'market' },
        { id: '4/4', definitionId: '3/5', status: 'market' },
        { id: '4/5', definitionId: '4', status: 'owned', owner },
        { id: '4/6', definitionId: '4', status: 'depot' },
        { id: '6/7', definitionId: '6', status: 'depot' }
    ]
    const inventory = { trains, nextTrainNumber: 8 }
    expect(marketCertificates({ depot, inventory })).toEqual([
        { definitionIds: ['2'], remaining: 2 },
        { definitionIds: ['3/5', '4'], remaining: 1 }
    ])
})

it('has no open-market certificates while nothing has been discarded', () => {
    const depot = new TrainDepot({
        id: 'plain',
        trains: [{ id: '2', name: '2', price: 80, distance: distance(2) }],
        supply: [{ definitionId: '2', count: 2 }]
    })
    expect(marketCertificates({ depot, inventory: depot.createInventory() })).toEqual([])
})

it('finds the count of the certificate a train face belongs to', () => {
    const certificates = [{ definitionIds: ['3/5', '4'], remaining: 2 }]
    expect(certificateRemaining(certificates, '4')).toBe(2)
    expect(certificateRemaining(certificates, '3/5')).toBe(2)
    expect(certificateRemaining(certificates, '6')).toBe(0)
})

const rosterTrain = (id: string, supplyId: string, price: number, rustPhaseId?: string) => ({
    id,
    name: id,
    price,
    supplyId,
    rustTrainIds: [],
    rustPhaseId
})
const rowSpans = (trains: ReturnType<typeof rosterTrain>[]) =>
    trainRosterRows(trains).map(({ faces, remainingRowSpan, rustRowSpan }) => [
        faces.map((face) => face.id),
        remainingRowSpan,
        rustRowSpan
    ])

it('spans one remaining and one rust cell across faces that rust together', () => {
    expect(
        rowSpans([
            rosterTrain('2', '2', 75, 'III'),
            rosterTrain('2+1', '2', 100, 'III'),
            rosterTrain('7+3', '7+3', 1000)
        ])
    ).toEqual([
        [['2'], 2, 2],
        [['2+1'], 0, 0],
        [['7+3'], 1, 1]
    ])
})

it('lists the faces of a certificate that cost the same and rust together on one row', () => {
    expect(
        rowSpans([
            rosterTrain('2E', 'A', 100, 'C'),
            rosterTrain('2L', 'A', 100, 'C'),
            rosterTrain('1F', 'A', 100, 'C'),
            rosterTrain('2/3E', 'B', 200, 'E'),
            rosterTrain('2/3L', 'B', 200, 'E'),
            rosterTrain('2+2', 'B', 140, 'E'),
            rosterTrain('100', 'other', 100, 'C')
        ])
    ).toEqual([
        [['2E', '2L', '1F'], 1, 1],
        [['2/3E', '2/3L'], 2, 2],
        [['2+2'], 0, 0],
        [['100'], 1, 1]
    ])
})

it('keeps a rust cell per face when the faces of a certificate rust differently', () => {
    expect(
        rowSpans([rosterTrain('3/5', '4', 160, 'III'), rosterTrain('4', '4', 160, 'IV')])
    ).toEqual([
        [['3/5'], 2, 1],
        [['4'], 0, 1]
    ])
})

it('keeps a rust cell per face when only the notes of a certificate differ', () => {
    const [cheaper, dearer] = [
        rosterTrain('3/5', '4', 160, 'III'),
        rosterTrain('4', '4', 160, 'III')
    ]
    expect(
        trainRosterRows([{ ...cheaper, rustNote: 'Runs once more.' }, dearer]).map(
            ({ rustRowSpan }) => rustRowSpan
        )
    ).toEqual([1, 1])
})

const depot = new TrainDepot({
    id: 'chart',
    trains: [
        { id: '2', name: '2', price: 80, distance: distance(2), rustsOn: '4' },
        { id: '4', name: '4', price: 300, distance: distance(4), rustsOn: '8' },
        { id: '8', name: '8', price: 800, distance: distance(8) },
        { id: 'D', name: 'D', price: 1100, distance: distance(99) }
    ],
    supply: [
        { definitionId: '2', count: 2 },
        { definitionId: '4', count: 2 },
        { definitionId: '8', count: 2 },
        { definitionId: 'D', count: 'unlimited' }
    ]
})
const phase = (id: string, startedBy: string[]) => ({
    id,
    startedBy,
    tileColors: ['yellow'],
    operatingRounds: 1,
    trainLimit: 4
})
const phases = new PhaseTable(
    [phase('2', []), phase('4', ['4']), phase('8', ['8']), phase('D', ['D'])],
    depot
)

it('names the trains that start the phase a train rusts in as the trains that rust it', () => {
    const paired = new TrainDepot({
        id: 'paired',
        trains: [
            { id: '2', name: '2', price: 80, distance: distance(2), rustsOn: '4' },
            { id: '4', name: '4', price: 180, distance: distance(4) },
            { id: '3/5', name: '3/5', price: 160, distance: distance(5) }
        ],
        supply: [
            { definitionId: '2', count: 2 },
            { definitionId: '4', variantDefinitionIds: ['3/5'], count: 2 }
        ]
    })
    const chart = createPhaseChart({
        phases: new PhaseTable([phase('I', []), phase('II', ['4', '3/5'])], paired),
        depot: paired
    })
    expect(
        chart.trains.map(({ id, rustPhaseId, rustTrainIds }) => [id, rustPhaseId, rustTrainIds])
    ).toEqual([
        ['2', 'II', ['4', '3/5']],
        ['3/5', undefined, []],
        ['4', undefined, []]
    ])
})

it('leaves out a variant’s phases and trains and keeps its permanent trains', () => {
    const chart = createPhaseChart({
        phases,
        depot,
        omittedPhaseIds: ['8'],
        omittedTrainIds: ['8'],
        permanentTrainIds: ['2'],
        rustPhases: { '4': 'D' }
    })
    expect(chart.phases.map((entry) => entry.id)).toEqual(['2', '4', 'D'])
    expect(chart.trains.map((train) => [train.id, train.rustPhaseId])).toEqual([
        ['2', undefined],
        ['4', 'D'],
        ['D', undefined]
    ])
})

it('lists the upgrades a title gives its trains on their roster rows', () => {
    const chart = createPhaseChart({
        phases,
        depot,
        trainUpgrades: (trainId) => (trainId === '4' ? [{ definitionId: '8', price: 650 }] : [])
    })
    expect(chart.trains.map((train) => [train.id, train.upgrades])).toEqual([
        ['2', []],
        ['4', [{ definitionId: '8', price: 650 }]],
        ['8', []],
        ['D', []]
    ])
})

it('keeps faces with different upgrades on their own rows', () => {
    const [cheaper, dearer] = [
        rosterTrain('3/5', '4', 160, 'III'),
        rosterTrain('4', '4', 160, 'III')
    ]
    expect(
        trainRosterRows([{ ...cheaper, upgrades: [{ definitionId: '5', price: 200 }] }, dearer])
            .length
    ).toBe(2)
})

it('names a phase that shares its name by the event that starts it', () => {
    const chart = {
        phases: [
            { id: 'green', name: 'Green', tileColors: [], operatingRounds: 2, trainLimit: '2' },
            {
                id: 'treaty',
                name: 'Green',
                event: 'Treaty of Boston',
                tileColors: [],
                operatingRounds: 2,
                trainLimit: '2'
            }
        ]
    }
    expect(phaseName(chart, 'treaty')).toBe('Green — Treaty of Boston')
    expect(phaseLabel(chart, ['treaty'])).toBe('Green phase — Treaty of Boston')
    expect(phaseLabel(chart, ['green', 'treaty'])).toBe('Green phase — Treaty of Boston')
    expect(phaseLabel({ phases: [] }, ['3', '4'])).toBe('Phase 3 → 4')
})

it('gives both train limits, majors first, in the phases where minors have their own', () => {
    const depot = new TrainDepot({
        id: 'minors',
        trains: [{ id: '2', name: '2', price: 100, distance: distance(2) }],
        supply: [{ definitionId: '2', count: 1 }]
    })
    const phase = { startedBy: [], tileColors: ['yellow'], operatingRounds: 2 }
    const phases = new PhaseTable(
        [
            { ...phase, id: 'I', trainLimit: 2 },
            { ...phase, id: 'II', trainLimit: 4 },
            { ...phase, id: 'III', trainLimit: 3 }
        ],
        depot
    )
    const shown = (chart: ReturnType<typeof createPhaseChart>) =>
        chart.phases.map(({ trainLimit, notes }) => [trainLimit, notes])
    const phaseNotes = { II: 'Majors may start.' }
    const trainLimits = { I: { minor: 2 }, II: { minor: 2, major: 4 }, III: { major: 3 } }

    expect(shown(createPhaseChart({ phases, depot, phaseNotes, trainLimits }))).toEqual([
        ['2', 'Train limit: minors 2.'],
        ['4/2', 'Train limit: majors 4, minors 2. Majors may start.'],
        ['3', 'Train limit: majors 3.']
    ])
    expect(shown(createPhaseChart({ phases, depot, phaseNotes }))).toEqual([
        ['2', undefined],
        ['4', 'Majors may start.'],
        ['3', undefined]
    ])
    expect(() => createPhaseChart({ phases, depot, trainLimits: { I: { minor: 2 } } })).toThrow(
        'Phase II has train limits'
    )
})

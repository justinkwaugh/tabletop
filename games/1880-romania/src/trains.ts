import { PhaseTable, TrainDepot, type TrainDistance } from '@tabletop/18xx'
import { VariantIdsRomania, VariantSetupsRomania } from './variants.js'

const stops = (maximum: number): TrainDistance => ({ measure: 'revenue-centers', maximum })
/**
 * An n+n train: n cities or off-board connections and n more towns or harbors, towns standing in
 * for cities (§VII.3.5.1).
 */
const plus = (large: number): TrainDistance => ({
    measure: 'revenue-centers',
    maximum: large,
    extraTowns: large
})
/** An express train visits any number of stops, counting the best few (§VII.3.5.1). */
const express: TrainDistance = { measure: 'revenue-centers', maximum: 'unlimited' }
/** The stops an express train counts, one of them its company's station (§VII.3.5.1). */
export const PayingStopLimitsRomania: Readonly<Record<string, number>> = { '6E': 6, '8E': 8 }

/** The restored 2-trains on the back of the 2-train cards (§VII.3.5.1). */
export const RestoredTwoId = '2R'
/** REMAR's +1 tender, rolling stock that never runs alone (§II.3.1 P5). */
export const TenderId = 'tender'
/** The tender's one physical piece. */
export const TenderTrainId = 'P5:tender'

/** The trains (§II.4, §VII.3.8); restored 2-trains go on sale from phase C2. */
export const TrainDepotRomania = new TrainDepot({
    id: '1880-romania',
    trains: [
        { id: '2', name: '2', price: 100, distance: stops(2), rustsOn: '4' },
        { id: '2+2', name: '2+2', price: 180, distance: plus(2), rustsOn: '4+4' },
        { id: '3', name: '3', price: 180, distance: stops(3), rustsOn: '6' },
        { id: '3+3', name: '3+3', price: 300, distance: plus(3), rustsOn: '6E' },
        { id: '4', name: '4', price: 300, distance: stops(4), rustsOn: '8' },
        { id: '4+4', name: '4+4', price: 600, distance: plus(4) },
        { id: '6', name: '6', price: 600, distance: stops(6) },
        { id: '6E', name: '6E', price: 700, distance: express },
        { id: '8', name: '8', price: 800, distance: stops(8) },
        { id: '8E', name: '8E', price: 900, distance: express },
        { id: RestoredTwoId, name: '2R', price: 250, distance: stops(2) },
        {
            id: TenderId,
            name: '+1',
            price: 0,
            distance: stops(1),
            attachment: true
        }
    ],
    supply: [
        { definitionId: '2', count: 10 },
        { definitionId: '2+2', count: 5 },
        { definitionId: '3', count: 5 },
        { definitionId: '3+3', count: 5 },
        { definitionId: '4', count: 5 },
        { definitionId: '4+4', count: 5 },
        { definitionId: '6', count: 3 },
        { definitionId: '6E', count: 2 },
        { definitionId: '8', count: 2 },
        { definitionId: '8E', count: 'unlimited' },
        { definitionId: RestoredTwoId, count: 10 }
    ],
    // Each variant's bank holds fewer trains (§XI).
    supplyVariants: Object.fromEntries(
        VariantIdsRomania.map((id) => [id, VariantSetupsRomania[id].trains ?? {}])
    ),
    assignedTrains: [{ id: TenderTrainId, definitionId: TenderId }]
})

/** The phase the first 3+3-train starts: the Communist phase (§VII.3.11, §VIII.4). */
export const CommunistPhaseId = 'B2'
/** The phase the first 4+4-train starts, ending the Communist phase (§VII.3.11). */
export const ReopeningPhaseId = 'C2'

const yellow = ['yellow']
const green = ['yellow', 'green']
const brown = ['yellow', 'green', 'brown']
const gray = ['yellow', 'green', 'brown', 'gray']
/**
 * The phases (§VII.3.11), lettered A to D for the building rights and off-board values. Phase D4
 * changes nothing.
 */
export const PhasesRomania = new PhaseTable(
    [
        { id: 'A1', startedBy: [], tileColors: yellow, operatingRounds: 1, trainLimit: 4 },
        { id: 'A2', startedBy: ['2+2'], tileColors: yellow, operatingRounds: 1, trainLimit: 4 },
        { id: 'B1', startedBy: ['3'], tileColors: green, operatingRounds: 1, trainLimit: 4 },
        { id: 'B2', startedBy: ['3+3'], tileColors: green, operatingRounds: 1, trainLimit: 3 },
        { id: 'C1', startedBy: ['4'], tileColors: brown, operatingRounds: 1, trainLimit: 3 },
        { id: 'C2', startedBy: ['4+4'], tileColors: brown, operatingRounds: 1, trainLimit: 3 },
        { id: 'D1', startedBy: ['6'], tileColors: gray, operatingRounds: 1, trainLimit: 2 },
        { id: 'D2', startedBy: ['6E'], tileColors: gray, operatingRounds: 1, trainLimit: 2 },
        { id: 'D3', startedBy: ['8'], tileColors: gray, operatingRounds: 1, trainLimit: 2 },
        { id: 'D4', startedBy: ['8E'], tileColors: gray, operatingRounds: 1, trainLimit: 2 }
    ],
    TrainDepotRomania
)

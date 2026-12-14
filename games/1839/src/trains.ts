import { PhaseTable, TrainDepot, revenueStagesByPhase, type TrainDefinition } from '@tabletop/18xx'

/** Majors' and locals' purple trains (§16.3.2). */
export const MajorTrainId1839 = 'M7'
export const LocalTrainId1839 = 'L2+'

/** An N train calls at N cities and towns, an N+1 at one town more (§16.3.1). */
function stops(maximum: number, extraTowns?: number): TrainDefinition['distance'] {
    return { measure: 'revenue-centers', maximum, ...(extraTowns ? { extraTowns } : {}) }
}
/** An N+ train calls at N cities and any towns (§16.3.1.2). */
function cities(maximum: number): TrainDefinition['distance'] {
    return { measure: 'cities-and-offboards', maximum }
}
/** A P train calls at one off-board at most (§16.3.2.4). */
function oneOffboard(distance: TrainDefinition['distance']): TrainDefinition['distance'] {
    return { ...distance, offboardLimit: 1 }
}

type Rank = { name: string; price: number; count: number; distance: TrainDefinition['distance'] }
type RankId = keyof typeof Ranks

/** The ranks before purple, each starting the phase of its color (Table 4.1). */
const Ranks = {
    'light-yellow': { name: '2', price: 80, count: 5, distance: stops(2) },
    'dark-yellow': { name: '2+1', price: 120, count: 4, distance: stops(2, 1) },
    'light-green': { name: '3', price: 140, count: 5, distance: stops(3) },
    'dark-green': { name: '3+', price: 180, count: 3, distance: cities(3) },
    blue: { name: '4+', price: 240, count: 4, distance: cities(4) },
    'light-brown': { name: 'R5', price: 320, count: 4, distance: stops(5) },
    'medium-brown': { name: 'R4+1', price: 340, count: 2, distance: stops(4, 1) },
    'dark-brown': { name: 'R4', price: 400, count: 2, distance: stops(4) },
    'light-red': { name: 'PR2+', price: 240, count: 3, distance: oneOffboard(cities(2)) },
    'dark-red': { name: 'PR3+1', price: 300, count: 2, distance: oneOffboard(stops(3, 1)) },
    gray: { name: '4', price: 460, count: 5, distance: stops(4) }
} as const satisfies Record<string, Rank>

/** The rank whose first train rusts each rank; both reds rust at purple (Table 4.1). */
const RustedBy: Readonly<Partial<Record<RankId, RankId | 'purple'>>> = {
    'light-yellow': 'dark-green',
    'dark-yellow': 'blue',
    'light-green': 'light-brown',
    'dark-green': 'medium-brown',
    blue: 'dark-brown',
    'light-brown': 'light-red',
    'medium-brown': 'dark-red',
    'dark-brown': 'gray',
    'light-red': 'purple',
    'dark-red': 'purple'
}

function isRankId(id: string): id is RankId {
    return id in Ranks
}
const RankIds = Object.keys(Ranks).filter(isRankId)

/** Phase ids are the train colors; the trains that start each phase share its id's name. */
export const PhaseIds1839 = [...RankIds, 'purple'] as const
export type PhaseId1839 = (typeof PhaseIds1839)[number]

const R4Id: string = Ranks['dark-brown'].name

/** The train Diepenbrock en Reigers te Ulft turns into (§14.2.3.2.2). */
export const DiepenbrockTrain1839 = { id: 'diepenbrock', definitionId: R4Id } as const

/** Two- and three-player games leave out a blue and a gray train (§4). */
export const SmallSupplyId1839 = 'small'

export const TrainDepot1839 = new TrainDepot({
    id: '1839',
    trains: [
        ...RankIds.map((rank): TrainDefinition => {
            const { name, price, distance } = Ranks[rank]
            const rusting = RustedBy[rank]
            const rustsOn =
                rusting === undefined
                    ? undefined
                    : rusting === 'purple'
                      ? MajorTrainId1839
                      : Ranks[rusting].name
            return { id: name, name, price, distance, ...(rustsOn ? { rustsOn } : {}) }
        }),
        { id: MajorTrainId1839, name: 'M7', price: 760, distance: stops(7) },
        {
            id: LocalTrainId1839,
            name: 'L2+',
            price: 480,
            distance: cities(2),
            trainsPerCertificate: 2
        }
    ],
    supply: [
        ...RankIds.map((rank) => ({ definitionId: Ranks[rank].name, count: Ranks[rank].count })),
        {
            definitionId: MajorTrainId1839,
            variantDefinitionIds: [LocalTrainId1839],
            count: 'unlimited' as const
        }
    ],
    supplyVariants: {
        [SmallSupplyId1839]: {
            [Ranks.blue.name]: Ranks.blue.count - 1,
            [Ranks.gray.name]: Ranks.gray.count - 1
        }
    },
    assignedTrains: [{ ...DiepenbrockTrain1839 }]
})

const Yellow = ['yellow']
const Green = [...Yellow, 'green']
const Brown = [...Green, 'brown']
const Gray = [...Brown, 'gray']

const TileColors: Readonly<Record<PhaseId1839, readonly string[]>> = {
    'light-yellow': Yellow,
    'dark-yellow': Yellow,
    'light-green': Green,
    'dark-green': Green,
    blue: Green,
    'light-brown': Brown,
    'medium-brown': Brown,
    'dark-brown': Brown,
    'light-red': Brown,
    'dark-red': Brown,
    gray: Gray,
    purple: Gray
}
const OperatingRounds: Readonly<Record<PhaseId1839, number>> = {
    'light-yellow': 1,
    'dark-yellow': 1,
    'light-green': 2,
    'dark-green': 2,
    blue: 2,
    'light-brown': 2,
    'medium-brown': 2,
    'dark-brown': 2,
    'light-red': 3,
    'dark-red': 3,
    gray: 3,
    purple: 3
}

/** A company never owns more than three trains (§8.3.5). */
export const TrainLimit1839 = 3

export const Phases1839 = new PhaseTable(
    PhaseIds1839.map((id, index) => ({
        id,
        startedBy:
            index === 0
                ? []
                : isRankId(id)
                  ? [Ranks[id].name]
                  : [MajorTrainId1839, LocalTrainId1839],
        tileColors: [...TileColors[id]],
        operatingRounds: OperatingRounds[id],
        trainLimit: TrainLimit1839
    })),
    TrainDepot1839
)

export function phaseAtLeast(state: { phaseId: string }, phaseId: PhaseId1839): boolean {
    return Phases1839.isAtLeast(state.phaseId, phaseId)
}

/** R trains run once before they rust, and count what other trains count (§16.3.2.5). */
export const RTrainIds1839: readonly string[] = RankIds.map(
    (rank): string => Ranks[rank].name
).filter((name) => name.includes('R'))
export function isRTrain(definitionId: string): boolean {
    return RTrainIds1839.includes(definitionId)
}
/** An R train that has yet to run a route, which outlasts its rusting until it does (§16.3.2.5). */
export function rTrainYetToRun(
    state: { ranTrainIds: readonly string[] },
    train: { id: string; definitionId: string }
): boolean {
    return isRTrain(train.definitionId) && !state.ranTrainIds.includes(train.id)
}

/** Off-boards pay their second value from light brown and their third from gray (§17). */
export const revenueStage1839 = revenueStagesByPhase(Phases1839, 'yellow', [
    ['brown', 'light-brown'],
    ['gray', 'gray']
])

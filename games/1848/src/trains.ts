import { PhaseTable, TrainDepot, type TrainDefinition } from '@tabletop/18xx'

export const GhanTrainId1848 = '2E'
/** A 2E bought with the Ghan private's £100 discount (§4.5). */
export const DiscountedGhanTrainId1848 = '2E-P4'
export const GhanTrainIds1848: readonly string[] = [GhanTrainId1848, DiscountedGhanTrainId1848]
export const DieselId1848 = 'D'

/**
 * A standard train counts its large stations, off-boards, large harbour and gauge changes; its
 * plus side may cross one gauge change more (§8.2.2, §8.2.3).
 */
function standard(range: number, price: number, plusPrice: number, rustsOn?: string) {
    const distance = { measure: 'cities-and-offboards', maximum: range } as const
    const rusting = rustsOn ? { rustsOn } : {}
    return [
        { id: `${range}`, name: `${range}`, price, distance, ...rusting },
        {
            id: `${range}+`,
            name: `${range}+`,
            price: plusPrice,
            distance: { ...distance, extraCrossings: 1 },
            ...rusting
        }
    ] satisfies TrainDefinition[]
}

/** The Ghan counts its own station and Alice Springs, whatever it passes (§8.2.5). */
const GhanDistance = { measure: 'cities-and-offboards', maximum: 2, endsOnly: true } as const

export const TrainDepot1848 = new TrainDepot({
    id: '1848',
    trains: [
        ...standard(2, 100, 120, '4'),
        ...standard(3, 200, 230, '6'),
        ...standard(4, 300, 340, '8'),
        ...standard(5, 500, 550),
        ...standard(6, 600, 660),
        {
            id: '8',
            name: '8',
            price: 800,
            distance: { measure: 'cities-and-offboards', maximum: 8 }
        },
        {
            id: DieselId1848,
            name: 'D',
            price: 1100,
            distance: { measure: 'cities-and-offboards', maximum: 'unlimited' }
        },
        {
            id: GhanTrainId1848,
            name: '2E',
            price: 200,
            distance: GhanDistance
        },
        {
            id: DiscountedGhanTrainId1848,
            name: '2E',
            price: 100,
            distance: GhanDistance
        }
    ],
    supply: [
        { definitionId: '2', variantDefinitionIds: ['2+'], count: 6 },
        { definitionId: '3', variantDefinitionIds: ['3+'], count: 5 },
        { definitionId: '4', variantDefinitionIds: ['4+'], count: 4 },
        { definitionId: '5', variantDefinitionIds: ['5+'], count: 3 },
        { definitionId: '6', variantDefinitionIds: ['6+'], count: 2 },
        { definitionId: '8', variantDefinitionIds: [DieselId1848], count: 'unlimited' },
        {
            definitionId: GhanTrainId1848,
            variantDefinitionIds: [DiscountedGhanTrainId1848],
            count: 'unlimited'
        }
    ]
})

const yellow = ['yellow']
const green = ['yellow', 'green']
const brown = ['yellow', 'green', 'brown']
const gray = ['yellow', 'green', 'brown', 'gray']

/** The phase track (§9): the starting phase and the 2/2+ phase are alike. */
export const Phases1848 = new PhaseTable(
    [
        { id: '2', startedBy: [], tileColors: yellow, operatingRounds: 1, trainLimit: 4 },
        { id: '3', startedBy: ['3', '3+'], tileColors: green, operatingRounds: 2, trainLimit: 4 },
        { id: '4', startedBy: ['4', '4+'], tileColors: green, operatingRounds: 2, trainLimit: 3 },
        { id: '5', startedBy: ['5', '5+'], tileColors: brown, operatingRounds: 3, trainLimit: 2 },
        { id: '6', startedBy: ['6', '6+'], tileColors: brown, operatingRounds: 3, trainLimit: 2 },
        {
            id: '8',
            startedBy: ['8', DieselId1848],
            tileColors: gray,
            operatingRounds: 3,
            trainLimit: 2
        }
    ],
    TrainDepot1848
)

export function isGhanTrain(definitionId: string): boolean {
    return GhanTrainIds1848.includes(definitionId)
}

/** The colour phase whose values off-boards and harbours pay (§10.3.1). */
export function revenueStage1848(phaseId: string): readonly string[] {
    return Phases1848.phase(phaseId).tileColors
}

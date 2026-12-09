import * as Type from 'typebox'
import { Owner, type FinancialState, sameOwner } from '../finance/finance.js'
import { assert } from '@tabletop/common'
import type { StretchGauge } from '../tiles/trackGauge.js'
const Id = Type.String({ minLength: 1 })
export const TrainDistance = Type.Object(
    {
        measure: Type.Union([
            Type.Literal('hex-edges'),
            Type.Literal('revenue-centers'),
            Type.Literal('cities-and-offboards')
        ]),
        maximum: Type.Union([Type.Integer({ minimum: 1 }), Type.Literal('unlimited')]),
        /** Towns a revenue-centre train may visit beyond its maximum, such as a 5+1's one. */
        extraTowns: Type.Optional(Type.Integer({ minimum: 1 })),
        /**
         * Counted hex sides a train may cross beyond its maximum, as an 1848 plus train's one
         * gauge change (§8.2.3); see `RouteRules.countedCrossings`.
         */
        extraCrossings: Type.Optional(Type.Integer({ minimum: 1 })),
        /**
         * What a hex-edge train counts for each hex side it crosses on standard or narrow track,
         * where the two differ; track that is dual from one stop to the next counts the lesser.
         * Without them every hex side counts one.
         */
        gaugeWeights: Type.Optional(
            Type.Object(
                {
                    standard: Type.Integer({ minimum: 1 }),
                    narrow: Type.Integer({ minimum: 1 })
                },
                { additionalProperties: false }
            )
        ),
        /** It never runs on narrow-gauge track, though on dual track, as 1849's E train (§14.3). */
        standardGaugeOnly: Type.Optional(Type.Literal(true)),
        /**
         * It runs from a station of its company and may run there alone, on no track at all; no
         * two such trains of a company run from the same station, as 1822's L trains (§5.5.3).
         */
        stationRun: Type.Optional(Type.Literal(true)),
        /**
         * It calls only at the two ends of its route, passing every stop between them uncounted
         * and unpaid, as 1848's 2E (§8.2.5); `RouteRules.endsRoutes` says where those may be.
         */
        endsOnly: Type.Optional(Type.Literal(true)),
        /** The off-boards its route may include, as 1839's P trains run to one (§16.3.2.4). */
        offboardLimit: Type.Optional(Type.Literal(1))
    },
    { additionalProperties: false }
)
export type TrainDistance = Type.Static<typeof TrainDistance>

/**
 * What each hex edge of a stretch of the gauge costs a hex train: its weight for that gauge, or
 * for track dual from stop to stop the lesser, as the train may run it on either; one without
 * weights.
 */
export function stretchWeight(distance: TrainDistance, gauge: StretchGauge): number {
    const weights = distance.gaugeWeights
    if (!weights) return 1
    return gauge === 'either' ? Math.min(weights.standard, weights.narrow) : weights[gauge]
}
export const TrainDefinition = Type.Object(
    {
        id: Id,
        name: Id,
        price: Type.Integer({ minimum: 0 }),
        distance: TrainDistance,
        rustsOn: Type.Optional(Id),
        /** Its route may use track that other trains' routes use, as 1822's E trains (§5.5.11). */
        sharesTrack: Type.Optional(Type.Literal(true)),
        /**
         * Rolling stock that never runs by itself: a run attaches it to one of its company's
         * trains, which then runs as the title says, as 1822's Pullman carriages (§5.5.6).
         */
        attachment: Type.Optional(Type.Literal(true)),
        /**
         * How many trains one certificate holds, bought and sold together, as 1839's 2× trains
         * (§16.3.2.1); its price is the certificate's.
         */
        trainsPerCertificate: Type.Optional(Type.Integer({ minimum: 2 }))
    },
    { additionalProperties: false }
)
export type TrainDefinition = Type.Static<typeof TrainDefinition>
/** A certificate's printed name: its trains' name, after their count where it holds several (2×L2+). */
export function trainCertificateName(
    definition: Pick<TrainDefinition, 'name' | 'trainsPerCertificate'>
): string {
    const count = definition.trainsPerCertificate ?? 1
    return count > 1 ? `${count}×${definition.name}` : definition.name
}
/**
 * One train standing for each certificate of a list in order: a certificate of several trains is
 * its first, the rest dropped, so a holding of two 2× trains reads as one certificate.
 */
export function oneTrainPerCertificate<Item extends { definitionId: string }>(
    trains: readonly Item[],
    perCertificate: (definitionId: string) => number
): Item[] {
    const seen = new Map<string, number>()
    return trains.filter((train) => {
        const index = seen.get(train.definitionId) ?? 0
        seen.set(train.definitionId, index + 1)
        return index % perCertificate(train.definitionId) === 0
    })
}
const Identity = { id: Id, definitionId: Id }
export const Train = Type.Union([
    Type.Object({ ...Identity, status: Type.Literal('depot') }, { additionalProperties: false }),
    Type.Object({ ...Identity, status: Type.Literal('market') }, { additionalProperties: false }),
    Type.Object(
        {
            ...Identity,
            status: Type.Literal('owned'),
            owner: Owner,
            rustsAfterOperation: Type.Optional(Type.Literal(true))
        },
        { additionalProperties: false }
    )
])
export type Train = Type.Static<typeof Train>
export const TrainInventory = Type.Object(
    {
        /** The supply variant chosen at setup; absent for the depot's own supply. */
        depotId: Type.Optional(Id),
        trains: Type.Array(Train),
        nextTrainNumber: Type.Integer({ minimum: 1 })
    },
    { additionalProperties: false }
)
export type TrainInventory = Type.Static<typeof TrainInventory>
export const TrainPurchaseStep = Type.Object(
    {
        companyId: Id,
        purchasedTrainIds: Type.Array(Id, { uniqueItems: true }),
        /** Trains the company gave in exchange this turn, for titles that limit exchanges. */
        exchangedTrainIds: Type.Optional(Type.Array(Id, { uniqueItems: true })),
        /** The turn's purchase its president helped pay for, which titles may make its last. */
        funded: Type.Optional(Type.Literal(true))
    },
    { additionalProperties: false }
)
export type TrainPurchaseStep = Type.Static<typeof TrainPurchaseStep>
export const TrainFields = {
    trainInventory: TrainInventory,
    trainPurchaseStep: Type.Optional(TrainPurchaseStep)
}
export type TrainState = Type.Static<Type.TObject<typeof TrainFields>>
export type TrainPurchaseState = FinancialState & TrainState & { phaseId: string }
export function trainsOwnedBy(state: TrainState, owner: Owner): Train[] {
    return state.trainInventory.trains.filter(
        (train) => train.status === 'owned' && sameOwner(train.owner, owner)
    )
}

/** Whether the company owns no train at all. */
export function ownsNoTrain(state: TrainState, companyId: string): boolean {
    return !trainsOwnedBy(state, { kind: 'company', companyId }).length
}

export function trainIdsOwnedBy(state: TrainState, owner: Owner): string[] {
    return trainsOwnedBy(state, owner).map((train) => train.id)
}

export function isObsoleteTrain(train: Train): boolean {
    return train.status === 'owned' && train.rustsAfterOperation === true
}

export function trainCanBeTraded(train: Train): boolean {
    return train.status === 'owned' && !isObsoleteTrain(train)
}

/** Where trains go when they leave a company: the bank's market, or out of play. */
export const TrainDestination = Type.Union([Type.Literal('market'), Type.Literal('removed')])
export type TrainDestination = Type.Static<typeof TrainDestination>

export function releaseTrains(
    inventory: TrainInventory,
    ids: readonly string[],
    destination: TrainDestination
): void {
    inventory.trains =
        destination === 'removed'
            ? inventory.trains.filter((train) => !ids.includes(train.id))
            : inventory.trains.map((train) =>
                  ids.includes(train.id) ? unownedTrain(train) : train
              )
}

export function unownedTrain(train: Train): Train {
    return { id: train.id, definitionId: train.definitionId, status: 'market' }
}

export function validateTrainPurchaseStep(state: {
    machineState: string
    trainPurchaseStep?: TrainPurchaseStep
    operatingSet?: { companyOrder: readonly string[] }
}): void {
    // Entering the step can be deferred while a game end is scheduled, so the step may not exist yet.
    if (state.machineState !== 'BuyingTrains' || !state.trainPurchaseStep) return
    assert(
        state.operatingSet?.companyOrder.includes(state.trainPurchaseStep.companyId),
        'Train purchases require an operating company'
    )
}

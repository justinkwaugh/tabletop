import { ActionSource, assert, assertExists, type Prng } from '@tabletop/common'
import {
    getCompany,
    presidentCertificate,
    resizePresidentCertificate,
    startCompanyAtPar,
    systemEvent,
    type CompanyRules,
    type FinancialState,
    type StockState
} from '@tabletop/18xx'
import * as Type from 'typebox'
import { TrId } from './ids.js'
import { AmiraPoolIdRomania } from './names.js'
import { MarketRomania, ParSlotsPerPrice, ParSpaceIdsRomania } from './stockMarket.js'
import { AmiraDrawCount, requireStateRomania, type HydratedStateRomania } from './state.js'
import { TrainDepotRomania } from './trains.js'
import { setupRomania } from './variants.js'

const Id = Type.String({ minLength: 1 })

/**
 * Amira, the third player of the two-player variant (§XI.3): she directs three companies, each
 * run as a foreign investor is, with no capital of their own, no terrain or station costs and a
 * leased train, always paying out in full. Her first company is drawn as the game begins, at
 * Ł70 in its third space; the second and third as the stock rounds the last 2+2-train and the
 * last 3+3-train bring end, each in the next free space after the train purchase marker. She
 * holds each company's 30% director's certificate for good; the other 70% are the players' to
 * buy. The players decide for her: the priority deal holder builds the first and third
 * companies' track and places the second's stations, the other player the rest.
 */

/** Her director's certificate is 30% (§XI.3). */
const AmiraPresidentShares = 3
/** The first company's par: Ł70, its third space (§XI.3). */
const FirstParSpaceId = ParSpaceIdsRomania[3]
const FirstParSlot = 2
/** The kinds of train whose last one, leaving the bank, brings her next company (§XI.3). */
const DrawingTrainIds = ['2+2', '3+3'] as const
/** The trains in the order the bank sells them (§II.4). */
const SaleOrder = TrainDepotRomania.definition.supply.map((entry) => entry.definitionId)

/** Whether Amira directs the company: its director's certificate is in her pool. */
export function isAmiraCompany(
    state: Pick<FinancialState, 'companies' | 'certificates'>,
    companyId: string
): boolean {
    return presidentCertificate(state, companyId)?.poolId === AmiraPoolIdRomania
}

/** The companies Amira may draw: in the game, not yet founded, and never the TR first. */
function drawable(state: HydratedStateRomania, first: boolean): string[] {
    const { majorIds } = setupRomania(state)
    return majorIds.filter((companyId) => {
        const company = getCompany(state, companyId)
        return !company.started && !company.closed && !(first && companyId === TrId)
    })
}

/** A par space and the slot in it a company takes, its place in the operating order. */
type ParPlace = { spaceId: string; slot: number }

/** The par spaces in operating order, each price's slots in turn. */
const ParPlaces: readonly ParPlace[] = ParSpaceIdsRomania.flatMap((spaceId) =>
    Array.from({ length: ParSlotsPerPrice }, (_, slot) => ({ spaceId, slot }))
)

/** The next free par space after the train purchase marker's, round the chart. */
function parAfterMarker(state: HydratedStateRomania): ParPlace {
    const taken = (place: ParPlace) =>
        Object.entries(state.parSlots).some(
            ([companyId, slot]) =>
                slot === place.slot &&
                getCompany(state, companyId).parPrice === MarketRomania.space(place.spaceId).price
        )
    const marker = state.trainMarker
    const markerPrice = marker ? getCompany(state, marker).parPrice : undefined
    const markerIndex = ParPlaces.findIndex(
        (place) =>
            !!marker &&
            MarketRomania.space(place.spaceId).price === markerPrice &&
            place.slot === state.parSlots[marker]
    )
    const order = [...ParPlaces.slice(markerIndex + 1), ...ParPlaces.slice(0, markerIndex + 1)]
    const place = order.find((entry) => !taken(entry))
    assertExists(place, 'The round track has a free space')
    return place
}

/** Founds the company for Amira at the par space and slot, operating from now on. */
function found(
    state: HydratedStateRomania,
    companyRules: CompanyRules,
    companyId: string,
    place: ParPlace
): void {
    startCompanyAtPar(state, MarketRomania, companyId, place.spaceId)
    resizePresidentCertificate(state, companyRules, companyId, AmiraPresidentShares)
    const president = presidentCertificate(state, companyId)
    assertExists(president, 'A company has its director’s certificate')
    president.owner = { kind: 'bank' }
    president.poolId = AmiraPoolIdRomania
    // Her company operates as an investor does, from the start (§XI.3).
    getCompany(state, companyId).floated = true
    state.parSlots = { ...state.parSlots, [companyId]: place.slot }
    assertExists(state.amira, 'Amira plays')
    state.amira.companyIds = [...state.amira.companyIds, companyId]
}

/** Amira's first company, drawn as the game begins (§XI.3). */
export function foundFirstAmiraCompany(
    state: HydratedStateRomania,
    companyRules: CompanyRules,
    prng: Prng
): void {
    const candidates = drawable(state, true)
    state.amira = { companyIds: [], draws: 1 }
    const companyId = candidates[prng.randInt(candidates.length)]
    assertExists(companyId, 'Amira draws a company')
    found(state, companyRules, companyId, { spaceId: FirstParSpaceId, slot: FirstParSlot })
}

/**
 * As a stock round ends: whether it is the one the last 2+2-train or 3+3-train brought, Amira's
 * next company then drawn as operating goes on (§XI.3).
 */
export function markAmiraDraw(state: StockState, trainOnSale: string): void {
    const titleState = requireStateRomania(state)
    const amira = titleState.amira
    if (!amira || amira.draws >= AmiraDrawCount) return
    const kind = DrawingTrainIds[amira.draws - 1]
    if (SaleOrder.indexOf(trainOnSale) > SaleOrder.indexOf(kind)) amira.drawDue = true
}

const FoundAmiraCompanyAction = systemEvent('FoundAmiraCompany', {
    metadata: Type.Optional(
        Type.Object(
            {
                /** The company drawn; none when every company has been founded. */
                companyId: Type.Optional(Id),
                parPrice: Type.Optional(Type.Integer({ minimum: 1 })),
                slot: Type.Optional(Type.Integer({ minimum: 0 }))
            },
            { additionalProperties: false }
        )
    )
})
export const FoundAmiraCompany = FoundAmiraCompanyAction.schema
export type FoundAmiraCompany = Type.Static<typeof FoundAmiraCompany>
export const isFoundAmiraCompany = FoundAmiraCompanyAction.is

/**
 * The fields of the draw when Amira draws her next company now, between companies' turns: a
 * system action's due test, which carries none.
 */
export function amiraDrawDue(state: HydratedStateRomania): object | undefined {
    return state.amira?.drawDue ? {} : undefined
}

/**
 * The players deciding for one of her companies now: the priority deal holder builds the first
 * and third companies' track and places the second's stations, the other player the rest
 * (§XI.3).
 */
export function amiraDeciders(
    state: StockState,
    companyId: string
): { track: string; station: string } {
    const titleState = requireStateRomania(state)
    // Amira plays with two players (§XI.3).
    const [priority, other] = state.turnManager.turnOrder
    const second = titleState.amira?.companyIds.indexOf(companyId) === 1
    assert(priority !== undefined && other !== undefined, 'Amira plays with two players')
    return second ? { track: other, station: priority } : { track: priority, station: other }
}

/** Who chooses the home city of her company: the player placing its stations (§XI.3). */
export function amiraHomeChooser(stateObject: object, companyId: string): string | undefined {
    const state = requireStateRomania(stateObject)
    return isAmiraCompany(state, companyId) ? amiraDeciders(state, companyId).station : undefined
}

export function amiraActions(companyRules: () => CompanyRules) {
    /** Draws Amira's next company and founds it after the marker, or skips with none left. */
    class HydratedFoundAmiraCompany extends FoundAmiraCompanyAction.Base {
        declare metadata?: { companyId?: string; parPrice?: number; slot?: number }
        apply(state: HydratedStateRomania): void {
            assert(this.source === ActionSource.System, 'The system draws Amira’s companies')
            const amira = state.amira
            assert(!!amira?.drawDue, 'Amira draws no company now')
            delete amira.drawDue
            amira.draws += 1
            const candidates = drawable(state, false)
            if (!candidates.length) {
                this.metadata = {}
                return
            }
            const companyId = candidates[state.getPublicPrng().randInt(candidates.length)]
            const place = parAfterMarker(state)
            found(state, companyRules(), companyId, place)
            this.metadata = {
                companyId,
                parPrice: MarketRomania.space(place.spaceId).price,
                slot: place.slot
            }
        }
    }
    return [FoundAmiraCompanyAction.define((action) => new HydratedFoundAmiraCompany(action))]
}

import {
    EighteenXXTransferTiming,
    getCompany,
    hasTurnMark,
    markTurn,
    privateOwner,
    type CompanyDecisionState,
    type PrivatePowerRules,
    type PrivateTrackTerms
} from '@tabletop/18xx'
import { LaantjeId, RoosendaalId } from './ids.js'
import { Map1839, NrsSecondHomes1839, VanDerGaagId1839 } from './map.js'
import { requireState1839 } from './state.js'
import { TileSet1839 } from './tiles.js'
import { SecondLayCost1839, TrackRules1839 } from './track.js'

/** What the Roosendaal - Vlissingen's tile, station or both cost (§14.2.2.1.2). */
export const RoosendaalCost = 80
const LaantjeLayCost = 20

/** Marks the hex whose tile the Roosendaal - Vlissingen laid this turn. */
export function roosendaalMark(locationId: string): string {
    return `roosendaal:${locationId}`
}

/** The hex the private's tile was laid on this turn, where its station may follow free. */
export function roosendaalLocation(stateObject: object): string | undefined {
    const state = requireState1839(stateObject)
    return NrsSecondHomes1839.find((locationId) => hasTurnMark(state, roosendaalMark(locationId)))
}

/** Whether the operating company owns the open private. */
export function operatesWith(
    state: CompanyDecisionState,
    privateId: string,
    companyId: string
): boolean {
    if (getCompany(state, privateId).closed) return false
    const owner = privateOwner(state, privateId)
    return owner?.kind === 'company' && owner.companyId === companyId
}

const LayableIds = Map1839.definition.locations
    .filter((location) => location.buildable)
    .map((location) => location.id)
const YellowTileIds = TileSet1839.definitions
    .filter((tile) => tile.face.color === 'yellow')
    .map((tile) => tile.id)
const CityTileIds = TileSet1839.definitions
    .filter((tile) => tile.face.nodes.some((node) => node.kind === 'city'))
    .map((tile) => tile.id)

/** The rest of a lay's own rules, which a private's terms take the place of. */
function layRestriction(state: CompanyDecisionState): PrivateTrackTerms['restriction'] {
    return (request) => TrackRules1839.restriction(state, request)
}

/** An additional yellow tile for ƒ20, its terrain free on H7 (§14.2.2.1.1). */
function laantjeTerms(
    state: CompanyDecisionState,
    companyId: string
): PrivateTrackTerms | undefined {
    if (state.machineState !== 'LayingTrack') return undefined
    return {
        companyId,
        locationIds: LayableIds,
        definitionIds: YellowTileIds,
        payer: { kind: 'company', companyId },
        connected: true,
        layFee: LaantjeLayCost,
        freeTerrainLocationIds: [VanDerGaagId1839],
        recordsLay: true,
        restriction: layRestriction(state)
    }
}

/**
 * A tile at Arnhem or Venlo, connected or not, as one of the turn's lays, for ƒ80 in all
 * (§14.2.2.1.2).
 */
function roosendaalTerms(
    state: CompanyDecisionState,
    companyId: string
): PrivateTrackTerms | undefined {
    if (state.machineState !== 'LayingTrack' || roosendaalLocation(state)) return undefined
    const secondLay = (state.trackStep?.lays ?? []).length > 0
    return {
        companyId,
        locationIds: NrsSecondHomes1839,
        definitionIds: CityTileIds,
        payer: { kind: 'company', companyId },
        connected: false,
        countsAsOrdinaryLay: true,
        reusable: true,
        free: true,
        layFee: RoosendaalCost - (secondLay ? SecondLayCost1839 : 0),
        restriction: layRestriction(state)
    }
}

export const PrivatePowerRules1839: PrivatePowerRules = {
    trackTerms(state, privateCompanyId, playerId) {
        const companyId = EighteenXXTransferTiming.operatingCompany(state)
        if (
            !companyId ||
            !state.activePlayerIds.includes(playerId) ||
            !operatesWith(state, privateCompanyId, companyId)
        )
            return undefined
        if (privateCompanyId === LaantjeId) return laantjeTerms(state, companyId)
        if (privateCompanyId === RoosendaalId) return roosendaalTerms(state, companyId)
        return undefined
    },
    earlyTrainCompany: () => undefined,
    afterTrackLay(state, privateCompanyId, details) {
        if (privateCompanyId === RoosendaalId)
            markTurn(requireState1839(state), roosendaalMark(details.locationId))
        return {
            payments: [],
            closedPrivateIds: privateCompanyId === LaantjeId ? [LaantjeId] : []
        }
    }
}

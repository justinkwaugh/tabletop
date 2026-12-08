import {
    getCompany,
    nextOperatingCompany,
    type HydratedEighteenXXState,
    type PermitCompanyRecords,
    type StockMarketChart,
    type TrainMarkerRecords
} from '@tabletop/18xx'

/**
 * Where a company on the operating order list stands this operating round: not yet floated,
 * already operated, the company whose turn is under way (or waits through a stock round), or
 * still to operate.
 */
export type OperatingStanding = 'unfloated' | 'operated' | 'current' | 'waiting'

export type OperatingOrderSlot = {
    /** Its place in the list, 1 the top slot of the highest par. */
    place: number
    companyId?: string
    standing?: OperatingStanding
    /** The company that last bought a train from the bank. */
    trainMarker: boolean
}

export type OperatingOrderRow = { price: number; slots: OperatingOrderSlot[] }

export type OperatingOrderView = {
    rows: OperatingOrderRow[]
    trainMarkerId?: string
    /** Once the game's last rounds have begun, the operating round the game ends in. */
    finalRound?: number
}

export interface OperatingOrderOptions {
    market: StockMarketChart
    /** The par spaces, highest first. */
    parSpaceIds: readonly string[]
    parSlotsPerPrice: number
    majorIds: readonly string[]
    /** The operating round the game ends in, once known. */
    finalRound(state: object): number | undefined
}

/**
 * The round track printed on 1880's board (§IX) and 1880 Romania's (§VII.1): a row of slots at
 * each par price, each holding the company whose director chose it, with the train marker beside
 * the company that last bought a train from the bank.
 */
export function operatingOrderList(
    state: HydratedEighteenXXState & PermitCompanyRecords & TrainMarkerRecords,
    options: OperatingOrderOptions
): OperatingOrderView {
    const set = state.operatingSet
    const current = nextOperatingCompany(state)
    const holders = new Map<string, string>()
    for (const companyId of options.majorIds) {
        const company = getCompany(state, companyId)
        const slot = state.parSlots[companyId]
        if (company.parPrice === undefined || slot === undefined || company.closed) continue
        holders.set(`${company.parPrice}:${slot}`, companyId)
    }
    const standing = (companyId: string): OperatingStanding => {
        if (!getCompany(state, companyId).floated) return 'unfloated'
        if (companyId === current) return 'current'
        if (set && !set.completed && set.completedCompanyIds.includes(companyId)) return 'operated'
        return 'waiting'
    }
    const rows = options.parSpaceIds.map((spaceId, priceIndex) => {
        const price = options.market.space(spaceId).price
        const slots = Array.from(
            { length: options.parSlotsPerPrice },
            (_, slot): OperatingOrderSlot => {
                const place = priceIndex * options.parSlotsPerPrice + slot + 1
                const companyId = holders.get(`${price}:${slot}`)
                if (!companyId) return { place, trainMarker: false }
                return {
                    place,
                    companyId,
                    standing: standing(companyId),
                    trainMarker: state.trainMarker === companyId
                }
            }
        )
        return { price, slots }
    })
    return { rows, trainMarkerId: state.trainMarker, finalRound: options.finalRound(state) }
}

/**
 * A start's par slot, picked from its row of the operating order list: the taken slots show their
 * company, the free ones an option.
 */
export function parSlotChoices(
    view: OperatingOrderView,
    price: number,
    money: (amount: number) => string,
    initials: (companyId: string) => string
): { label: string; companyId?: string; optionId?: string; description: string }[] | undefined {
    const row = view.rows.find((entry) => entry.price === price)
    return row?.slots.map((slot, index) => {
        const place = `${slot.place}`
        if (slot.companyId)
            return {
                label: place,
                companyId: slot.companyId,
                description: `${place}. ${money(price)}: ${initials(slot.companyId)}`
            }
        return {
            label: place,
            optionId: String(index),
            description: `${place}. ${money(price)}: free`
        }
    })
}

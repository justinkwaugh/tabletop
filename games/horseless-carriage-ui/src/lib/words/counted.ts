import { VEHICLES, VEHICLE_NAMES, type VehicleCounts } from '@tabletop/horseless-carriage'

export function counted(count: number, one: string, many = `${one}s`): string {
    return `${count} ${count === 1 ? one : many}`
}

export function listed(parts: readonly string[]): string {
    if (parts.length < 2) return parts.join('')
    return `${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}`
}

export function vehicleWords(counts: VehicleCounts): string {
    return listed(
        VEHICLES.filter((vehicle) => counts[vehicle] > 0).map((vehicle) => {
            const { one, many } = VEHICLE_NAMES[vehicle]
            return counted(counts[vehicle], one, many)
        })
    )
}

/** 1st, 2nd and so on, for a place counted from nought. */
export function ordinal(index: number): string {
    return ['1st', '2nd', '3rd', '4th', '5th'][index]
}

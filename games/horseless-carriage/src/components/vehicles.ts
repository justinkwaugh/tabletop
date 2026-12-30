import * as Type from 'typebox'

export enum Vehicle {
    Family = 'family',
    Sports = 'sports',
    Truck = 'truck'
}

export const VEHICLES = [Vehicle.Family, Vehicle.Sports, Vehicle.Truck] as const

export const VEHICLE_NAMES: Record<Vehicle, { one: string; many: string }> = {
    [Vehicle.Family]: { one: 'car', many: 'cars' },
    [Vehicle.Sports]: { one: 'sports car', many: 'sports cars' },
    [Vehicle.Truck]: { one: 'truck', many: 'trucks' }
}

export const VEHICLE_BONUS: Record<Vehicle, number> = {
    [Vehicle.Family]: 0,
    [Vehicle.Sports]: 2,
    [Vehicle.Truck]: 1
}

export type VehicleCounts = Type.Static<typeof VehicleCounts>
export const VehicleCounts = Type.Object({
    [Vehicle.Family]: Type.Integer(),
    [Vehicle.Sports]: Type.Integer(),
    [Vehicle.Truck]: Type.Integer()
})

export function vehicleCounts(count: (vehicle: Vehicle) => number = () => 0): VehicleCounts {
    return {
        [Vehicle.Family]: count(Vehicle.Family),
        [Vehicle.Sports]: count(Vehicle.Sports),
        [Vehicle.Truck]: count(Vehicle.Truck)
    }
}

export function totalVehicles(counts: VehicleCounts): number {
    return VEHICLES.reduce((sum, vehicle) => sum + counts[vehicle], 0)
}

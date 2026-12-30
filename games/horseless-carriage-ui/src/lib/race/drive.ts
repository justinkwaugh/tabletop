// Every car gets away alike and brakes alike, so they keep level until the first one's money is spent.
const LONGEST = 2.6
const GETAWAY = 0.6
const BRAKING = 0.7
const SPEED = 1 / (LONGEST - (GETAWAY + BRAKING) / 2)

export type Drive = {
    /** Seconds from the start until the car stands still. */
    duration: number
    /** How much of its own way the car has behind it, by how much of its time has gone. */
    ease: (time: number) => number
}

/** The drive of a car that goes this share of the way of the one that goes furthest. */
export function driveOf(share: number): Drive {
    if (share <= 0) return { duration: 0, ease: () => 1 }
    const cruise = share / SPEED - (GETAWAY + BRAKING) / 2
    // A short way ends before the car is at full speed.
    const part = cruise < 0 ? Math.sqrt(share / (share - cruise * SPEED)) : 1
    const getaway = GETAWAY * part
    const braking = BRAKING * part
    const top = SPEED * part
    const duration = getaway + Math.max(0, cruise) + braking
    const gone = (seconds: number) => {
        if (seconds < getaway) return (top * seconds ** 2) / (2 * getaway)
        const left = duration - seconds
        if (left < braking) return share - (top * left ** 2) / (2 * braking)
        return top * (seconds - getaway / 2)
    }
    return { duration, ease: (time) => gone(time * duration) / share }
}

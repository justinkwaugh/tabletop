// A total as it is written: a score below nothing takes a minus sign, not a hyphen.
export function signed(points: number): string {
    return points < 0 ? `−${-points}` : `${points}`
}

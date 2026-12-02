// The outline shared by two discs of one radius, centred one above the other on x = 0.
export function overlapOfDiscs(firstY: number, secondY: number, radius: number): string {
    const middle = (firstY + secondY) / 2
    const half = Math.sqrt(radius ** 2 - ((secondY - firstY) / 2) ** 2)
    const arc = `A${radius} ${radius} 0 0 0`
    return `M${-half} ${middle}${arc} ${half} ${middle}${arc} ${-half} ${middle}z`
}

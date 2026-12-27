// How full a hand or a tableau is, which some capabilities leave without a limit.
export function roomText(count: number, size: number): string {
    return size === Infinity ? `${count}, no limit` : `${count} of ${size}`
}

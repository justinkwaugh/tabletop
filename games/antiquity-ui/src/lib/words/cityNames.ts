const NAMES = ['First city', 'Second city', 'Third city', 'Fourth city']

export function cityName(index: number): string {
    return NAMES[index] ?? `City ${index + 1}`
}

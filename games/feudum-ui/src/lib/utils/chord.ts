export function isChord({
    altKey,
    ctrlKey,
    metaKey
}: Pick<KeyboardEvent, 'altKey' | 'ctrlKey' | 'metaKey'>): boolean {
    return altKey || ctrlKey || metaKey
}

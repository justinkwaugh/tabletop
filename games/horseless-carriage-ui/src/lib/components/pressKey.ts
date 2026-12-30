/** Enter and Space on a drawn button, which has no keys of its own. */
export function pressKey(event: KeyboardEvent, act: () => void) {
    if (event.key !== 'Enter' && event.key !== ' ') return
    event.preventDefault()
    act()
}

export function pressOnKey(press: () => void) {
    return (event: KeyboardEvent) => {
        if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault()
            press()
        }
    }
}

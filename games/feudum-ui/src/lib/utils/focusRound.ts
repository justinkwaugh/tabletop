export function nextInRound(
    layer: Element,
    { target, shiftKey }: Pick<KeyboardEvent, 'target' | 'shiftKey'>
): HTMLElement | undefined {
    const stops = [...layer.querySelectorAll<HTMLElement>('button:not([tabindex="-1"])')]
    const at = stops.findIndex((stop) => stop === target)
    return stops.at((at + (shiftKey ? -1 : 1)) % stops.length)
}

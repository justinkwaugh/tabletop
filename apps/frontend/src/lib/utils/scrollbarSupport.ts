function scrollbarsTakeSpace() {
    const probe = document.createElement('div')
    probe.style.cssText =
        'position:absolute;visibility:hidden;width:100px;height:100px;overflow-y:scroll'
    // Before <head>, where it changes no rendered element's :first-child or :last-child state.
    document.documentElement.prepend(probe)
    const takesSpace = probe.offsetWidth > probe.clientWidth
    probe.remove()
    return takesSpace
}

export function needsOverlayScrollbars() {
    return (
        CSS.supports('scrollbar-width', 'none') &&
        'popover' in HTMLElement.prototype &&
        scrollbarsTakeSpace()
    )
}

/** Attaches to a history's latest round header, telling whether its scrolling area, named by a selector, shows it. */
export function headerInView(scrollArea: string, onChange: (inView: boolean) => void) {
    return (header: HTMLElement) => {
        const observer = new IntersectionObserver(
            (entries) => onChange((entries.at(-1)?.intersectionRatio ?? 0) > 0.9),
            { root: header.closest(scrollArea), threshold: [0, 0.9, 1] }
        )
        observer.observe(header)
        return () => {
            observer.disconnect()
            onChange(false)
        }
    }
}

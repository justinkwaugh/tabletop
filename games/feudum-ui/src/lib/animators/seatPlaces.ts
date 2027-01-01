const SeatMarks = ['data-seat-panel', 'data-open-seat', 'data-own-plate', 'data-mat-of']

/**
 * Every flight asks for the same places on every frame, and to miss one is to search the whole
 * page.
 */
export class SeatPlaces {
    private readonly missing = new Set<string>()
    private readonly changes = new MutationObserver(() => this.missing.clear())

    constructor(readonly root: ParentNode) {
        this.changes.observe(root, {
            childList: true,
            subtree: true,
            attributes: true,
            attributeFilter: SeatMarks
        })
    }

    find(place: string): Element | null {
        // A change made a moment ago has not been told of yet.
        if (this.changes.takeRecords().length > 0) {
            this.missing.clear()
        }
        if (this.missing.has(place)) {
            return null
        }
        const found = this.root.querySelector(place)
        if (!found) {
            this.missing.add(place)
        }
        return found
    }

    forget() {
        this.changes.disconnect()
    }
}

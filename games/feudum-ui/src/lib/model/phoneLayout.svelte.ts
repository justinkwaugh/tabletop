import { MediaQuery } from 'svelte/reactivity'

/** Below Tailwind's `sm`, where the shared layout's `max-sm:` classes apply. */
const PhoneUpright = '(width < 40rem)'
const PhoneSideways = '(max-height: 520px) and (orientation: landscape)'
const ReducedMotion = '(prefers-reduced-motion: reduce)'
/** Below Tailwind's `lg`. */
const NarrowerThanDesk = '(width < 64rem)'
/** Below Tailwind's `xl`. */
const NarrowerThanLaptop = '(width < 80rem)'
/**
 * So low or so narrow, the six characters with their names have no place by some spaces that hides
 * none of the lit ones.
 */
const SmallTablet = '(height < 50rem) or (width < 50rem)'
/**
 * A map view under 352 px, on a screen under 696, is too narrow for a fight's tally with the fight
 * right of it.
 */
const NarrowSideways = '(width < 43.5rem)'

export type PhoneHold = 'upright' | 'sideways'

export class PhoneLayout {
    private readonly uprightQuery = new MediaQuery(PhoneUpright)
    private readonly sidewaysQuery = new MediaQuery(PhoneSideways)
    private readonly motionQuery = new MediaQuery(ReducedMotion)
    private readonly narrowQuery = new MediaQuery(NarrowerThanDesk)
    private readonly tabletQuery = new MediaQuery(NarrowerThanLaptop)
    private readonly smallQuery = new MediaQuery(SmallTablet)
    private readonly narrowSidewaysQuery = new MediaQuery(NarrowSideways)

    get upright(): boolean {
        return this.uprightQuery.current
    }

    get sideways(): boolean {
        return !this.upright && this.sidewaysQuery.current
    }

    get narrowSideways(): boolean {
        return this.sideways && this.narrowSidewaysQuery.current
    }

    get phone(): boolean {
        return this.upright || this.sideways
    }

    get tablet(): boolean {
        return !this.phone && this.tabletQuery.current
    }

    /** 1024 by 768 is one. */
    get smallTablet(): boolean {
        return this.tablet && this.smallQuery.current
    }

    get hold(): PhoneHold | undefined {
        if (this.upright) {
            return 'upright'
        }
        return this.sideways ? 'sideways' : undefined
    }

    get carousel(): boolean {
        return this.phone || this.narrowQuery.current
    }

    get reducedMotion(): boolean {
        return this.motionQuery.current
    }
}

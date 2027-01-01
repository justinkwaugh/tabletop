import { tick } from 'svelte'
import { cubicOut } from 'svelte/easing'
import { prefersReducedMotion, Tween } from 'svelte/motion'
import type { GuildId } from '@tabletop/feudum'
import {
    guildStandOf,
    InPlace,
    sameSlide,
    sideSlid,
    slideBetween,
    type GuildSlide
} from '$lib/model/guildSlide.js'
import type { GuildStand } from '$lib/utils/boardGeometry.js'

export const SlideInSeconds = 0.4
export const SlideFastSeconds = 0.2

export class GuildSlider {
    slide: GuildSlide = $state.raw(InPlace)
    private readonly tween = new Tween<GuildSlide>(InPlace, {
        easing: cubicOut,
        interpolate: (from, to) => (t) => slideBetween(from, to, t)
    })
    private endsAt = 0
    private arriving: symbol | undefined

    constructor(
        private readonly reduced: () => boolean = () => prefersReducedMotion.current,
        private readonly now: () => number = () => performance.now()
    ) {}

    async arrives(pressed: boolean, shown: Promise<void>) {
        const arrival = pressed ? undefined : Symbol('arrival')
        this.arriving = arrival
        await shown
        await tick()
        if (this.arriving === arrival) {
            this.arriving = undefined
        }
    }

    slideTo(slide: GuildSlide) {
        const seconds = this.arriving ? SlideFastSeconds : SlideInSeconds
        if (sameSlide(slide, this.slide)) {
            return
        }
        const turns =
            sideSlid(slide, 'west') !== sideSlid(this.slide, 'west') ||
            sideSlid(slide, 'east') !== sideSlid(this.slide, 'east')
        this.slide = slide
        const now = this.now()
        if (turns) {
            this.endsAt = now + seconds * 1000
        }
        void this.tween.set(slide, {
            duration: this.reduced() ? 0 : Math.max(0, this.endsAt - now)
        })
    }

    get drawn(): GuildSlide {
        return this.tween.current
    }

    readonly standOf = (guild: GuildId): GuildStand => guildStandOf(this.slide, guild)
}

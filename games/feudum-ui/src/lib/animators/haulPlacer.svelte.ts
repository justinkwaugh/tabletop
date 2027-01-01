import { haulStand, type HaulGround, type HaulStand } from '$lib/model/haulTabs.js'
import { ViewPlacer } from './viewPlacer.svelte.js'

export class HaulPlacer extends ViewPlacer<HaulGround, HaulStand> {
    constructor() {
        super(
            (ground, view, before) => haulStand(ground, view, before !== undefined),
            ({ counts }) => counts.length > 0
        )
    }
}

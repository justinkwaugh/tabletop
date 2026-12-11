<script lang="ts" module>
    // A three-tier ziggurat with a shrine on top, 84 wide, centred on 0,0: wide enough to show
    // round a waterwork above the middle and a marker below it. Its broad base weighs it down,
    // so it is drawn a little high to look centred in its area.
    const LIFT = 6
    const TIERS = [
        { width: 84, top: 12, height: 20 },
        { width: 62, top: -6, height: 18 },
        { width: 40, top: -22, height: 16 },
        { width: 16, top: -33, height: 11 }
    ]
    export const ZIGGURAT = TIERS.map(
        (tier) =>
            `M${-tier.width / 2},${tier.top + tier.height} V${tier.top} H${tier.width / 2} V${tier.top + tier.height} Z`
    ).join(' ')
    const STAIR = 'M-8,32 L-5,-22 H5 L8,32 Z'
    const LEDGES = 'M-31,12 H31 M-20,-6 H20'
</script>

<script lang="ts">
    import type { Terrain } from '@tabletop/ur-1830-bc'
    import { BOARD_TERRAIN } from '$lib/utils/boardArt.js'

    // A city: a ziggurat drawn into its land, in a pale tint of the land's colour with a stairway
    // up the middle and the ledges of its tiers in the land's own ink. It lies under canals and
    // pieces.
    let { x, y, terrain }: { x: number; y: number; terrain: Terrain } = $props()

    const paper = $derived(BOARD_TERRAIN[terrain].paper)
    const ink = $derived(
        BOARD_TERRAIN[terrain].marks.find((mark) => mark.stroke)?.stroke ??
            BOARD_TERRAIN[terrain].marks[0]?.fill ??
            '#5b5550'
    )
</script>

<g transform="translate({x},{y - LIFT})" pointer-events="none">
    <path d={ZIGGURAT} style:fill="color-mix(in srgb, {paper} 45%, #fffaf0)"></path>
    <path d={STAIR} style:fill="color-mix(in srgb, {paper} 70%, {ink})" opacity="0.55"></path>
    <path d={LEDGES} stroke={ink} stroke-width="2" opacity="0.5"></path>
</g>

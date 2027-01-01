<script lang="ts">
    import type { ScoreStepKind, TabShape } from '$lib/animators/scoreTabs.js'
    import { tabWidth, ThreeGap, threeWidth } from '$lib/animators/scoreTabs.js'
    import ArcheryTarget from '$lib/components/pieces/ArcheryTarget.svelte'
    import GoodToken from '$lib/components/pieces/GoodToken.svelte'
    import LocationDisc from '$lib/components/pieces/LocationDisc.svelte'
    import ShillingToken from '$lib/components/pieces/ShillingToken.svelte'
    import WineBarrel from '$lib/components/pieces/WineBarrel.svelte'
    import type { SeatPaint } from '$lib/model/seatPaint.js'
    import type { Landscape, LocationKind } from '@tabletop/feudum'

    /** R-4.12.1 to R-4.12.3 */
    let {
        step,
        playerId,
        paint,
        resource,
        vp,
        text,
        shape,
        width,
        unit,
        gold = false,
        three = [],
        barrel
    }: {
        step?: ScoreStepKind
        playerId?: string
        paint?: SeatPaint
        resource?: Landscape['resource']
        vp: number
        text: string
        shape: TabShape
        width: number
        /** Board units for a px on screen. */
        unit: number
        gold?: boolean
        /** R-6.2 */
        three?: readonly LocationKind[]
        /** R-6.3 */
        barrel?: 'full' | 'less'
    } = $props()

    let lost = $derived(vp < 0)
    let start = $derived(-width / 2 + (width - tabWidth(shape, text)) / 2)
    let middle = $derived(start + shape.left + shape.picture / 2)
    let corner = $derived(-shape.picture / 2)
    let afterPicture = $derived(middle + shape.picture / 2 + shape.gap)
    let discSize = $derived(shape.three ?? 0)
    /** docs/phone-rendering.md: the alphabetic baseline, moved by the type's own measure. */
    const DigitDrop = 0.36
</script>

<g transform="scale({unit})" data-score-tab={step} data-score-seat={playerId} data-score-vp={vp}>
    <rect
        x={-width / 2}
        y={-shape.height / 2}
        {width}
        height={shape.height}
        rx={Math.min(shape.height / 3, 9)}
        fill="var(--feudum-surface-raised)"
        stroke={lost
            ? 'var(--feudum-danger)'
            : barrel === 'less'
              ? 'var(--feudum-frame)'
              : 'var(--feudum-accent)'}
        stroke-width="1.5"
        data-score-plate
    ></rect>
    <g transform="translate({middle} 0)">
        {#if resource === 'shillings'}
            <ShillingToken value={1} size={shape.picture} x={corner} y={corner} />
        {:else if resource === 'targets'}
            <ArcheryTarget size={shape.picture} x={corner} y={corner} />
        {:else if resource}
            <GoodToken good={resource} size={shape.picture} x={corner} y={corner} />
        {:else if paint && barrel}
            <g transform="translate({corner} {corner})">
                <WineBarrel {paint} size={shape.picture} />
            </g>
        {:else if paint}
            <circle
                r={shape.picture / 2 - 0.75}
                fill={paint.fill}
                stroke="var(--feudum-text)"
                stroke-width="1.5"
            ></circle>
        {/if}
    </g>
    {#each three as kind, index (index)}
        <LocationDisc
            {kind}
            size={discSize}
            x={afterPicture + index * (discSize + ThreeGap)}
            y={-discSize / 2}
        />
    {/each}
    <text
        x={afterPicture + threeWidth(shape)}
        y={shape.font * DigitDrop}
        font-size={shape.font}
        font-weight="700"
        fill={lost
            ? 'var(--feudum-danger)'
            : barrel === 'less'
              ? 'var(--feudum-text-muted)'
              : gold
                ? 'var(--feudum-accent-light)'
                : 'var(--feudum-text)'}>{text}</text
    >
</g>

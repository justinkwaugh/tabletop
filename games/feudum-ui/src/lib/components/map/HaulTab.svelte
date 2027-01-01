<script lang="ts">
    import type { BoundingBox, Point } from '@tabletop/common'
    import { pressReach } from '$lib/model/chipPress.js'
    import { chipBox } from '$lib/model/chipPairs.js'
    import { sizeOf } from '$lib/model/chipSize.js'
    import { haulTail, type HaulTab, type TailShape } from '$lib/model/haulTabs.js'
    import { chipLayout } from '$lib/model/spaceChips.js'
    import { answers } from '$lib/utils/answers.js'
    import HaulPill from './HaulPill.svelte'

    let {
        tab,
        at,
        press,
        others
    }: {
        tab: HaulTab
        at: Point
        press?: () => void
        others: readonly BoundingBox[]
    } = $props()

    const Triangle = 'M 0 1 L 1 0 L 0 -1 Z'

    let { chip } = $derived(tab)
    let layout = $derived(chipLayout(chip))
    let tells = $derived(chip.haul === 'farmer')
    let tail = $derived(haulTail(tab, at, layout))
    let reach = $derived(pressReach(chipBox(chip, at), sizeOf(chip).press, others))
</script>

{#snippet side({ length, half }: TailShape, fill: string)}
    <path d={Triangle} {fill} transform="translate({tail.start} 0) scale({length} {half})"></path>
{/snippet}

<g transform="translate({at.x} {at.y})" data-chip-of={tab.target}>
    <g transform="translate({tail.from.x} {tail.from.y}) rotate({tail.turn})" data-chip-tail>
        {@render side(tail.rim, tells ? 'var(--feudum-text-muted)' : 'var(--feudum-accent)')}
    </g>
    <g transform="scale({layout.scale})" data-chip="haul" role="img" aria-label={chip.label}>
        <HaulPill {chip} {tells} />
    </g>
    <g transform="translate({tail.from.x} {tail.from.y}) rotate({tail.turn})">
        {@render side(tail.fill, 'var(--feudum-primary)')}
    </g>
    {#if press}
        <g fill="transparent" pointer-events="all" cursor="pointer" aria-hidden="true">
            <path
                d={Triangle}
                transform="translate({tail.from.x} {tail.from
                    .y}) rotate({tail.turn}) translate({tail.start} 0) scale({tail.rim.length} {tail
                    .rim.half})"
                {@attach answers(press)}
            ></path>
            <rect
                x={-layout.width / 2}
                y={-reach.up}
                width={layout.width}
                height={reach.up + reach.down}
                data-chip-press
                {@attach answers(press)}
            ></rect>
        </g>
    {/if}
</g>

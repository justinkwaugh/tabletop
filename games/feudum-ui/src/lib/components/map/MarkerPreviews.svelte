<script lang="ts">
    import type { HydratedFeudumGameState } from '@tabletop/feudum'
    import { untrack } from 'svelte'
    import type { Attachment } from 'svelte/attachments'
    import { TabNudger } from '$lib/animators/tabNudger.svelte.js'
    import SeatToken from '$lib/components/pieces/SeatToken.svelte'
    import { PlainChrome, type BoardChrome } from '$lib/model/boardChrome.js'
    import { spaceLabel } from '$lib/model/cardFlows.js'
    import { PlainSizes } from '$lib/model/chipSize.js'
    import { previewCrosses, type PreviewCross } from '$lib/model/crossNudge.js'
    import { PreviewHalo, PreviewRing } from '$lib/model/ownChips.js'
    import type { SeatPaint } from '$lib/model/seatPaint.js'
    import { MarkerSize, spaceGeometry } from '$lib/utils/boardGeometry.js'
    import { getBoardViewport } from './boardViewport.js'
    import DeclineMark from './DeclineMark.svelte'

    /** docs/phone-rendering.md: a waiting target is a static highlight. */
    let {
        state,
        paintOf,
        chrome = PlainChrome
    }: {
        state: HydratedFeudumGameState
        paintOf: (playerId: string) => SeatPaint
        chrome?: BoardChrome
    } = $props()

    const RingWidth = 2

    let crosses = $derived(
        chrome.decline ? previewCrosses(state, chrome.offer, chrome.pressBoxes) : []
    )
    const nudger = new TabNudger()
    const boardViewport = getBoardViewport()

    const keepCrossesWhole: Attachment<SVGGElement> = (anchor) => {
        const places = crosses.map(({ place }) => place)
        const viewport = boardViewport()
        const shown = viewport?.contains(anchor) ? viewport : undefined
        return untrack(() => nudger.follow(shown, places))
    }

    function nudgeOf({ place: { target, dropAt } }: PreviewCross): string | undefined {
        const across = nudger.of(target)
        return across === 0 ? undefined : `translate(${across} ${dropAt(across) ?? 0})`
    }
</script>

<g {@attach keepCrossesWhole}>
    {#each chrome.offer.previews ?? [] as preview (preview.spaceId)}
        {@const at = spaceGeometry(preview.spaceId)[preview.role]}
        {@const place = spaceLabel(preview.spaceId)}
        {@const cross = crosses.find((one) => one.preview === preview)}
        <g
            transform="translate({at.x} {at.y})"
            data-marker-preview={preview.spaceId}
            data-preview-role={preview.role}
        >
            <g pointer-events="none">
                <g fill="none" data-preview-ring>
                    <circle r={PreviewRing} stroke="var(--feudum-halo)" stroke-width={PreviewHalo}
                    ></circle>
                    <circle r={PreviewRing} stroke="var(--feudum-accent)" stroke-width={RingWidth}
                    ></circle>
                </g>
                <SeatToken
                    kind="marker"
                    paint={paintOf(preview.playerId)}
                    size={MarkerSize}
                    x={-MarkerSize / 2}
                    y={-MarkerSize / 2}
                    label="New {preview.role} marker at {place}"
                />
            </g>
            {#if cross}
                <!-- The nudge's transform alone is written as the table slides: nothing is laid out
                     again. -->
                <g transform={nudgeOf(cross)}>
                    <DeclineMark
                        x={cross.from.x}
                        y={cross.from.y}
                        mirrored={cross.from.x < 0}
                        label="{place} marker"
                        size={preview.size ?? PlainSizes.pressed}
                        reach={cross.reach}
                        press={() => chrome.decline?.(preview.target)}
                    />
                </g>
            {/if}
        </g>
    {/each}
</g>

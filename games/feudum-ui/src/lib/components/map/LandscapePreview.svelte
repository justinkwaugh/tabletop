<script lang="ts">
    import { tileById } from '@tabletop/feudum'
    import TileFace from '$lib/components/pieces/TileFace.svelte'
    import { PlainChrome, type BoardChrome } from '$lib/model/boardChrome.js'
    import { LandscapeCountOffset, LandscapeSize, spaceGeometry } from '$lib/utils/boardGeometry.js'
    import CountChip from './CountChip.svelte'

    /** docs/phone-rendering.md: a waiting target is a static highlight. */
    let { chrome = PlainChrome }: { chrome?: BoardChrome } = $props()

    const Ring = LandscapeSize / 2 + 4
</script>

{#if chrome.offer.landscape}
    {@const plan = chrome.offer.landscape}
    {@const at = spaceGeometry(plan.spaceId).landscape}
    <g
        transform="translate({at.x} {at.y})"
        pointer-events="none"
        data-landscape-preview={plan.spaceId}
        data-landscape-filled={plan.filled}
        data-landscape-of={plan.landscape}
    >
        <rect
            x={-Ring}
            y={-Ring}
            width={Ring * 2}
            height={Ring * 2}
            rx="8"
            fill="none"
            stroke="var(--feudum-halo)"
            stroke-width="5"
        ></rect>
        <TileFace
            faceShown={true}
            epoch={tileById(plan.tileId).epoch}
            landscape={plan.landscape}
            size={LandscapeSize}
            x={-LandscapeSize / 2}
            y={-LandscapeSize / 2}
        />
        <rect
            x={-Ring}
            y={-Ring}
            width={Ring * 2}
            height={Ring * 2}
            rx="8"
            fill="none"
            stroke="var(--feudum-accent)"
            stroke-width="2"
        ></rect>
        {#if plan.filled > 0}
            <CountChip count={plan.filled} {...LandscapeCountOffset} />
        {/if}
    </g>
{/if}

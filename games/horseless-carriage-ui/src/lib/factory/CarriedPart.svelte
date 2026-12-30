<script lang="ts">
    import type { Point } from '@tabletop/common'
    import type { Attachment } from 'svelte/attachments'
    import { STATIONS, type StationType } from '@tabletop/horseless-carriage'
    import { stationArt } from '$lib/images/stationArt.js'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'

    // A part on its way from the belt, until the floor shows where it would lie.
    let { type, at, cell }: { type: StationType; at: Point; cell: number } = $props()
    const session = getGameSession()
    const { width, height } = $derived(STATIONS[type])
    const brand = $derived((session.me ?? session.host).brand)

    // Over everything, a board that fills the screen as well.
    const lift: Attachment<HTMLElement> = (node) => node.showPopover()
</script>

<div popover="manual" style:left="{at.x}px" style:top="{at.y}px" data-carried {@attach lift}>
    <img
        src={stationArt(type, brand).href}
        alt=""
        style:width="{width * cell}px"
        style:height="{height * cell}px"
    />
</div>

<style>
    div {
        position: fixed;
        inset: auto;
        margin: 0;
        padding: 0;
        overflow: visible;
        border: 0;
        background: none;
        translate: -50% -50%;
        pointer-events: none;
    }

    img {
        display: block;
        max-width: none;
        outline: 2px solid var(--hc-cream);
    }
</style>

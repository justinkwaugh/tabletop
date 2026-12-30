<script lang="ts">
    import { STATIONS, STATION_NAMES, type StationType } from '@tabletop/horseless-carriage'
    import { stationArt } from '$lib/images/stationArt.js'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'

    // A station that is only planned, drawn on blue paper.
    let { type, cell }: { type: StationType; cell: number } = $props()
    const session = getGameSession()
    const { width, height } = $derived(STATIONS[type])
    const brand = $derived((session.me ?? session.host).brand)
</script>

<img
    src={stationArt(type, brand).blueprint}
    alt={STATION_NAMES[type]}
    title={STATION_NAMES[type]}
    style:width="{width * cell}px"
    style:height="{height * cell}px"
/>

<style>
    img {
        flex: none;
        max-width: none;
        border: 2px dashed var(--hc-cream);
        outline: 2px solid var(--hc-ink);
        background: var(--hc-plan);
    }
</style>

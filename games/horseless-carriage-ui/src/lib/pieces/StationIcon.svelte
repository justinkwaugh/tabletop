<script lang="ts">
    import {
        STATIONS,
        STATION_NAMES,
        type Brand,
        type StationType
    } from '@tabletop/horseless-carriage'
    import { stationArt } from '$lib/images/stationArt.js'

    // A station at a scale where all of them compare.
    let { type, brand, cell = 9 }: { type: StationType; brand: Brand; cell?: number } = $props()
    const { width, height } = $derived(STATIONS[type])
</script>

<img
    src={stationArt(type, brand).href}
    alt={STATION_NAMES[type]}
    title={STATION_NAMES[type]}
    width={width * cell}
    height={height * cell}
    draggable="false"
/>

<style>
    img {
        flex: none;
        max-width: none;
        border: 1px solid var(--hc-ink);
    }
</style>

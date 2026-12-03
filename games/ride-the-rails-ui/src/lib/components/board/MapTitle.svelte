<script lang="ts">
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { MAP_TITLE, type MapLayout } from '$lib/utils/mapLayouts.js'

    let { layout }: { layout: MapLayout } = $props()

    const gameSession = getGameSession()

    // On the atlas the title stands on land or pale water, so it is inked in the frame's slate.
    const ink = $derived(
        gameSession.boardLook === 'atlas' ? 'var(--rtr-atlas-frame)' : 'var(--rtr-white)'
    )
</script>

<!-- The board's title in the open sea where the map's layout puts it, over the map's printed name,
     in white like the capacity marks on the classic sea, in slate on the atlas. -->
<g class="map-title" aria-hidden="true" data-map-title>
    <text
        class="rtr-display"
        x={layout.title.x}
        y={layout.title.y}
        text-anchor="middle"
        font-size={MAP_TITLE.size}
        letter-spacing={MAP_TITLE.letterSpacing}
        fill={ink}>Ride the Rails</text
    >
    <text
        class="rtr-serif"
        x={layout.title.x}
        y={layout.title.y + MAP_TITLE.nameDrop}
        text-anchor="middle"
        font-size={MAP_TITLE.nameSize}
        letter-spacing={MAP_TITLE.nameLetterSpacing}
        fill={ink}>{layout.name}</text
    >
</g>

<script lang="ts">
    import type { PieceTones } from '$lib/utils/palette.js'

    // A player's cube, drawn 20 units wide around the origin for any SVG.
    let { tones }: { tones: PieceTones } = $props()
</script>

<g stroke="#120c0e" stroke-width="0.9" stroke-linejoin="round">
    <path d="M-9-4.5 0-9.5 9-4.5 0 .5Z" fill={tones.top}></path>
    <path d="M-9-4.5 0 .5V10.5L-9 5.5Z" fill={tones.face}></path>
    <path d="M9-4.5 0 .5V10.5L9 5.5Z" fill={tones.side}></path>
</g>

<script lang="ts">
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import OverlayToggle from './OverlayToggle.svelte'

    const session = getGameSession()
</script>

<OverlayToggle
    label="Last turn"
    pressed={session.showLastTurn}
    onToggle={() => session.toggleLastTurn()}
>
    <svg width="16" height="16" viewBox="-8 -8 16 16" aria-hidden="true">
        <rect x="-7" y="-2.9" width="14" height="5.8" rx="2.9" class="fill"></rect>
        <circle cx="-4" r="1.1" class="dot"></circle>
        <circle r="1.1" class="dot"></circle>
        <circle cx="4" r="1.1" class="dot"></circle>
    </svg>
</OverlayToggle>

<style>
    .fill {
        fill: currentColor;
        fill-opacity: 0.35;
        stroke: currentColor;
        stroke-width: 1.4;
        stroke-linejoin: round;
    }

    .dot {
        fill: currentColor;
    }
</style>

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
        <rect x="-6.5" y="-2.8" width="13" height="5.6" rx="2.8" class="fill"></rect>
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
</style>

<script lang="ts">
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import OverlayToggle from './OverlayToggle.svelte'

    const session = getGameSession()
</script>

<OverlayToggle
    label="Last turn"
    hint={session.showLastTurn ? 'Hide the last turn' : 'Show the last turn'}
    pressed={session.showLastTurn}
    onToggle={() => session.toggleLastTurn()}
>
    <svg width="16" height="16" viewBox="-8 -8 16 16" aria-hidden="true">
        <circle cx="-3.6" r="2.9" class="line dashed"></circle>
        <circle cx="3.6" r="3.3" class="fill"></circle>
        <circle cx="3.6" r="1.6" class="core"></circle>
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

    .line {
        fill: none;
        stroke: currentColor;
        stroke-width: 1.2;
    }

    .dashed {
        stroke-dasharray: 2 1.4;
    }

    .core {
        fill: currentColor;
    }
</style>

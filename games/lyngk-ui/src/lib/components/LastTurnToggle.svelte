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
        <circle cx="-4.9" r="2.1" class="line dashed"></circle>
        <path d="M-2.4,-0.4 L-0.9,2 L0.9,-2 L2.4,0.4" class="bolt"></path>
        <circle cx="4.9" r="2.1" class="fill"></circle>
    </svg>
</OverlayToggle>

<style>
    .bolt {
        fill: none;
        stroke: currentColor;
        stroke-width: 1.5;
        stroke-linejoin: round;
        stroke-linecap: round;
    }

    .line {
        fill: none;
        stroke: currentColor;
        stroke-width: 1.2;
    }

    .dashed {
        stroke-dasharray: 2 1.4;
    }

    .fill {
        fill: currentColor;
        fill-opacity: 0.35;
        stroke: currentColor;
        stroke-width: 1.4;
        stroke-linejoin: round;
    }
</style>

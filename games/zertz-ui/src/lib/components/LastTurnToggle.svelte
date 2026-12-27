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
        <circle r="6.2" class="line"></circle>
        <circle r="3.6" class="line bold"></circle>
        <circle r="1.4" class="line"></circle>
    </svg>
</OverlayToggle>

<style>
    .line {
        fill: none;
        stroke: currentColor;
        stroke-width: 1.2;
    }

    .line.bold {
        stroke-width: 1.8;
    }
</style>

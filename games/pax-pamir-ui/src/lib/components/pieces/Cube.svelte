<script lang="ts">
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import CubeShape from './CubeShape.svelte'

    // A player's cube beside their name, or in place of it with a label.
    let {
        playerId,
        size = 17,
        label
    }: { playerId: string; size?: number; label?: string } = $props()

    const session = getGameSession()
</script>

<svg
    viewBox="-11.5 -11.5 23 23"
    width={size}
    height={size}
    role={label ? 'img' : undefined}
    aria-label={label}
    aria-hidden={label ? undefined : 'true'}
>
    <CubeShape tones={session.tonesOf(playerId)} />
</svg>

<style>
    svg {
        flex-shrink: 0;
    }
</style>

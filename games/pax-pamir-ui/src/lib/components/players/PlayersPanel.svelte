<script lang="ts">
    import { flip } from 'svelte/animate'
    import { prefersReducedMotion } from 'svelte/motion'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import PlayerRug from './PlayerRug.svelte'

    const session = getGameSession()
    const still = $derived(session.restoredSilently || prefersReducedMotion.current)
</script>

<div class="rugs" data-testid="pp-players">
    {#each session.seatsFromMine as seat (seat.playerId)}
        <div animate:flip={{ duration: still ? 0 : 360 }}><PlayerRug {seat} /></div>
    {/each}
</div>

<style>
    .rugs {
        display: flex;
        flex-direction: column;
        gap: 10px;
        padding: 2px 0 12px;
    }
</style>

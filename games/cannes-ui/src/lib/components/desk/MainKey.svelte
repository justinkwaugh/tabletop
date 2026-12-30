<script lang="ts">
    import { countItems } from '@tabletop/cannes'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'

    const session = getGameSession()
    const isReleasing = $derived(session.canRelease && countItems(session.releasing) > 0)
</script>

{#if session.producing}
    <button
        type="button"
        class="cn-key marked"
        class:main={!isReleasing}
        onclick={() => session.endTurn()}>End turn</button
    >
{:else}
    <button
        type="button"
        class="cn-key marked main"
        disabled={!session.networkOpen || session.tile !== undefined}
        onclick={() => session.startProducing()}>Produce</button
    >
{/if}

<style>
    .cn-key {
        width: 100%;
        min-height: 50px;
        padding-inline: 4px;
    }

    @media (height < 480px) and (orientation: landscape) {
        .cn-key {
            min-height: 40px;
        }
    }
</style>

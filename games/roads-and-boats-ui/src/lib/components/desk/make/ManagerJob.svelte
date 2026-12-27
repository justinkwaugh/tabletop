<script lang="ts">
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'

    const { production } = getGameSession()
</script>

<div class="manager">
    <p>
        With your manager, the factories here can make twice as much this turn.
        {#if production.othersWait}The other players here are waiting for you to decide.{/if}
    </p>
    <div class="answers">
        {#if production.othersWait}
            <button type="button" class="rb-button" onclick={() => production.leaveManager()}
                >Not this turn</button
            >
        {/if}
        <button type="button" class="rb-button ink" onclick={() => production.useManager()}
            >Use the manager</button
        >
    </div>
</div>

<style>
    .manager {
        display: grid;
        gap: 8px;
        padding: 6px 0;
    }

    p {
        margin: 0;
        padding: 7px 10px;
        border: 2px solid var(--rb-ink);
        border-radius: 4px;
        font-size: 16px;
        font-weight: 700;
        line-height: 1.15;
        background: var(--rb-paper);
    }

    .answers {
        display: flex;
        gap: 8px;
    }

    .answers button {
        flex: 1;
    }
</style>

<script lang="ts">
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { intoSight } from '../intoSight.js'

    const { production } = getGameSession()
</script>

<div class="manager">
    <p>
        With your manager, the factories here can make twice as much this turn.
        {#if production.othersWait}The other players here need to know before they produce.{/if}
    </p>
    <div class="answers" {@attach intoSight}>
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
    }

    p {
        margin: 0;
        font-size: 16px;
        font-weight: 700;
        line-height: 1.15;
    }

    .answers {
        display: flex;
        gap: 8px;
    }

    .answers button {
        flex: 1;
    }
</style>

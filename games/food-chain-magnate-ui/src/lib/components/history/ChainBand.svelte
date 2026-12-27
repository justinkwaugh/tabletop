<script lang="ts">
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import ChainTag from './ChainTag.svelte'

    let { playerIds, small = false }: { playerIds: string[]; small?: boolean } = $props()

    const session = getGameSession()
    const alone = $derived(playerIds.length === 1 ? session.chain(playerIds[0]) : undefined)
</script>

{#if alone}
    <span class="band" class:small style:background={alone.fill} style:color={alone.ink}>
        <img src={alone.art.logo} alt="" draggable="false" />
        {session.nameOf(playerIds[0])}
    </span>
{:else}
    <span class="band shared" class:small>
        {#each playerIds as playerId (playerId)}<ChainTag {playerId} named={false} />{/each}
    </span>
{/if}

<style>
    .band {
        display: flex;
        align-items: center;
        gap: 7px;
        padding: 3px 8px 3px 4px;
        border-bottom: 1.5px solid var(--fc-ink);
        font-weight: 700;
        overflow-wrap: anywhere;
    }
    .band.small {
        gap: 6px;
        padding: 2px 8px 2px 3px;
        font-size: 13px;
    }
    .band.shared {
        flex-wrap: wrap;
        gap: 3px;
        padding: 3px 8px 3px 4px;
        background: var(--fc-ink);
    }
    img {
        width: 22px;
        height: 22px;
        flex-shrink: 0;
        border: 1.2px solid var(--fc-ink);
        border-radius: 50%;
        background: var(--fc-paper);
        object-fit: cover;
    }
    .small img {
        width: 18px;
        height: 18px;
    }
</style>

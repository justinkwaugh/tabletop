<script lang="ts">
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'

    let { playerId, named = true }: { playerId: string; named?: boolean } = $props()

    const session = getGameSession()
    const chain = $derived(session.chain(playerId))
    const name = $derived(session.nameOf(playerId))
</script>

<span class="tag" title={name}>
    <img src={chain.art.logo} alt="" draggable="false" style:border-color={chain.fill} />
    {#if named}<b>{name}</b>{:else}<span class="sr-only">{name}</span>{/if}
</span>

<style>
    .tag {
        display: inline-flex;
        flex-shrink: 0;
        align-items: center;
        gap: 5px;
        max-width: 100%;
        min-width: 0;
    }
    img {
        width: 22px;
        height: 22px;
        flex-shrink: 0;
        border: 2px solid;
        border-radius: 50%;
        background: var(--fc-paper);
        object-fit: cover;
    }
    b {
        overflow-wrap: anywhere;
    }
</style>

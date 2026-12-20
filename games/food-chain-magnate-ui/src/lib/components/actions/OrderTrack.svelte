<script lang="ts">
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'

    let { pressable = false }: { pressable?: boolean } = $props()

    const session = getGameSession()
    const order = $derived(session.gameState.order)
    const track = $derived(order?.track ?? [])
</script>

<div class="track">
    {#each track as holder, position (position)}
        {@const chain = holder ? session.chain(holder) : undefined}
        {#if chain}
            <span class="stool taken" title={session.nameOf(holder ?? undefined)}>
                <span class="place fc-caps">{position + 1}</span>
                <img src={chain.art.logo} alt={chain.name} draggable="false" />
            </span>
        {:else if pressable}
            <button
                type="button"
                class="stool open"
                disabled={!session.canAct}
                aria-label="Go in place {position + 1}"
                onclick={() => session.chooseOrder(position)}
            >
                <span class="place fc-caps">{position + 1}</span>
            </button>
        {:else}
            <span class="stool"><span class="place fc-caps">{position + 1}</span></span>
        {/if}
    {/each}
</div>

<style>
    .track {
        display: flex;
        gap: 8px;
    }
    .stool {
        position: relative;
        display: flex;
        align-items: center;
        justify-content: center;
        width: 50px;
        height: 50px;
        padding: 0;
        border: 2px solid var(--fc-ink);
        border-radius: 50%;
        background: var(--fc-paper-deep);
        color: var(--fc-ink);
    }
    .stool.open {
        background: var(--fc-mint);
        cursor: pointer;
    }
    .stool.open:disabled {
        cursor: not-allowed;
        opacity: 0.6;
    }
    .stool .place {
        font-size: 22px;
    }
    .stool.taken .place {
        position: absolute;
        top: -6px;
        left: -6px;
        display: flex;
        align-items: center;
        justify-content: center;
        width: 20px;
        height: 20px;
        border-radius: 50%;
        background: var(--fc-ink);
        color: var(--fc-paper);
        font-size: 13px;
    }
    img {
        width: 100%;
        height: 100%;
        border-radius: 50%;
        object-fit: cover;
    }
</style>

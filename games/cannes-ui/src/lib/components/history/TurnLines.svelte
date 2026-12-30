<script lang="ts">
    import type { GameAction } from '@tabletop/common'
    import { deedsOf } from '$lib/history/turnLog.js'
    import DeedView from './DeedView.svelte'

    let { actions, brief = false }: { actions: readonly GameAction[]; brief?: boolean } = $props()

    const deeds = $derived(deedsOf(actions))
</script>

{#if brief}
    {#each deeds as deed, index (index)}
        <span><DeedView {deed} />{index < deeds.length - 1 ? ',' : ''}</span>
    {:else}<span>ended the turn</span>{/each}
{:else}
    <ul>
        {#each deeds as deed, index (index)}<li class="opens"><DeedView {deed} /></li>
        {:else}<li>Nothing yet.</li>{/each}
    </ul>
{/if}

<style>
    ul {
        display: grid;
        gap: 6px;
        margin: 0;
        padding: 0;
        list-style: none;
    }

    span {
        display: inline-flex;
        align-items: center;
    }

    .opens::first-letter {
        text-transform: uppercase;
    }
</style>

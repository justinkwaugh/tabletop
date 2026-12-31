<script lang="ts">
    import type { WaitingSteps } from '$lib/words/planWords.js'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import Fleet from '../ui/Fleet.svelte'

    let { steps }: { steps: readonly WaitingSteps[] } = $props()

    const session = getGameSession()
    const fill = $derived(session.colorOf(session.me?.playerId))
</script>

<ul>
    {#each steps as { transporterId, kind, words }, index (index)}
        <li>
            {#if kind}<Fleet {kind} {fill} width={27} />
            {:else if transporterId !== undefined}<span>New transporter:</span>{/if}
            <span class="words" class:opens={transporterId === undefined}>{words.join(', ')}</span>
        </li>
    {/each}
</ul>

<style>
    ul {
        display: grid;
        gap: 5px;
        width: 100%;
        max-height: 26dvh;
        margin: 0;
        padding: 2px 0;
        overflow-y: auto;
        overscroll-behavior: contain;
        font-size: 15px;
        list-style: none;
    }

    li {
        display: flex;
        gap: 7px;
        align-items: center;
    }

    .words {
        min-width: 0;
    }

    .opens::first-letter {
        text-transform: uppercase;
    }
</style>

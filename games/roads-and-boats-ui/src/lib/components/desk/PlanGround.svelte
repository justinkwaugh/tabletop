<script lang="ts">
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { Phase } from '@tabletop/roads-and-boats'
    import { PHASE_NAMES } from '$lib/words/landWords.js'
    import DeedView from '../history/DeedView.svelte'
    import Clock from '../ui/Clock.svelte'
    import Names from '../ui/Names.svelte'
    import Ground from './Ground.svelte'

    const session = getGameSession()
    const { planning } = session

    const fill = $derived(session.colorOf(session.me?.playerId))
</script>

<Ground label="Still to come">
    <div class="plan">
        <h2>Still to come</h2>
        {#each planning.stillToCome as { phase, waitsFor, deeds, asksFirst }, index (index)}
            <section>
                <div class="until">
                    <Clock size={21} />
                    <span class="whom"
                        >{#if waitsFor.length > 0}Waits for <Names
                                playerIds={waitsFor}
                            />{:else if phase === Phase.Wonder}Waits for your turn{/if}</span
                    >
                    <span class="phase">{PHASE_NAMES[phase]}</span>
                </div>
                <ul>
                    {#each deeds as deed, at (at)}<li><DeedView {deed} {fill} ahead /></li>{/each}
                    {#if asksFirst}<li>You are asked first if somebody lays before you.</li>{/if}
                </ul>
            </section>
        {/each}
    </div>
</Ground>

<style>
    .plan {
        display: flex;
        flex-direction: column;
        gap: 9px;
        padding: 10px 12px 12px;
    }

    h2 {
        margin: 0;
        font-size: 17px;
        font-weight: 800;
        line-height: 1;
    }

    section {
        display: grid;
        gap: 6px;
        padding-top: 8px;
        border-top: 1.5px solid var(--rb-board-low);
    }

    .until {
        display: flex;
        gap: 8px;
        align-items: flex-start;
        font-size: 15px;
        line-height: 21px;
        color: var(--rb-quiet);
    }

    .whom {
        flex: 1;
        min-width: 0;
    }

    .whom :global(b) {
        margin-left: 2px;
    }

    ul {
        display: grid;
        gap: 6px;
        margin: 0;
        padding: 0 0 0 29px;
        font-size: 16px;
        line-height: 1.2;
        list-style: none;
    }

    li > :global(.deed) {
        display: inline-block;
    }

    li > :global(.deed > *) {
        margin-inline: 2px;
        vertical-align: middle;
    }

    li > :global(.deed)::first-letter {
        text-transform: uppercase;
    }
</style>

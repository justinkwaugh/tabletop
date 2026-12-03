<script lang="ts">
    import { RAILROADS } from '@tabletop/prairie-railroads'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { railroadActing, railroadChoice } from '$lib/utils/railroadMarks.js'
    import RailroadCard from './RailroadCard.svelte'

    const gameSession = getGameSession()
</script>

<!-- The six railroads as cards in the platform's end column; the pane scrolls when they do not
     fit. -->
<section class="railroad-pane" aria-label="Railroads">
    <h2 class="title">Railroads</h2>
    {#each RAILROADS as railroad (railroad.id)}
        <RailroadCard
            railroadId={railroad.id}
            acting={railroadActing(gameSession, railroad.id)}
            choice={railroadChoice(gameSession, railroad.id)}
        />
    {/each}
</section>

<style>
    .railroad-pane {
        display: flex;
        flex: 1 1 0;
        flex-direction: column;
        gap: 5px;
        min-height: 0;
        overflow-y: auto;
        padding: 0 4px 8px 2px;
    }

    .title {
        margin: 0;
        padding: 2px 4px 0;
        color: var(--pr-table-ink);
        font-family: 'Prairie Alegreya', Georgia, serif;
        font-size: 15px;
        font-weight: 700;
        letter-spacing: 0.12em;
        text-transform: uppercase;
    }
</style>

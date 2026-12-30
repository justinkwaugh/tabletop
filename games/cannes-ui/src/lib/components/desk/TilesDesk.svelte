<script lang="ts">
    import { tileDefinition } from '@tabletop/cannes'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { tileWords } from '$lib/words/tileWords.js'
    import Rack from './Rack.svelte'

    const session = getGameSession()
    const size = $derived(session.layout.sideways ? 62 : session.layout.compact ? 76 : 104)
    const tile = $derived(session.tile === undefined ? undefined : tileDefinition(session.tile))
</script>

<div class="desk">
    <Rack tiles={session.me?.hand ?? []} {size} />
    <div class="side">
        {#if tile}
            <h3>{tile.name}</h3>
            <p>{tileWords(tile)}</p>
            {#if session.canStore}
                <button type="button" class="cn-key" onclick={() => session.storeTile()}
                    >Store it for 2 days</button
                >
            {/if}
        {/if}
    </div>
</div>

<style>
    .desk {
        display: flex;
        align-items: center;
        gap: 14px;
    }

    .side {
        flex: 1;
        min-width: 0;
    }

    h3 {
        margin: 0 0 2px;
        font: 400 21px/1.15 var(--cn-title);
    }

    p {
        margin: 0;
        font-size: 16px;
        line-height: 1.22;
    }

    p + button {
        margin-top: 7px;
    }

    @container desk (width < 480px) {
        .desk {
            gap: 9px;
        }

        h3 {
            font-size: 18px;
        }

        p {
            font-size: 15px;
            line-height: 1.17;
        }
    }
</style>

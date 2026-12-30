<script lang="ts">
    import { cannesArt } from '$lib/images/art.js'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { CANNES_WORDS, tileWords } from '$lib/words/tileWords.js'
    import { keepsOwnEvents } from '../ownEvents.js'
    import Icon from '../ui/Icon.svelte'
    import TileArt from '../ui/TileArt.svelte'

    const session = getGameSession()
    const { inspected } = $derived(session)
</script>

<div class="holder" {@attach keepsOwnEvents}>
    {#if inspected}
        <div class="note">
            {#if inspected === 'cannes'}<img src={cannesArt} width="96" height="55" alt="" />
            {:else}<TileArt tileId={inspected.tile.id} size={66} turns={inspected.turns} />{/if}
            <div>
                <h3>{inspected === 'cannes' ? 'Cannes' : inspected.tile.name}</h3>
                <p>{inspected === 'cannes' ? CANNES_WORDS : tileWords(inspected.tile)}</p>
            </div>
            <button type="button" aria-label="Close" onclick={() => (session.inspected = undefined)}
                ><Icon name="close" size={20} /></button
            >
        </div>
    {/if}
</div>

<style>
    .holder {
        display: contents;
    }

    .note {
        position: absolute;
        right: 8px;
        bottom: 8px;
        left: 8px;
        display: flex;
        align-items: center;
        gap: 12px;
        max-width: 460px;
        margin-inline: auto;
        padding: 8px 46px 9px 11px;
        border: 2px solid var(--cn-ink);
        border-radius: 5px;
        color: var(--cn-ink);
        background: var(--cn-paper);
        pointer-events: auto;
    }

    h3 {
        margin: 0 0 1px;
        font: 400 20px/1.15 var(--cn-title);
    }

    p {
        margin: 0;
        font-size: 16px;
        line-height: 1.22;
    }

    button {
        position: absolute;
        top: 0;
        right: 0;
        display: grid;
        place-items: center;
        width: 44px;
        height: 44px;
    }
</style>

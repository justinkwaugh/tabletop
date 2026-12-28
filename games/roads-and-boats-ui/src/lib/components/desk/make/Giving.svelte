<script lang="ts">
    import { TRANSPORTER_NAMES, type TransporterKind } from '@tabletop/roads-and-boats'
    import { NEW_ONE } from '$lib/model/productionDesk.svelte.js'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { transporterWords } from '$lib/words/landWords.js'
    import Bed from '../../ui/Bed.svelte'
    import Fleet from '../../ui/Fleet.svelte'
    import { intoSight } from '../intoSight.js'

    // At the limit something has to go to make room for the new transporter.
    let { made }: { made: TransporterKind } = $props()

    const session = getGameSession()
    const { production } = session
    const fill = $derived(session.colorOf(session.me?.playerId))
</script>

<div class="giving" role="group" aria-label="Choose the transporter to give up" {@attach intoSight}>
    {#each production.toRetire ?? [] as one (one.id)}
        <button
            type="button"
            aria-label="Give up the {transporterWords(one)}"
            onclick={() => production.retire(one.id)}
        >
            <Fleet kind={one.kind} {fill} width={46} />
            <Bed transporter={one} slot={15} />
        </button>
    {/each}
    {#if production.mayScrap}
        <button
            type="button"
            aria-label="Give up the new {TRANSPORTER_NAMES[made]}"
            onclick={() => production.retire(NEW_ONE)}
        >
            <Fleet kind={made} {fill} width={46} />
            <b>The new one</b>
        </button>
    {/if}
</div>

<style>
    .giving {
        display: flex;
        flex-wrap: wrap;
        justify-content: center;
        gap: 8px;
    }

    button {
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: flex-end;
        gap: 4px;
        min-width: 70px;
        min-height: 78px;
        padding: 6px 7px 8px;
        border: 2px solid var(--rb-ink);
        border-radius: 4px;
        background: var(--rb-paper);
        touch-action: manipulation;
    }

    button:focus-visible {
        outline: 3px solid #fff;
        outline-offset: 1px;
    }

    b {
        font-size: 14px;
        font-weight: 800;
        line-height: 1;
    }
</style>

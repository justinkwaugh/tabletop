<script lang="ts">
    import { fade } from 'svelte/transition'
    import { PHASES, TransporterKind, phaseRank } from '@tabletop/roads-and-boats'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { PHASE_NAMES } from '$lib/words/landWords.js'
    import Fleet from './ui/Fleet.svelte'
    import Name from './ui/Name.svelte'

    const session = getGameSession()
    const { herald } = session

    const { notice } = $derived(herald)
    const at = $derived(notice ? phaseRank(notice.phase) : -1)
</script>

<div class="place" class:compact={session.compact} role="status" {@attach herald.attach}>
    {#if notice}
        <div class="notice" out:fade={{ duration: 220 }} {@attach herald.attachCard}>
            <p>
                <b>Turn {notice.turn}</b>
                {#if notice.playerId}<Name playerId={notice.playerId} />{/if}
            </p>
            <ol aria-label={PHASE_NAMES[notice.phase]}>
                {#each PHASES as phase, index (phase)}
                    <li class:past={index < at} class:now={index === at} aria-hidden="true">
                        <i></i><span>{PHASE_NAMES[phase]}</span>
                    </li>
                {/each}
                <li class="walker" aria-hidden="true" {@attach herald.attachWalker}>
                    <Fleet
                        kind={TransporterKind.Donkey}
                        fill={session.colorOf(notice.playerId ?? session.me?.playerId)}
                        width={40}
                    />
                </li>
            </ol>
        </div>
    {/if}
</div>

<style>
    .place {
        position: absolute;
        inset: 14px 0 auto;
        display: flex;
        justify-content: center;
        pointer-events: none;
    }

    /* Under the buttons in the corners. */
    .place.compact {
        top: 62px;
    }

    .notice {
        box-sizing: border-box;
        width: min(400px, 100% - 16px);
        padding: 9px 6px 10px;
        border: 2.5px solid var(--rb-ink);
        border-radius: 5px;
        color: var(--rb-ink);
        background: var(--rb-paper);
    }

    p {
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 10px;
        margin: 0;
        padding: 0 8px;
        font-size: 16px;
    }

    p b {
        flex: none;
        font: 900 27px/1 var(--rb-cut);
    }

    ol {
        position: relative;
        display: grid;
        grid-template-columns: repeat(4, 1fr);
        margin: 0;
        padding: 40px 0 0;
        list-style: none;
    }

    li {
        position: relative;
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 3px;
        font-size: 15px;
        font-weight: 700;
        line-height: 17px;
        letter-spacing: 0.03em;
        color: var(--rb-quiet);
    }

    li + li:not(.walker)::before {
        position: absolute;
        top: 3px;
        right: 50%;
        width: 100%;
        height: 8px;
        border-block: 2px solid var(--rb-ink);
        background: var(--rb-board);
        content: '';
    }

    i {
        z-index: 1;
        width: 14px;
        height: 14px;
        border: 2px solid var(--rb-ink);
        border-radius: 50%;
        background: var(--rb-paper);
    }

    .past i,
    li:is(.past, .now)::before {
        background: var(--rb-off);
    }

    .now {
        font-weight: 800;
        color: var(--rb-ink);
    }

    .now i {
        background: var(--rb-ink);
    }

    .walker > :global(svg) {
        align-self: flex-start;
        margin-left: -23px;
    }

    .walker {
        position: absolute;
        top: 0;
        left: 0;
        width: 100%;
    }
</style>

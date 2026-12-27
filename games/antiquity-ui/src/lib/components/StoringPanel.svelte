<script lang="ts">
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { GOOD_NAMES } from '$lib/words/goodWords.js'
    import GoodToken from './GoodToken.svelte'
    import PanelFrame from './PanelFrame.svelte'

    const session = getGameSession()
    const { burden } = session

    const left = $derived(burden.room - burden.kept)
</script>

{#snippet head()}
    <p class="note">
        The rest is lost. {#if left > 0}<b>Choose {left} more.</b>{:else}<b>Your stores are full.</b
            >{/if}
    </p>
{/snippet}

{#snippet foot()}
    <button
        type="button"
        class="aq-button go wide"
        disabled={left !== 0 || session.busy}
        onclick={() => burden.store()}>{session.compact ? 'Store' : 'Store these goods'}</button
    >
{/snippet}

<PanelFrame title="Choose {burden.room} goods to keep" {head} {foot}>
    <ul>
        {#each burden.goods as { good, held, kept } (good)}
            <li>
                <GoodToken {good} size={session.compact ? 30 : 32} />
                <b class="name">{GOOD_NAMES[good]}</b>
                <button
                    type="button"
                    disabled={kept === 0}
                    aria-label="Keep one {GOOD_NAMES[good]} fewer"
                    onclick={() => burden.keepFewer(good)}>−</button
                >
                <span class="kept" aria-label="{kept} of {held} kept"
                    ><b class:some={kept > 0}>{kept}</b>/{held}</span
                >
                <button
                    type="button"
                    disabled={kept === held || left === 0}
                    aria-label="Keep one {GOOD_NAMES[good]} more"
                    onclick={() => burden.keepMore(good)}>+</button
                >
            </li>
        {/each}
    </ul>
</PanelFrame>

<style>
    .note {
        margin: 4px 0 0;
    }

    ul {
        margin: 0;
        padding: 0 4px;
        list-style: none;
    }

    li {
        display: grid;
        grid-template-columns: auto 1fr 38px 52px 38px;
        align-items: center;
        gap: 6px;
        padding: 5px 0;
        border-bottom: 1px solid var(--aq-rule);
        font-size: 17px;
    }

    button:not(.aq-button) {
        height: 36px;
        border: 1.5px solid var(--aq-ink);
        border-radius: 3px;
        font-size: 21px;
        font-weight: 700;
        line-height: 1;
        background: var(--aq-paper-bright);
    }

    button:not(.aq-button):disabled {
        border-color: var(--aq-rule);
        color: var(--aq-ink-off);
        background: transparent;
    }

    .kept {
        font-size: 17px;
        text-align: center;
        white-space: nowrap;
        color: var(--aq-ink-quiet);
    }

    .kept b {
        font-size: 21px;
        color: var(--aq-ink-off);
    }

    .kept .some {
        color: var(--aq-ink);
    }

    @container game (width < 780px) {
        ul {
            display: grid;
            grid-template-columns: repeat(5, 1fr);
            gap: 2px 6px;
            padding: 0;
        }

        li {
            grid-template-columns: 1fr 1fr;
            justify-items: center;
            gap: 2px 3px;
            padding: 3px 0;
            border: 0;
        }

        .name {
            display: none;
        }

        .kept {
            grid-row: 1;
            grid-column: 2;
            font-size: 15.5px;
        }

        .kept b {
            font-size: 19px;
        }

        button:not(.aq-button) {
            width: 100%;
        }
    }

    /* Beside the board, on a phone on its side. */
    @container dock (width < 300px) {
        ul {
            grid-template-columns: repeat(3, 1fr);
        }
    }

    @container dock (width < 190px) {
        ul {
            grid-template-columns: 1fr 1fr;
        }

        .wide {
            padding-inline: 4px;
        }
    }
</style>

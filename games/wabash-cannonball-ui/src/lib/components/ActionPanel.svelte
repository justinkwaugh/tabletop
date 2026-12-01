<script lang="ts">
    import { Decision } from '@tabletop/wabash-cannonball'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { RAILROAD_STYLE } from '$lib/utils/railroadStyle.js'
    import DecisionButton from './DecisionButton.svelte'
    import RailroadBadge from './RailroadBadge.svelte'
    import ShareCertificate from './ShareCertificate.svelte'

    const gameSession = getGameSession()
</script>

<div class="panel">
    {#if gameSession.expansion}
        {@const expansion = gameSession.expansion}
        <h2>
            Build {RAILROAD_STYLE[expansion.railroadId].short} track ({expansion.tracksLeft} left)
        </h2>
        <p class="sub">
            <RailroadBadge railroadId={expansion.railroadId} />
            Treasury ${expansion.treasury} · Income ${expansion.income}
        </p>
        <div class="buttons">
            <button
                type="button"
                class="plain"
                disabled={!gameSession.canAct}
                onclick={() => gameSession.endExpansion()}>End expansion</button
            >
        </div>
    {:else if gameSession.stagedDecision === Decision.Capitalization}
        <h2>Choose a share to offer</h2>
        <div class="buttons">
            {#each gameSession.shareOffers as offer (offer.railroadId)}
                <button
                    type="button"
                    class="offer"
                    disabled={!gameSession.canAct}
                    onclick={() => gameSession.capitalize(offer.railroadId)}
                >
                    <ShareCertificate railroadId={offer.railroadId} size="small" />
                    <small>min ${offer.minimum}</small>
                </button>
            {/each}
            <button
                type="button"
                class="plain"
                disabled={!gameSession.canAct}
                onclick={() => gameSession.capitalize()}>Offer no share</button
            >
        </div>
    {:else if gameSession.stagedDecision === Decision.Development}
        <h2>Choose a hex to develop</h2>
        <div class="buttons">
            <button
                type="button"
                class="plain"
                disabled={!gameSession.canAct}
                onclick={() => gameSession.develop()}>Develop nothing</button
            >
        </div>
    {:else if gameSession.stagedDecision === Decision.Expansion}
        <h2>Choose a railroad to build</h2>
        <div class="buttons">
            {#each gameSession.expandChoices as choice (choice.railroadId)}
                <button
                    type="button"
                    class="railroad"
                    disabled={!gameSession.canAct}
                    onclick={() => gameSession.expand(choice.railroadId)}
                >
                    <RailroadBadge railroadId={choice.railroadId} />
                    <span>Treasury ${choice.treasury} · {choice.cubesLeft} cubes left</span>
                </button>
            {/each}
            <button
                type="button"
                class="plain"
                disabled={!gameSession.canAct}
                onclick={() => gameSession.expand()}>Build nothing</button
            >
        </div>
    {:else if gameSession.choosingDecision}
        <h2>Choose a Decision</h2>
        <div class="buttons decisions">
            {#each gameSession.decisions as view (view.decision)}
                <DecisionButton
                    {view}
                    disabled={!gameSession.canAct}
                    onchoose={() => gameSession.chooseDecision(view.decision)}
                />
            {/each}
        </div>
    {/if}
</div>

<style>
    .panel {
        padding: 10px 14px 12px;
    }

    h2 {
        margin: 0 0 8px;
        font-size: 16px;
        font-weight: 700;
    }

    .sub {
        display: flex;
        gap: 8px;
        align-items: center;
        margin: -2px 0 10px;
        color: var(--wc-ink-soft);
    }

    .buttons {
        display: flex;
        flex-wrap: wrap;
        gap: 8px;
        align-items: stretch;
    }

    button {
        min-height: 34px;
        border-radius: 8px;
        color: var(--wc-ink);
        font-weight: 600;
    }

    /* While a save is in flight, until the table can take the next choice. */
    button:disabled {
        color: var(--wc-disabled);
        cursor: default;
    }

    .plain {
        padding: 0 14px;
        border: 1.5px solid var(--wc-ink);
        background: var(--wc-panel);
    }

    .offer,
    .railroad {
        display: flex;
        gap: 8px;
        align-items: center;
        padding: 4px 10px;
        border: 2px dashed var(--wc-gold);
        background: var(--wc-gold-fill);
    }

    .offer {
        flex-direction: column;
        gap: 2px;
    }

    .offer small {
        color: var(--wc-ink-soft);
        font-size: 12px;
    }

    @media (max-width: 639px) {
        .panel {
            padding: 8px 10px 10px;
        }

        .decisions {
            flex-direction: column;
        }
    }
</style>

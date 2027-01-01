<script lang="ts">
    import type { Snippet } from 'svelte'
    import { PyramidSize } from '@tabletop/card-territory'
    import { asPyramidColor } from '../board/placement.js'
    import { getTableSession } from '../model/tableContext.svelte.js'
    import GuideButton from './GuideButton.svelte'
    import PyramidGlyph from './PyramidGlyph.svelte'
    import ReversalControls from './ReversalControls.svelte'
    import TurnWords from './TurnWords.svelte'

    // The panel over the board, washed in the colour whose turn it is: whose turn, the ways back
    // and the title's rules along its heading, and the title's prompt under it. `small` draws its
    // pyramid on the heading's line, for a phone.
    let { guide, small, children }: { guide: Snippet; small: boolean; children: Snippet } = $props()

    const session = getTableSession()
    const faction = $derived(
        session.bidding || session.gameState.result
            ? undefined
            : (session.actingFaction ??
                  session.gameState.factions.find(
                      (each) => each.playerId === session.gameState.activePlayerIds[0]
                  ))
    )
</script>

<div
    class={['turn-panel', faction && 'has-turn']}
    style:--faction={faction ? session.swatchOf(faction.color) : 'transparent'}
>
    {#if faction}
        <span class="figure"
            ><PyramidGlyph
                color={asPyramidColor(faction.color)}
                size={PyramidSize.Large}
                height={small ? 20 : 42}
            /></span
        >
    {/if}
    <div class="heading">
        <TurnWords />
        <div class="ways">
            <ReversalControls />
            <GuideButton {guide} />
        </div>
    </div>
    <div class="prompt">{@render children()}</div>
</div>

<style>
    .turn-panel {
        position: relative;
        display: grid;
        grid-template-columns: auto minmax(0, 1fr);
        column-gap: 6px;
        padding: 4px 8px 6px 12px;
        border: 1px solid var(--ct-panel-edge);
        border-radius: 10px;
        overflow: hidden;
        color: var(--ct-table-ink);
        background:
            linear-gradient(
                100deg,
                color-mix(in srgb, var(--faction) 34%, transparent) 0,
                color-mix(in srgb, var(--faction) 10%, transparent) 35%,
                transparent 65%
            ),
            var(--ct-panel);
        box-shadow: var(--ct-panel-shadow);
    }

    .has-turn::before {
        content: '';
        position: absolute;
        inset: 0 auto 0 0;
        width: 6px;
        background: var(--faction);
        box-shadow: inset -1px 0 0 rgb(214 181 104 / 0.5);
    }

    .figure {
        grid-area: 1 / 1 / span 2;
        align-self: center;
        padding: 0 4px;
    }

    .heading {
        grid-area: 1 / 2;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        min-height: 28px;
        font-size: 19px;
        line-height: 1.25;
        letter-spacing: 0.02em;
    }

    .ways {
        display: flex;
        flex-shrink: 0;
        align-items: center;
        gap: 4px;
    }

    .prompt {
        grid-area: 2 / 1 / 3 / 3;
        min-width: 0;
    }
    .has-turn .prompt {
        grid-column-start: 2;
    }

    @media (max-width: 639px),
        (max-height: 520px) and (orientation: landscape) and (pointer: coarse) {
        .turn-panel {
            column-gap: 5px;
            padding: 3px 6px 4px 10px;
        }

        /* The pyramid and the ways back stand on the heading's line, and the prompt has the panel's
           whole width under it. */
        .figure {
            grid-area: 1 / 1;
            padding: 0;
        }
        .heading {
            min-height: 0;
            height: 22px;
            font-size: 15.5px;
        }
        .ways {
            gap: 0;
        }
        .prompt,
        .has-turn .prompt {
            grid-column-start: 1;
        }
    }
</style>

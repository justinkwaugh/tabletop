<script lang="ts">
    import type { Snippet } from 'svelte'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'

    let {
        title,
        head,
        aside,
        children,
        brief,
        foot,
        tabs,
        page = '',
        sideways = false,
        steady = false,
        least = 0
    }: {
        title: string
        head?: Snippet
        aside?: Snippet
        children?: Snippet
        // What a phone says in place of the head and children.
        brief?: Snippet
        // The way on: at the foot, on a phone in the top right corner.
        foot?: Snippet
        // On a phone, along the edge the panel shares with what they open.
        tabs?: Snippet
        // Names what the body shows: another page opens at its beginning.
        page?: string
        sideways?: boolean
        // Holds the top at the height of its usual fullest, so what lies below does not move.
        steady?: boolean
        // The same for the whole panel on a phone, in pixels.
        least?: number
    } = $props()

    const session = getGameSession()
</script>

{#snippet top()}
    <div class="top">
        <h2>{title}</h2>
        {@render aside?.()}
    </div>
{/snippet}

{#snippet body()}
    <div class="body">
        {#key page}
            <div class="flow" class:sideways>{@render children?.()}</div>
        {/key}
    </div>
{/snippet}

<section class="panel" style:--least="{least}px">
    {#if session.compact}
        <div class="sheet" class:tabbed={tabs}>
            <div class="told">
                {#if foot}<div class="ways">{@render foot()}</div>{/if}
                <header>
                    {@render top()}
                    {#if !brief}{@render head?.()}{/if}
                </header>
                {#if brief}
                    <div class="brief">{@render brief()}</div>
                {:else if children}
                    {@render body()}
                {/if}
            </div>
            {@render tabs?.()}
        </div>
    {:else}
        <div class="sheet">
            <header class:steady>
                {@render top()}
                {@render head?.()}
            </header>
            {#if children}{@render body()}{/if}
            {#if foot}<footer>{@render foot()}</footer>{/if}
        </div>
    {/if}
</section>

<style>
    .panel {
        display: flex;
        min-width: 0;
        min-height: 0;
        height: 100%;
        padding: 4px;
        border: 1px solid #17120d;
        color: var(--aq-ink);
        background: var(--aq-paper);
    }

    .sheet {
        display: flex;
        flex-direction: column;
        flex: 1;
        min-width: 0;
        min-height: 0;
        border: 1px solid var(--aq-ink);
    }

    header {
        flex: none;
        padding: 9px 13px 10px;
        border-bottom: 1px solid var(--aq-rule);
    }

    .top {
        display: flex;
        align-items: baseline;
        justify-content: space-between;
        gap: 10px;
    }

    header.steady {
        display: flex;
        flex-direction: column;
        min-height: 176px;
    }

    h2 {
        margin: 0;
        font-family: var(--aq-display);
        font-size: 21px;
        font-weight: 600;
        font-variation-settings: 'opsz' 11;
        line-height: 1.15;
        text-wrap: balance;
    }

    .body {
        container: offers / size;
        flex: 1;
        min-height: 0;
    }

    .flow {
        height: 100%;
        padding: 6px 9px 8px;
        overflow-y: auto;
        overscroll-behavior: contain;
        scrollbar-width: thin;
        scrollbar-color: var(--aq-rule) transparent;
    }

    footer {
        flex: none;
        padding: 9px 13px 11px;
        border-top: 1px solid var(--aq-rule);
    }

    @container game (width < 780px) {
        .panel {
            height: auto;
            min-height: var(--least);
            padding: 0;
            border: 0;
        }

        .sheet {
            border: 0;
        }

        .told {
            display: flow-root;
            flex: 1;
            padding: 6px 12px 7px;
            font-size: 14.5px;
            line-height: 1.22;
        }

        /* What is said runs around it: the title and one line beside it, the rest below. */
        .ways {
            float: right;
            margin-left: 10px;
        }

        .ways :global(.wide) {
            width: auto;
            min-height: 44px;
        }

        header {
            padding: 3px 0;
            border-bottom: 0;
        }

        h2 {
            font-size: 18.5px;
        }

        .body {
            clear: both;
            container-type: normal;
            overflow-y: auto;
            max-height: 190px;
            overscroll-behavior: contain;
        }

        .flow {
            height: auto;
            padding: 2px 0;
            overflow: visible;
        }
    }

    /* A phone on its side: the panel stands beside the board, and its way on is always in sight. */
    @media (height < 480px) and (orientation: landscape) {
        .panel {
            min-height: 0;
        }
    }

    @container dock (width < 300px) {
        .told {
            display: flex;
            flex-direction: column;
            padding-block: 3px 0;
        }

        h2 {
            font-size: 16.5px;
            line-height: 1.08;
        }

        .body {
            max-height: none;
        }

        .ways {
            position: sticky;
            bottom: 0;
            display: flex;
            order: 1;
            margin: auto 0 0;
            padding-block: 3px 5px;
            background: var(--aq-paper);
        }

        .ways > :global(*) {
            flex: 1;
        }
    }

    /* The board is to the left there, and so are the tabs. */
    @media (height < 480px) and (orientation: landscape) {
        .tabbed {
            display: grid;
            grid-template: auto 1fr auto / auto minmax(0, 1fr);
        }

        .tabbed .told {
            display: contents;
        }

        .tabbed header,
        .tabbed .brief {
            grid-column: 1 / -1;
            padding-inline: 12px;
        }

        .tabbed header {
            padding-top: 4px;
        }

        .tabbed .brief {
            padding-bottom: 4px;
            font-size: 14.5px;
            line-height: 1.22;
        }

        .tabbed .ways {
            grid-area: 3 / 2;
            align-items: flex-end;
            margin: 0;
            padding: 0 12px 6px;
        }

        @container dock (width < 190px) {
            .tabbed .ways {
                padding-inline: 5px;
            }

            .tabbed .ways > :global(.main) {
                min-width: 0;
                padding-inline: 3px;
            }
        }
    }

    @container offers (height < 205px) {
        .sideways {
            display: flex;
            align-items: stretch;
            overflow: auto hidden;
            scrollbar-width: none;
        }
    }
</style>

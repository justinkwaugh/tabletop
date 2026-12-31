<script lang="ts">
    import type { Snippet } from 'svelte'

    let {
        name,
        gist,
        shape,
        end,
        person = false,
        held = false,
        off = false,
        disabled = false,
        onclick
    }: {
        name: string
        gist: string | Snippet
        shape: Snippet
        end?: Snippet
        person?: boolean
        held?: boolean
        off?: boolean
        disabled?: boolean
        onclick?: () => void
    } = $props()
</script>

{#snippet content()}
    <span class="shape">{@render shape()}</span>
    <span class="told">
        <b>{name}</b>
        <span class="gist"
            >{#if typeof gist === 'string'}{gist}{:else}{@render gist()}{/if}</span
        >
    </span>
    {#if end}<span class="end">{@render end()}</span>{/if}
{/snippet}

{#if onclick}
    <button
        type="button"
        class="row"
        class:person
        class:held
        class:off
        aria-pressed={held}
        {disabled}
        {onclick}>{@render content()}</button
    >
{:else}
    <div class="row" class:person class:off>{@render content()}</div>
{/if}

<style>
    .row {
        display: grid;
        grid-template-columns: 92px minmax(0, 1fr) auto;
        align-items: center;
        gap: 12px;
        width: 100%;
        min-height: 60px;
        padding: 6px 5px;
        border-bottom: 1px solid var(--aq-list-line);
        color: var(--aq-list-text);
        text-align: left;
        line-height: 1.2;
    }

    .row:last-child {
        border-bottom: 0;
    }

    .shape {
        display: grid;
        place-items: center;
    }

    b {
        display: block;
        font-family: var(--aq-display);
        font-size: 18px;
        font-weight: 600;
        font-variation-settings: 'opsz' 9;
        line-height: 1.15;
    }

    .person b {
        overflow: hidden;
        font-family: var(--aq-body);
        font-size: 17px;
        font-weight: 700;
        text-overflow: ellipsis;
        white-space: nowrap;
    }

    .gist {
        font-size: 14.5px;
        color: var(--aq-list-quiet);
    }

    .end {
        display: flex;
        flex-direction: column;
        align-items: flex-end;
        gap: 2px;
        max-width: var(--aq-list-end, 92px);
        font-size: 15px;
        font-weight: 700;
        line-height: 1.15;
        text-align: right;
    }

    .off {
        color: var(--aq-list-off);
    }

    .off .gist {
        color: inherit;
    }

    .off .shape {
        opacity: 0.5;
    }

    .held {
        color: var(--aq-ink);
        background: var(--aq-paper-bright);
        outline: 2px solid var(--aq-ink);
        outline-offset: -1px;
    }

    @media (hover: hover) {
        button:not(.held, :disabled):hover {
            background: var(--aq-list-hover);
        }
    }

    /* Beside its panel, on a phone on its side. */
    @container stage (width < 340px) {
        .row {
            grid-template-columns: 58px minmax(0, 1fr) auto;
            gap: 10px;
        }

        .shape :global(.icon) {
            max-width: 100%;
            height: auto;
        }

        .end {
            max-width: 66px;
        }
    }

    @container offers (height < 205px) {
        .row {
            display: flex;
            flex-direction: column;
            justify-content: flex-end;
            gap: 2px;
            width: auto;
            min-width: 104px;
            max-width: 190px;
            min-height: 0;
            padding-block: 0;
            border: 0;
            text-align: center;
        }

        .shape :global(.icon) {
            width: auto;
            height: auto;
            max-width: 92px;
            max-height: 38px;
        }

        b {
            font-size: 15.5px;
            white-space: nowrap;
        }

        .told {
            max-width: 100%;
        }

        .row:not(.person) .gist {
            display: none;
        }

        .end {
            align-items: center;
            max-width: none;
            text-align: center;
        }
    }
</style>

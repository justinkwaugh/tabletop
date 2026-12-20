<script lang="ts">
    import type { Snippet } from 'svelte'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import {
        cardMarks,
        departmentOf,
        portraitOf,
        shortName,
        type CardId,
        type Payer
    } from '$lib/utils/staff.js'

    let {
        card,
        owner,
        count = 1,
        note,
        noteIcon,
        caution,
        chosen = false,
        dim = false,
        struck = false,
        disabled = false,
        label,
        onpress,
        corner,
        asPrinted = false
    }: {
        card: CardId
        owner?: Payer
        count?: number
        note?: string
        noteIcon?: Snippet
        caution?: string
        chosen?: boolean
        dim?: boolean
        struck?: boolean
        disabled?: boolean
        label?: string
        onpress?: () => void
        corner?: Snippet
        asPrinted?: boolean
    } = $props()

    const department = $derived(departmentOf(card))
    const name = $derived(shortName(card))
    const session = getGameSession()
    const marks = $derived(cardMarks(card, asPrinted ? undefined : (owner ?? session.me)))
</script>

{#snippet face()}
    <span class="art">
        <img src={portraitOf(card)} alt="" draggable="false" />
        {#if marks.limited}<span class="mark single" title="One per chain">1x</span>{/if}
        {#if marks.salaried}<span class="mark salary" title="Draws a salary">$</span>{/if}
    </span>
    <span class="name" style:background={department.fill} style:color={department.ink}>{name}</span>
    {#if note}
        <span class="note"
            >{#if noteIcon}<span class="note-icon">{@render noteIcon()}</span
                >{/if}{note}{#if caution}<span class="caution">{caution}</span>{/if}</span
        >
    {/if}
    {#if count > 1}<span class="fc-count many">×{count}</span>{/if}
    {#if corner}<span class="corner">{@render corner()}</span>{/if}
    {#if struck}
        <svg class="strike" viewBox="0 0 10 10" preserveAspectRatio="none" aria-hidden="true">
            <path d="M1 1L9 9M9 1L1 9"></path>
        </svg>
    {/if}
{/snippet}

{#if onpress}
    <button
        type="button"
        class="staff"
        class:chosen
        class:dim
        aria-pressed={chosen}
        aria-label={label ?? name}
        {disabled}
        onclick={onpress}
    >
        {@render face()}
    </button>
{:else}
    <span class="staff" class:chosen class:dim>
        {@render face()}
    </span>
{/if}

<style>
    .staff {
        position: relative;
        display: inline-flex;
        flex-direction: column;
        flex-shrink: 0;
        width: var(--staff-width, 66px);
        padding: 0;
        border: 1.5px solid var(--fc-ink);
        border-radius: 6px;
        background: #fdf6e3;
        color: var(--fc-ink);
        text-align: center;
        vertical-align: top;
    }
    button.staff {
        cursor: pointer;
    }
    button.staff:disabled {
        cursor: not-allowed;
    }
    .art {
        position: relative;
        display: block;
        aspect-ratio: var(--staff-art, 220 / 118);
        overflow: hidden;
        border-radius: 4.5px 4.5px 0 0;
    }
    .art img {
        display: block;
        width: 100%;
        height: 100%;
        object-fit: cover;
    }
    .mark {
        position: absolute;
        bottom: 0;
        display: flex;
        align-items: center;
        justify-content: center;
        height: 14px;
        border: 1px solid var(--fc-ink);
        color: var(--fc-paper);
        font-family: var(--fc-caps);
        font-size: 10px;
        font-weight: 700;
        line-height: 1;
    }
    .single {
        left: 0;
        width: 17px;
        height: 17px;
        border-color: var(--fc-paper);
        border-radius: 50%;
        background: var(--fc-ink);
        font-size: 10.5px;
        letter-spacing: 0;
    }
    .salary {
        right: 0;
        width: 17px;
        height: 17px;
        border-radius: 50%;
        background: var(--fc-mustard);
        color: var(--fc-ink);
        font-size: 11.5px;
    }
    .name {
        display: flex;
        flex: 1 0 auto;
        align-items: center;
        justify-content: center;
        min-height: var(--staff-name-height, 27px);
        padding: 2px 2px;
        border-top: 1.5px solid var(--fc-ink);
        border-radius: 0 0 4.5px 4.5px;
        font-family: var(--fc-caps);
        font-size: var(--staff-name-size, 10.5px);
        font-weight: 700;
        letter-spacing: 0.03em;
        line-height: 1;
        text-transform: uppercase;
        text-wrap: balance;
    }
    .staff:has(.note) .name {
        flex: none;
        border-radius: 0;
    }
    .note {
        flex: 1 0 auto;
        padding: 2px 2px 3px;
        border-top: 1.5px solid var(--fc-ink);
        font-size: 10.5px;
        font-weight: 600;
        line-height: 1.05;
        text-wrap: balance;
        white-space: pre-line;
    }
    .note-icon {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        width: 13px;
        height: 13px;
        margin-right: 2px;
        vertical-align: -2px;
    }
    .caution {
        display: block;
        margin-top: 2px;
        color: var(--fc-red-deep);
    }
    .many {
        position: absolute;
        top: -7px;
        right: -7px;
        border: 1.5px solid var(--fc-paper);
    }
    .corner {
        position: absolute;
        top: -7px;
        left: -7px;
        display: flex;
    }
    .chosen {
        outline: 3px solid var(--fc-mustard);
        outline-offset: 1px;
    }
    .dim {
        opacity: 0.45;
    }
    .strike {
        position: absolute;
        inset: 0;
        width: 100%;
        height: 100%;
        pointer-events: none;
    }
    .strike path {
        stroke: var(--fc-red);
        stroke-width: 4px;
        stroke-linecap: round;
        vector-effect: non-scaling-stroke;
        fill: none;
    }
</style>

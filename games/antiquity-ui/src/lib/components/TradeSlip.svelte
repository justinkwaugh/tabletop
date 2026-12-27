<script lang="ts">
    import type { Snippet } from 'svelte'

    let { head, give, get, foot }: { head?: Snippet; give: Snippet; get: Snippet; foot?: Snippet } =
        $props()
</script>

<div class="slip">
    {#if head}<div class="head">{@render head()}</div>{/if}
    <div class="sides">
        <div class="side">
            <span class="label">You give</span>
            <div class="goods">{@render give()}</div>
        </div>
        <div class="side">
            <span class="label">You get</span>
            <div class="goods">{@render get()}</div>
        </div>
    </div>
    {#if foot}<div class="foot">{@render foot()}</div>{/if}
</div>

<style>
    .slip {
        border: 1px solid var(--aq-ink);
        font-size: 15.5px;
        line-height: 1.25;
        color: var(--aq-ink);
        background: var(--aq-paper-bright);
    }

    .head {
        padding: 6px 10px 5px;
        border-bottom: 1px solid var(--aq-rule);
    }

    .sides {
        display: grid;
        grid-template-columns: 1fr 1fr;
    }

    .side {
        min-width: 0;
        padding: 5px 10px 9px;
    }

    .side + .side {
        border-left: 1px solid var(--aq-rule);
    }

    .label {
        font-size: 14.5px;
        color: var(--aq-ink-quiet);
    }

    .goods {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 4px;
        min-height: 32px;
        margin-top: 2px;
    }

    .foot {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: flex-end;
        gap: 8px;
        padding: 0 10px 9px;
    }

    /* Low enough for its answers to stay in sight. */
    @container offers (height < 205px) {
        .side {
            display: flex;
            align-items: center;
            gap: 8px;
            padding-block: 4px;
        }

        .label {
            flex: none;
        }

        .goods {
            margin: 0;
        }

        .foot {
            padding-bottom: 5px;
        }
    }
</style>

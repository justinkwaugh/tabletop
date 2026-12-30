<script lang="ts">
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'

    let {
        name,
        held,
        income = 0,
        stacked = false
    }: { name: string; held?: number; income?: number; stacked?: boolean } = $props()

    const { layout } = getGameSession()
    const amount = $derived.by(() => {
        if (held === undefined || income === 0) return held
        return held === 0 ? `+${income}` : `${held}+${income}`
    })
</script>

<span
    class="head"
    class:stacked
    class:short={layout.compact || layout.fine}
    class:rows={layout.compact}
    class:tiny={layout.small && !layout.sideways}
    ><span>{name}</span>{#if amount !== undefined}<b class:none={amount === 0}>{amount}</b
        >{/if}</span
>

<style>
    .head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 4px;
        font-size: 15px;
        font-weight: 600;
        line-height: 19px;
        white-space: nowrap;
    }

    .stacked:not(.rows) {
        display: grid;
        gap: 2px;
        justify-items: start;
    }

    b {
        min-width: 21px;
        padding: 0 5px;
        border-radius: 10px;
        font-size: 16px;
        text-align: center;
        color: var(--cn-light);
        background: var(--cn-ink);
    }

    .short {
        font-size: 14px;
        line-height: 17px;
    }

    .short b {
        min-width: 18px;
        padding: 0 4px;
        font-size: 14px;
    }

    b.none.none {
        min-width: 0;
        padding: 0 2px;
        color: var(--cn-quiet);
        background: none;
    }

    .rows {
        font-size: 13px;
        line-height: 16px;
    }

    .rows.stacked {
        flex: 1;
        padding-right: 5px;
    }

    .tiny {
        font-size: 12px;
    }

    .tiny.stacked {
        gap: 2px;
        padding-right: 0;
    }
</style>

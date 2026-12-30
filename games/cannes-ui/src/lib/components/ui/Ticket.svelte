<script lang="ts" module>
    const COLORS = [
        { from: 50, color: '#8fd6e8' },
        { from: 10, color: '#cbdd6f' },
        { from: 5, color: '#f4c22c' },
        { from: 0, color: '#f1e5ae' }
    ]
</script>

<script lang="ts">
    let { profit, size = 'small' }: { profit: number; size?: 'small' | 'large' } = $props()

    const color = $derived((COLORS.find(({ from }) => profit >= from) ?? COLORS[3]).color)
</script>

<span class="ticket {size}" style:background={color} role="img" aria-label="€{profit} million"
    >{#if size === 'large'}<small>Splottorama profit</small>{/if}<span class="sum"
        >€<b>{profit}</b><i>mln</i></span
    ></span
>

<style>
    .ticket {
        display: inline-grid;
        flex: none;
        padding: 1px 7px;
        border-radius: 2px;
        font-family: var(--cn-ticket);
        line-height: 1.15;
        vertical-align: middle;
        white-space: nowrap;
        color: #24231c;
    }

    .sum {
        display: flex;
        align-items: baseline;
        gap: 3px;
        font-size: 16px;
    }

    b {
        font-weight: 400;
    }

    i {
        font-size: 12px;
        font-style: normal;
        text-transform: uppercase;
    }

    .large {
        gap: 1px;
        padding: 5px 10px 4px;
    }

    .large small {
        font-size: 12px;
        letter-spacing: 0.06em;
        text-transform: uppercase;
    }

    .large .sum {
        justify-content: space-between;
        font-size: 25px;
        line-height: 1;
    }
</style>

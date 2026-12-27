<script lang="ts">
    // An amount of silver, the figure bold and the unit small, kept on one line.
    let { amount, sign = false }: { amount: number; sign?: boolean } = $props()
</script>

<span class="spl"><b>{sign && amount > 0 ? '+' : ''}{amount}</b><small>SPL</small></span>

<style>
    .spl {
        white-space: nowrap;
        font-variant-numeric: tabular-nums;
    }
    small {
        margin-left: 2px;
        font-size: 9px;
        font-weight: 600;
        letter-spacing: 0.04em;
        opacity: 0.7;
    }
</style>

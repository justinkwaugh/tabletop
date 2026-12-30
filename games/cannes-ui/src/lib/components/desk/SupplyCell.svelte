<script lang="ts">
    import type { Good } from '@tabletop/cannes'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { counted, itemName, titled } from '$lib/words/itemWords.js'
    import ItemArt from '../ui/ItemArt.svelte'
    import CellHead from './CellHead.svelte'

    let { good, size }: { good: Good; size: number } = $props()

    const session = getGameSession()
    const { layout } = session
    const held = $derived(session.me?.schedule[good] ?? 0)
    const income = $derived(session.income[good] ?? 0)
    const words = $derived(
        `You have ${counted(good, held)}${income > 0 ? `, and producing brings ${income} more` : ''}`
    )
</script>

<div
    class="supply"
    class:short={layout.compact || layout.fine}
    class:tiny={layout.small && !layout.sideways}
    data-item={good}
    role="group"
    aria-label={words}
>
    <span class="stock" class:lacking={held + income === 0}><ItemArt item={good} {size} /></span>
    <CellHead name={titled(itemName(good, 2))} {held} {income} stacked />
</div>

<style>
    .supply {
        display: flex;
        gap: 8px;
        align-items: center;
        min-width: 0;
        padding-left: 4px;
    }

    .short {
        gap: 5px;
        padding-left: 2px;
    }

    .tiny {
        gap: 2px;
    }

    .stock {
        display: flex;
    }

    .lacking {
        opacity: 0.35;
    }
</style>

<script lang="ts">
    import {
        ITEMS,
        isGenre,
        SCHEDULE_DAYS,
        STORED_TILE_DAYS,
        type HydratedCannesPlayerState,
        type Item,
        type SomeStock
    } from '@tabletop/cannes'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { counted, itemName } from '$lib/words/itemWords.js'
    import ItemArt from '../ui/ItemArt.svelte'
    import TileArt from '../ui/TileArt.svelte'

    let {
        player,
        thrown = {},
        day = 54,
        own = false,
        onTable = false,
        named = onTable
    }: {
        player: HydratedCannesPlayerState
        thrown?: SomeStock
        day?: number
        own?: boolean
        onTable?: boolean
        named?: boolean
    } = $props()

    const session = getGameSession()

    const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri']

    const items: Item[] = $derived(
        ITEMS.toReversed().flatMap((item) =>
            Array.from({ length: player.schedule[item] - (thrown[item] ?? 0) }, () => item)
        )
    )
    const { storedTile } = $derived(player)
    const room = $derived(SCHEDULE_DAYS - (storedTile === undefined ? 0 : STORED_TILE_DAYS))
    // While producing there may be more than a week holds: then each kind has one frame.
    const kinds = $derived(items.length > room ? [...new Set(items)] : undefined)
    const slots = $derived(
        Array.from({ length: Math.max(room, kinds?.length ?? 0) }, (_, slot) =>
            (kinds ?? items).at(slot)
        )
    )
    const frame = $derived((day * 1.07 * room) / slots.length - day * 0.07)
    const fill = $derived(session.colorOf(player.playerId))
    const canThrow = $derived(own && onTable && session.packing)
    const isTaken = $derived(own && storedTile !== undefined && session.tile === storedTile)
    const sizeOf = (item: Item) => {
        if (kinds) return Math.round(Math.min(day * 0.83, frame * 0.9))
        if (!isGenre(item)) return Math.round(day * 0.83)
        return Math.round(named ? day * 1.22 - 11 : day * 0.96)
    }
    const canLayStored = $derived(own && session.laying && storedTile !== undefined)
</script>

<div
    class="schedule"
    style:--day="{day}px"
    style:--tall={named ? 1.42 : 1.06}
    style:--ink={session.inkOn(player.playerId)}
    style:--stock={onTable ? 'var(--cn-film)' : fill}
    style:--holes={onTable ? 'var(--cn-table)' : 'var(--cn-film)'}
    style:--frame={onTable ? fill : `color-mix(in srgb, ${fill} 74%, black)`}
    role="group"
    aria-label="Week schedule of {session.getPlayerName(player.playerId)}"
>
    {#if storedTile !== undefined}
        <button
            type="button"
            class="slot stored"
            class:named
            class:taken={isTaken}
            disabled={!canLayStored}
            aria-pressed={canLayStored ? isTaken : undefined}
            onclick={() => session.takeTile(storedTile)}
            >{#if named}<i>Mon</i><i>Tue</i>{/if}<TileArt
                tileId={storedTile}
                size={Math.round(day * (named ? 0.84 : 0.8))}
            /></button
        >
    {/if}
    {#each slots as item, slot (slot)}
        {#snippet picture()}{#if named}<i>{DAYS[slot + SCHEDULE_DAYS - room]}</i
                >{/if}{#if item}<ItemArt
                    {item}
                    count={kinds ? player.schedule[item] : 1}
                    size={sizeOf(item)}
                />{/if}{/snippet}
        {#if item && canThrow}
            <button
                type="button"
                class="slot"
                class:named
                aria-label="Throw away the {itemName(item)} instead"
                title="Throw away the {itemName(item)} instead"
                onclick={() => session.throwAway(item)}>{@render picture()}</button
            >
        {:else}
            <span
                class="slot"
                class:named
                style:width="{frame}px"
                title={item && counted(item, kinds ? player.schedule[item] : 1)}
                >{@render picture()}</span
            >
        {/if}
    {/each}
</div>

<style>
    .schedule {
        --gap: calc(var(--day) * 0.07);
        --hole: calc(var(--day) * 0.1 + 2px);
        --pitch: calc(var(--hole) * 2.1);
        display: flex;
        gap: var(--gap);
        width: max-content;
        padding: calc(var(--hole) * 2) var(--gap);
        background:
            linear-gradient(90deg, #0000 25%, var(--holes) 0 75%, #0000 0) 0
                calc(var(--hole) * 0.5) / var(--pitch) var(--hole) repeat-x,
            linear-gradient(90deg, #0000 25%, var(--holes) 0 75%, #0000 0) 0
                calc(100% - var(--hole) * 0.5) / var(--pitch) var(--hole) repeat-x,
            var(--stock);
    }

    .slot {
        position: relative;
        display: grid;
        flex: none;
        place-items: center;
        width: var(--day);
        height: calc(var(--day) * var(--tall));
        border-radius: 4px;
        color: var(--ink);
        background: var(--frame);
    }

    .named {
        align-items: end;
        padding-bottom: calc(var(--day) * 0.07);
    }

    .stored {
        width: calc(var(--day) * 2 + var(--gap));
    }

    i {
        position: absolute;
        top: calc(var(--day) * 0.03);
        left: calc(var(--day) * 0.08);
        font: 700 calc(8px + var(--day) * 0.12) / 1.1 var(--cn-body);
    }

    i + i {
        left: calc(var(--day) * 1.15);
    }

    button.slot:not(:disabled) {
        cursor: pointer;
    }

    .taken {
        outline: 4px solid var(--cn-gold);
    }

    button.slot:focus-visible {
        outline: 4px solid var(--cn-hole);
    }

    @media (hover: hover) {
        button.slot:not(:disabled):hover {
            outline: 4px solid var(--cn-gold);
        }
    }
</style>

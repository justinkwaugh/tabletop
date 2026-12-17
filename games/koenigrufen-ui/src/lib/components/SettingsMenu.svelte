<script lang="ts">
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { CardDeck } from '$lib/utils/cardStyle.js'

    // The gear in the header: the viewer's own display settings, saved per account, never the
    // game's.
    const gameSession = getGameSession()
    const style = $derived(gameSession.cardStyle)
    const id = $props.id()
    const Gap = 6
    const MinHeight = 120

    const Decks = [
        {
            deck: CardDeck.TarotNouveau,
            name: 'Tarot Nouveau',
            hint: 'The French-suited Tarock pack, with K Q C J and numbers in its corners'
        },
        {
            deck: CardDeck.IndustrieUndGlueck,
            name: 'Industrie und Glück',
            hint: 'The original Tarock art, as printed, without added indices'
        },
        {
            deck: CardDeck.Minimal,
            name: 'Minimal',
            hint: 'Plain cards: large indices and one symbol, the trumps numbered in blue'
        }
    ]

    let trigger: HTMLButtonElement | undefined = $state()
    let menu: HTMLElement | undefined = $state()
    let open = $state(false)

    // Hangs the menu under the gear, its right edge on the gear's.
    function place() {
        if (!trigger || !menu) {
            return
        }
        const button = trigger.getBoundingClientRect()
        const top = button.bottom + Gap
        Object.assign(menu.style, {
            top: `${top}px`,
            right: `${Math.max(innerWidth - button.right, Gap)}px`,
            // On a short window, such as a landscape phone, the menu scrolls within the room below.
            maxHeight: `${Math.max(innerHeight - top - Gap, MinHeight)}px`
        })
    }

    function onBeforeToggle(event: ToggleEvent) {
        open = event.newState === 'open'
        if (open) {
            place()
        }
    }

    // Keeps the menu under the gear when the page or a panel around the game scrolls.
    function followScrolling() {
        const follow = () => open && place()
        addEventListener('scroll', follow, { capture: true, passive: true })
        return () => removeEventListener('scroll', follow, { capture: true })
    }
</script>

<svelte:window onresize={() => open && place()} />

<button
    bind:this={trigger}
    type="button"
    class="gear"
    class:open
    popovertarget={id}
    aria-label="Settings"
    title="Settings"
    aria-haspopup="dialog"
    aria-expanded={open}
>
    <svg viewBox="0 0 24 24" aria-hidden="true">
        <path
            d="M10.59 4.74L10.78 2.07A10 10 0 0 1 13.22 2.07L13.41 4.74A7.4 7.4 0 0 1 16.14 5.87L18.16 4.12A10 10 0 0 1 19.88 5.84L18.13 7.86A7.4 7.4 0 0 1 19.26 10.59L21.93 10.78A10 10 0 0 1 21.93 13.22L19.26 13.41A7.4 7.4 0 0 1 18.13 16.14L19.88 18.16A10 10 0 0 1 18.16 19.88L16.14 18.13A7.4 7.4 0 0 1 13.41 19.26L13.22 21.93A10 10 0 0 1 10.78 21.93L10.59 19.26A7.4 7.4 0 0 1 7.86 18.13L5.84 19.88A10 10 0 0 1 4.12 18.16L5.87 16.14A7.4 7.4 0 0 1 4.74 13.41L2.07 13.22A10 10 0 0 1 2.07 10.78L4.74 10.59A7.4 7.4 0 0 1 5.87 7.86L4.12 5.84A10 10 0 0 1 5.84 4.12L7.86 5.87A7.4 7.4 0 0 1 10.59 4.74Z"
        />
        <circle cx="12" cy="12" r="3" />
    </svg>
</button>

<div
    bind:this={menu}
    {id}
    class="menu"
    popover="auto"
    role="dialog"
    aria-label="Settings"
    onbeforetoggle={onBeforeToggle}
    {@attach followScrolling}
>
    <div class="title">Card style</div>
    {#each Decks as { deck, name, hint } (deck)}
        <label title={hint}>
            <input
                type="radio"
                name="{id}-deck"
                checked={style.deck === deck}
                onchange={() => gameSession.setDeck(deck)}
            />
            {name}
        </label>
    {/each}
    <label title="Red pip cards marked 10 9 8 7 like the black suits">
        <input
            type="checkbox"
            checked={style.uniformPips}
            onchange={(event) => gameSession.setUniformPips(event.currentTarget.checked)}
        />
        Red 10–7
    </label>

    <div class="title">Hand</div>
    <label title="Each suit and the trumps from low to high, left to right">
        <input
            type="radio"
            name="{id}-sorting"
            checked={!gameSession.handHighToLow}
            onchange={() => gameSession.setHandHighToLow(false)}
        />
        Low → High
    </label>
    <label title="Each suit and the trumps from high to low, left to right">
        <input
            type="radio"
            name="{id}-sorting"
            checked={gameSession.handHighToLow}
            onchange={() => gameSession.setHandHighToLow(true)}
        />
        High → Low
    </label>

    <label title="The card under the mouse rises, and the cards beside it part so more of it shows">
        <input
            type="checkbox"
            checked={gameSession.liftsOnHover}
            onchange={(event) => gameSession.setLiftOnHover(event.currentTarget.checked)}
        />
        Lift card under pointer
    </label>

    <div class="title">To play cards</div>
    <label title="A click on a card plays it">
        <input
            type="radio"
            name="{id}-play"
            checked={gameSession.playsOnClick}
            onchange={() => gameSession.setPlayOnClick(true)}
        />
        One click
    </label>
    <label title="A click raises a card and a second click plays it">
        <input
            type="radio"
            name="{id}-play"
            checked={!gameSession.playsOnClick}
            onchange={() => gameSession.setPlayOnClick(false)}
        />
        Click and confirm
    </label>

    <div class="title">Tricks</div>
    <label title="Leave each won trick on the table until the next card is led">
        <input
            type="checkbox"
            checked={gameSession.keepTricks}
            onchange={(event) => gameSession.setKeepTricks(event.currentTarget.checked)}
        />
        Don’t clear tricks
    </label>
</div>

<style>
    .gear {
        display: grid;
        place-items: center;
        width: 1.7em;
        height: 1.7em;
        border: 1px solid rgb(242 201 76 / 0.7);
        border-radius: 50%;
        background: none;
        color: #f2c94c;
        cursor: pointer;
    }

    .gear:hover,
    .gear:focus-visible,
    .gear.open {
        background: rgb(242 201 76 / 0.15);
    }

    svg {
        width: 72%;
        height: 72%;
        fill: none;
        stroke: currentColor;
        stroke-width: 1.8;
        stroke-linejoin: round;
    }

    .menu {
        position: fixed;
        inset: auto;
        margin: 0;
        padding: 8px 12px 10px;
        border: 1px solid rgb(242 201 76 / 0.45);
        border-radius: 10px;
        background: rgb(16 30 21);
        color: #f1e7cf;
        box-shadow: 0 6px 0 rgb(0 0 0 / 0.35);
        font-size: 0.9rem;
        font-weight: 400;
        overflow-y: auto;
    }

    .title {
        margin: 10px 0 2px;
        color: #f2c94c;
        font-size: 0.75rem;
        font-weight: 600;
        letter-spacing: 0.08em;
        text-transform: uppercase;
    }

    .title:first-of-type {
        margin-top: 0;
    }

    label {
        display: flex;
        align-items: center;
        gap: 8px;
        padding: 3px 0;
        white-space: nowrap;
        cursor: pointer;
    }
</style>

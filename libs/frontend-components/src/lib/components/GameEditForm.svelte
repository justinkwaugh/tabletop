<script lang="ts">
    import { untrack } from 'svelte'
    import {
        Toggle,
        Label,
        Input,
        Button,
        Helper,
        Alert,
        Select,
        ButtonGroup
    } from 'flowbite-svelte'
    import {
        normalizeMasterSeed,
        fewestForEarlyStart,
        GameVisibility,
        getCatalogVisibility,
        hostPicks,
        normalizeGameConfig,
        GAME_PACE_PRESETS,
        gamePaceOf,
        type GameCreationOptions,
        assert,
        assertExists,
        BooleanConfigOption,
        ConfigOption,
        Game,
        GameConfig,
        GameState,
        GameStorage,
        isBooleanConfigOption,
        GAME_PACE_LABELS,
        isListConfigOption,
        picturedChoice,
        isListedPublicGame,
        listOptionDescription,
        isNumberInputConfigOption,
        isStringInputConfigOption,
        normalizePlayerCounts,
        playerCountsText,
        ListConfigOption,
        NumberInputConfigOption,
        Player,
        PlayerStatus,
        range,
        StringInputConfigOption,
        tableOptions,
        type HydratedGameState
    } from '@tabletop/common'
    import { nanoid } from 'nanoid'
    import { playerSortValue } from '$lib/utils/player'
    import { TrashBinSolid } from 'flowbite-svelte-icons'
    import type { GameUiDefinition } from '$lib/definition/gameUiDefinition.js'
    import { APIError } from '$lib/network/errors.js'
    import { trim } from '$lib/utils/trimInput.js'
    import Typeahead from '$lib/components/Typeahead.svelte'
    import OptionPicture from '$lib/components/OptionPicture.svelte'
    import SegmentedControl from '$lib/components/SegmentedControl.svelte'
    import { getAppContext } from '$lib/model/appContext.js'
    import { continuationGame, type EditableGame } from '$lib/utils/gameContinuation.svelte.js'

    const EditMode = {
        Create: 'create',
        Edit: 'edit'
    } as const
    type EditMode = (typeof EditMode)[keyof typeof EditMode]
    const GameAccess = {
        Private: 'private',
        Public: 'public',
        Unlisted: 'unlisted',
        Hotseat: 'hotseat'
    } as const
    type GameAccess = (typeof GameAccess)[keyof typeof GameAccess]
    type GameAccessOption = { value: GameAccess; label: string; description: string }

    let {
        game,
        continueFrom,
        title,
        hotseatOnly = false,
        showHeading = true,
        oncancel,
        onsave
    }: {
        game?: Game
        continueFrom?: Game
        title?: GameUiDefinition<GameState, HydratedGameState>
        hotseatOnly?: boolean
        showHeading?: boolean
        oncancel: () => void
        onsave: (game: Game) => void
    } = $props()

    let {
        libraryService,
        authorizationService,
        gameService,
        gamePaceNote: PaceNote
    } = getAppContext()
    let titlesById = $derived(libraryService.titlesById)
    let sessionUser = authorizationService.getSessionUser()

    let mode = game ? EditMode.Edit : EditMode.Create
    let gameTitle = $derived.by(() => {
        let gameTitle = title
        const existingGame = game ?? continueFrom
        if (!gameTitle && existingGame) {
            gameTitle = titlesById[existingGame.typeId]
        }
        assertExists(gameTitle, 'No title found for the game being edited')
        return gameTitle
    })

    let editedGame: EditableGame = game
        ? $state.snapshot(game)
        : continueFrom
          ? continuationGame(continueFrom, sessionUser, ownerPlayer)
          : <EditableGame>{
                id: nanoid(),
                typeId: '',
                name: '',
                players: [ownerPlayer()],
                isPublic: false,
                hotseat: false,
                ownerId: sessionUser?.id,
                config: {}
            }

    const hotseatFixed = untrack(() => hotseatOnly) || editedGame.hotseat

    // State
    let unexpectedError = $state(false)
    let errors: Record<string, string[]> = $state({})
    let name = $state(editedGame.name)
    let picks = $state(untrack(() => hostPicks(editedGame.config, gameTitle.info.configurator)))
    let seed = $state('')
    let selectedCounts: number[] = $state(
        mode === EditMode.Edit || continueFrom
            ? (editedGame.playerCounts ?? [editedGame.players.length])
            : [gameTitle.info.metadata.defaultPlayerCount ?? 1]
    )
    let numPlayers = $derived(Math.max(...selectedCounts))
    let players: Player[] = $state(editedGame.players)
    let access: GameAccess = $state(initialAccess())
    let paceMinutes = $state(String(gamePaceOf(editedGame).minutes))
    const paceOptions = GAME_PACE_PRESETS.map((preset) => ({
        value: String(preset.minutes),
        name: GAME_PACE_LABELS[preset.pace].option
    }))
    let includeOwner: boolean = $state(true)
    let ownerPlaysAlone = $derived(numPlayers === 1 && !hotseatFixed && players.some(isOwner))
    let savedAccess = $derived(
        ownerPlaysAlone && mode === EditMode.Create ? GameAccess.Private : access
    )
    let isHotseat = $derived(savedAccess === GameAccess.Hotseat)
    let publicGame = $derived(
        savedAccess === GameAccess.Public || savedAccess === GameAccess.Unlisted
    )
    let accessOptions = $derived.by(() => {
        const options: GameAccessOption[] = []
        if (canListPublicly()) {
            options.push({
                value: GameAccess.Public,
                label: 'Public',
                description: 'Listed for anyone to join'
            })
        }
        options.push({
            value: GameAccess.Unlisted,
            label: 'Unlisted',
            description: 'Not listed; anyone with the link can join'
        })
        if (!continueFrom && includeOwner) {
            options.push({
                value: GameAccess.Hotseat,
                label: 'Hotseat',
                description: 'Everyone plays on this device'
            })
        }
        return options
    })
    let accessDescription = $derived(
        accessOptions.find((option) => option.value === access)?.description
    )
    let showAccessControl = $derived(mode === EditMode.Create && !hotseatFixed && !ownerPlaysAlone)
    let reclaimableOwnerSeat = $derived.by(() => {
        const ownNameSeat = players.findIndex((player) => player.name === sessionUser?.username)
        return ownNameSeat !== -1
            ? ownNameSeat
            : players.findIndex((player) => player.status === PlayerStatus.Open)
    })
    let canIncludeOwner = $derived(includeOwner || reclaimableOwnerSeat !== -1)
    let showIncludeOwnerToggle = $derived(
        authorizationService.canUseDeveloperTools &&
            mode === EditMode.Create &&
            !hotseatOnly &&
            !isHotseat
    )
    let minPlayers: number = $derived(gameTitle?.info.metadata.minPlayers ?? 1)
    let maxPlayers: number = $derived(gameTitle?.info.metadata.maxPlayers ?? 1)
    let hasPace = $derived(!isHotseat && numPlayers > 1)
    let playerCounts = $derived(isHotseat ? undefined : normalizePlayerCounts(selectedCounts))
    let fewestToStart = $derived(fewestForEarlyStart(selectedCounts, minPlayers))
    let tableCounts = $derived(isHotseat ? [numPlayers] : selectedCounts)
    let configOptions = $derived(gameTitle.info.configurator?.options ?? [])
    let table = $derived(tableOptions(configOptions, picks, tableCounts))

    function initialAccess(): GameAccess {
        if (hotseatFixed) return GameAccess.Hotseat
        if (mode === EditMode.Edit) return existingGameAccess()
        if (continueFrom && !isListedPublicGame(continueFrom)) return GameAccess.Unlisted
        return canListPublicly() ? GameAccess.Public : GameAccess.Unlisted
    }

    function existingGameAccess(): GameAccess {
        if (!editedGame.isPublic) return GameAccess.Private
        return editedGame.unlisted ? GameAccess.Unlisted : GameAccess.Public
    }

    function canListPublicly(): boolean {
        return getCatalogVisibility(gameTitle.info.metadata) === GameVisibility.Public
    }

    function isOptionDisabled(option: ConfigOption): boolean {
        return (
            requiredBy(option) !== undefined ||
            gameTitle.info.configurator?.isOptionDisabled?.(table.config, option.id) === true
        )
    }

    function requiredBy({ id }: ConfigOption): string | undefined {
        return table.required.find(({ optionId }) => optionId === id)?.requiredBy
    }

    function playersText(counts: number[]): string {
        const text = playerCountsText(counts, 'en')
        return `${text} ${text === '1' ? 'player' : 'players'}`
    }

    function notesOn(option: ConfigOption): string[] {
        const { id, playerCounts } = option
        const choice = requiredBy(option)
        return [
            ...(choice ? [`Required by ${choice}.`] : []),
            ...table.unsuited
                .filter(({ optionId }) => optionId === id)
                .map((choice) => `${choice.name} is only for ${playersText(choice.playerCounts)}.`),
            ...(playerCounts && tableCounts.some((count) => !playerCounts.includes(count))
                ? [`Only with ${playersText(playerCounts)}.`]
                : [])
        ]
    }

    function optionLabelColor(option: ConfigOption): 'disabled' | 'gray' {
        return isOptionDisabled(option) ? 'disabled' : 'gray'
    }

    function onOptionChange(option: ConfigOption, event: Event) {
        let value: string | boolean | number | null | undefined = undefined
        if (isBooleanConfigOption(option)) {
            value = (event.target as HTMLInputElement).checked
        } else if (isListConfigOption(option)) {
            value = (event.target as HTMLSelectElement).value
        } else if (isStringInputConfigOption(option)) {
            value = (event.target as HTMLInputElement).value
        } else if (isNumberInputConfigOption(option)) {
            const val = (event.target as HTMLInputElement).value
            value = val ? parseInt(val) : null
        }
        if (value === undefined) {
            return
        }

        assertExists(gameTitle?.info.configurator, 'No configurator found for selected title')
        gameTitle.info.configurator.updateConfig(picks, { id: option.id, value })
    }

    function ownerPlayer(): Player {
        assertExists(sessionUser?.username, 'Creating a game requires a user with a username')
        return {
            id: nanoid(),
            userId: sessionUser.id,
            isHuman: true,
            name: sessionUser.username,
            status: PlayerStatus.Joined
        }
    }

    function openPlayer(): Player {
        return { id: nanoid(), isHuman: true, name: '', status: PlayerStatus.Open }
    }

    function setOwnerIncluded(included: boolean) {
        if (included) {
            assert(reclaimableOwnerSeat !== -1, 'Including the owner requires a free seat')
            players.splice(reclaimableOwnerSeat, 1)
            players.unshift(ownerPlayer())
        } else {
            const ownerIndex = players.findIndex(isOwner)
            players[ownerIndex] = openPlayer()
        }
    }

    function updatePlayers(numPlayers: number) {
        const difference: number = numPlayers - players.length
        if (difference === 0) {
            return
        } else if (difference < 0) {
            sortPlayers(players)
            players.splice(numPlayers, -difference)
        } else {
            for (let i = 0; i < difference; i++) {
                players.push(openPlayer())
            }
        }
    }

    function isCountSelected(count: number): boolean {
        return isHotseat ? count === numPlayers : selectedCounts.includes(count)
    }

    function toggleCount(count: number) {
        if (isHotseat) selectedCounts = [count]
        else if (!selectedCounts.includes(count)) selectedCounts = [...selectedCounts, count]
        else if (selectedCounts.length > 1)
            selectedCounts = selectedCounts.filter((selected) => selected !== count)
    }

    function sortPlayers(players: Player[]) {
        players.sort((a, b) => {
            return playerSortValue(a, editedGame.ownerId) - playerSortValue(b, editedGame.ownerId)
        })
    }

    function isJoinedNonOwner(player: Player) {
        return player.userId != editedGame.ownerId && player.status === PlayerStatus.Joined
    }

    function isOwner(player: Player) {
        return player.userId === editedGame.ownerId
    }

    $effect(() => {
        updatePlayers(numPlayers)
    })

    async function submit(event: SubmitEvent) {
        event.preventDefault()
        event.stopPropagation()

        clearErrors()

        const form = event.target as HTMLFormElement
        const formData = new FormData(form)

        const playersToUpload = $state.snapshot(players)
        for (const player of Object.values(playersToUpload)) {
            if (player.name) {
                player.status = isHotseat ? PlayerStatus.Joined : PlayerStatus.Reserved
            }
        }

        const gameData = <Partial<Game>>{
            id: editedGame.id,
            name: (formData.get('name') as string).trim(),
            players: playersToUpload,
            ...(playerCounts ? { playerCounts } : {}),
            isPublic: publicGame,
            ...(savedAccess === GameAccess.Unlisted ? { unlisted: true } : {}),
            ...(hasPace ? { paceMinutes: Number(paceMinutes) } : {}),
            hotseat: isHotseat,
            storage: isHotseat ? GameStorage.Local : GameStorage.Remote,
            ownerId: editedGame.ownerId,
            config: normalizeGameConfig($state.snapshot(table.config))
        }

        let options: GameCreationOptions | undefined = continueFrom
            ? { continueFromGameId: continueFrom.id }
            : undefined
        if (mode === EditMode.Create) {
            gameData.typeId = gameTitle.info.id
            if (seed.trim().length > 0) {
                try {
                    const runtime = await gameTitle.runtime()
                    if (runtime.randomnessVersion === 1) {
                        if (gameService.supportsReproductionSeed !== true) {
                            errors['seed'] = ['Reload the site to use reproduction seeds']
                            return
                        }
                        options = { ...options, masterSeed: normalizeMasterSeed(seed) }
                    } else {
                        const numericSeed = Number(seed)
                        if (!Number.isInteger(numericSeed)) throw Error('Invalid numeric seed')
                        gameData.seed = numericSeed
                    }
                } catch {
                    errors['seed'] = [
                        'Use a 32-digit hexadecimal reproduction seed, or a number for legacy titles'
                    ]
                    return
                }
            }
        }

        try {
            let updatedGame: Game
            if (mode === EditMode.Create) {
                updatedGame = await gameService.createGame(gameData, options)
            } else {
                updatedGame = await gameService.updateGame(gameData)
            }
            form.reset()
            onsave(updatedGame)
        } catch (e) {
            unexpectedError = true
            if (e instanceof APIError) {
                if (e.name === 'PlayersNotFoundError') {
                    let metadata = e.metadata as { players: Player[] }
                    for (const player of metadata.players) {
                        errors[player.id] = ['This player was not found']
                    }
                    unexpectedError = false
                } else if (e.name === 'DuplicatePlayerError') {
                    let metadata = e.metadata as { username: string; userId: string }
                    for (const player of players) {
                        if (
                            player.name === metadata.username ||
                            player.userId === metadata.userId
                        ) {
                            errors[player.id] = ['A player cannot be added more than once']
                        }
                    }
                    unexpectedError = false
                } else if (e.name === 'GameNameNotAllowedError') {
                    errors['name'] = [e.message]
                    unexpectedError = false
                }
            } else {
                console.log(e)
            }
        }
    }

    async function handleNameInput(player: Player, event: Event) {
        trim(event)
        delete player.userId
        player.status = !player.name ? PlayerStatus.Open : PlayerStatus.Reserved
    }

    async function cancel(event: Event) {
        event.preventDefault()
        event.stopPropagation()
        oncancel()
    }

    function clearErrors() {
        unexpectedError = false
        errors = {}
    }
</script>

{#snippet notes(option: ConfigOption)}
    {#each notesOn(option) as note (note)}
        <Helper class="mt-1 text-xs dark:text-gray-200 leading-tight">{note}</Helper>
    {/each}
{/snippet}

{#snippet picture(option: ListConfigOption)}
    {@const shown = picturedChoice(option, table.config, gameTitle.info.choicePictures)}
    {#if shown}
        <div class="w-full">
            <OptionPicture
                {...shown}
                caption={shown.picture.examplePlayers
                    ? `An example for ${playersText([shown.picture.examplePlayers])}. Each game gets a new one.`
                    : undefined}
            />
        </div>
    {/if}
{/snippet}

{#snippet stringInputOption(option: StringInputConfigOption)}
    <Label class="mb-2" color={optionLabelColor(option)}>
        {option.name}
    </Label>
    <Input
        onchange={(event: Event) => onOptionChange(option, event)}
        id={option.id}
        placeholder={option.placeholder}
        value={`${table.config[option.id] ?? option.default ?? ''}`}
        disabled={isOptionDisabled(option)}
    ></Input>
    {@render notes(option)}
{/snippet}

{#snippet numberInputOption(option: NumberInputConfigOption)}
    <Label class="mb-2" color={optionLabelColor(option)}>
        {option.name}
    </Label>
    <Input
        type="number"
        onchange={(event: Event) => onOptionChange(option, event)}
        id={option.id}
        value={`${table.config[option.id] ?? option.default ?? ''}`}
        disabled={isOptionDisabled(option)}
    ></Input>
    {@render notes(option)}
{/snippet}

{#snippet booleanOption(option: BooleanConfigOption)}
    <Toggle
        onchange={(event: Event) => onOptionChange(option, event)}
        id={option.id}
        checked={table.config[option.id] === true}
        disabled={isOptionDisabled(option)}
        ><div class="flex flex-col leading-tight justify-center items-start">
            {option.name}
            <Helper class="text-[.65rem] dark:text-gray-400 leading-tight">
                {option.description}
            </Helper>
            {@render notes(option)}
        </div></Toggle
    >
{/snippet}

{#snippet listOption(option: ListConfigOption)}
    <Label class="mb-2" color={optionLabelColor(option)}>
        {option.name}
    </Label>
    <Select
        onchange={(event: Event) => onOptionChange(option, event)}
        id={option.id}
        size="sm"
        items={option.options}
        value={`${table.config[option.id]}`}
        disabled={isOptionDisabled(option)}
        required
        class="w-fit"
    />
    <Helper class="mt-1 text-[.65rem] dark:text-gray-400 leading-tight">
        {listOptionDescription(option, table.config[option.id])}
    </Helper>
    {@render notes(option)}
    {@render picture(option)}
{/snippet}

{#if showHeading}
    <h1 class="text-2xl font-medium text-gray-900 dark:text-gray-200 mb-4">
        {gameTitle.info.metadata.name}
    </h1>
{/if}
{#if continueFrom}
    <p class="text-sm text-gray-500 dark:text-gray-400 mb-4">
        Continues from {continueFrom.name}
    </p>
{/if}
{#if unexpectedError}
    <Alert class="dark:bg-red-200 dark:text-red-700 mb-4">
        <span class="font-bold text-lg">Oops...</span><br />
        An unexpected error occurred. Please try again and hopefully it will be better next time.
    </Alert>
{/if}
<!-- Positioned, so that the hidden checkbox of a switch does not make the dialog around it scroll. -->
<form class="relative flex flex-col space-y-4 text-left" action="/" onsubmit={submit}>
    <Label class="mb-2">Name</Label>
    <Input
        type="text"
        name="name"
        bind:value={name}
        placeholder="choose a name for your game"
        required
    />
    {#if errors?.name}
        {#each errors.name as error, i (i)}
            <Helper class="mb-2" color="red"><span class="font-medium">{error}</span></Helper>
        {/each}
    {/if}
    <Label class="mb-2">
        <span>Player Count</span>
    </Label>
    <div class="flex flex-wrap items-center gap-x-4 gap-y-3">
        <ButtonGroup>
            {#each range(minPlayers, maxPlayers - minPlayers + 1) as i (i)}
                <Button
                    type="button"
                    aria-pressed={isCountSelected(i)}
                    class={isCountSelected(i)
                        ? '!bg-primary-600 !text-white hover:!bg-primary-700'
                        : ''}
                    onclick={() => toggleCount(i)}>{i}</Button
                >
            {/each}
        </ButtonGroup>
        {#if showIncludeOwnerToggle}
            <Toggle
                bind:checked={includeOwner}
                disabled={!canIncludeOwner}
                onchange={() => setOwnerIncluded(includeOwner)}>Include me</Toggle
            >
        {/if}
    </div>
    {#if showIncludeOwnerToggle && !canIncludeOwner}
        <Helper>Clear a seat to include yourself</Helper>
    {/if}
    {#if playerCounts}
        <Helper class="dark:text-gray-400">
            Listed for {playerCountsText(playerCounts, 'en')} players. It starts on its own once all
            {numPlayers} seats are filled, and you can start it sooner{fewestToStart === 1
                ? ', even on your own'
                : ` once at least ${fewestToStart} players have joined`}.
        </Helper>
    {:else if ownerPlaysAlone}
        <Helper class="dark:text-gray-400">
            Just you, so it starts as soon as you {mode === EditMode.Create ? 'create' : 'save'} it. Select
            another count to let others join.
        </Helper>
    {:else if !isHotseat && maxPlayers > minPlayers}
        <Helper class="dark:text-gray-400">Select more than one count to list several.</Helper>
    {/if}

    <Label class="mb-2">Players</Label>
    <div class="flex flex-col space-y-2">
        {#each players as player, i (player.id)}
            <Typeahead
                id={player.id}
                active={!isHotseat}
                oninput={(event: Event) => handleNameInput(player, event)}
                bind:text={player.name}
                exclude={players.map((p) => p.name)}
                size="md"
                type="text"
                name={player.id}
                placeholder="player name"
                color={errors[player.id] || player.status === PlayerStatus.Declined
                    ? 'red'
                    : isJoinedNonOwner(player)
                      ? 'green'
                      : 'default'}
                readonly={isOwner(player)}
                disabled={isOwner(player)}
                required={isHotseat || !publicGame}
            >
                <div class="flex flex-row justify-center align-center">
                    {#if isOwner(player)}
                        <div class="text-xs">HOST</div>
                    {:else}
                        {#if player.status === PlayerStatus.Declined}
                            <button
                                aria-label="reinvite"
                                type="button"
                                onclick={(event: Event) => {
                                    event.stopPropagation()
                                    player.status = PlayerStatus.Reserved
                                }}
                            >
                                <svg
                                    class="w-5 h-5 shrink-0"
                                    aria-hidden="true"
                                    xmlns="http://www.w3.org/2000/svg"
                                    width="24"
                                    height="24"
                                    fill="none"
                                    viewBox="0 0 24 24"
                                >
                                    <path
                                        stroke="currentColor"
                                        stroke-linecap="round"
                                        stroke-linejoin="round"
                                        stroke-width="2"
                                        d="M17.651 7.65a7.131 7.131 0 0 0-12.68 3.15M18.001 4v4h-4m-7.652 8.35a7.13 7.13 0 0 0 12.68-3.15M6 20v-4h4"
                                    ></path>
                                </svg>
                            </button>
                        {/if}
                        {#if player.status !== PlayerStatus.Open}
                            <button
                                type="button"
                                onclick={(event: Event) => {
                                    event.stopPropagation()
                                    player.name = ''
                                    delete player.userId
                                    player.status = PlayerStatus.Open
                                }}
                            >
                                <TrashBinSolid class="w-5 h-5" />
                            </button>
                        {/if}
                    {/if}
                </div>
            </Typeahead>
            {#if isJoinedNonOwner(player)}
                <Helper color="green">This player has accepted the invitation</Helper>
            {/if}
            {#if player.status === PlayerStatus.Declined}
                <Helper color="red"
                    >This player declined. Please replace or reinvite them (refresh icon)</Helper
                >
            {/if}
            {#if errors[player.id]}
                {#each errors[player.id] as error, errorIndex (errorIndex)}
                    <Helper color="red"><span class="font-medium">{error}</span></Helper>
                {/each}
            {/if}
        {/each}
    </div>
    {#if showAccessControl}
        <div class="flex flex-col gap-2">
            <Label>Game type</Label>
            <SegmentedControl
                name="access"
                ariaLabel="Game type"
                options={accessOptions}
                bind:value={access}
            />
            <Helper class="dark:text-gray-400">{accessDescription}</Helper>
        </div>
    {/if}
    {#if hasPace}
        <div class="flex flex-col gap-2">
            <Label for="pace">Pace</Label>
            <Select
                id="pace"
                size="sm"
                items={paceOptions}
                bind:value={paceMinutes}
                class="w-fit"
            />
            {#if PaceNote}<PaceNote paceMinutes={Number(paceMinutes)} />{/if}
        </div>
    {/if}
    {#if configOptions.length > 0}
        <div
            class="p-4 border-2 border-gray-700 rounded-lg flex flex-col space-y-4 justify-center items-start"
        >
            {#each table.offered as option (option.id)}
                {#if isBooleanConfigOption(option)}
                    {@render booleanOption(option)}
                {:else if isListConfigOption(option)}
                    {@render listOption(option)}
                {:else if isNumberInputConfigOption(option)}
                    {@render numberInputOption(option)}
                {:else if isStringInputConfigOption(option)}
                    {@render stringInputOption(option)}
                {/if}
            {:else}
                <Helper class="dark:text-gray-400">No options for this player count.</Helper>
            {/each}
        </div>
    {/if}
    {#if authorizationService.isAdmin && mode === EditMode.Create}
        <Label class="mb-2">Reproduction seed</Label>
        <Input type="text" name="seed" bind:value={seed} placeholder="optional reproduction seed" />
        {#each errors['seed'] ?? [] as error, i (i)}
            <Helper color="red">{error}</Helper>
        {/each}
    {/if}

    <div class="form-actions">
        <div><Button color="light" onclick={cancel}>Cancel</Button></div>
        <div>
            <Button type="submit">{mode === EditMode.Create ? 'Create Game' : 'Save'}</Button>
        </div>
    </div>
</form>

<style>
    /* Stays at the foot of whatever scrolls the form, so a long list of options never pushes the
       buttons out of reach. A host on another surface than the default modal names its color in
       --game-form-surface. */
    .form-actions {
        position: sticky;
        bottom: 0;
        z-index: 10;
        display: flex;
        justify-content: space-between;
        margin-top: 24px;
        padding-top: 12px;
        border-top: 1px solid var(--color-gray-600);
        background: var(--game-form-surface, var(--color-gray-800));
        /* Covers the host's padding below the bar, where the form would show while it scrolls. */
        box-shadow: 0 2rem 0 var(--game-form-surface, var(--color-gray-800));
    }
</style>

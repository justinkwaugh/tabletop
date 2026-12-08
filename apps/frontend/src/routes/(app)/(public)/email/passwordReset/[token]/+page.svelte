<script lang="ts">
    import { Label, Button, Alert, Helper } from 'flowbite-svelte'
    import PasswordInput from '$lib/components/PasswordInput.svelte'
    import { goto } from '$app/navigation'
    import { getAppContext } from '@tabletop/frontend-components'
    import LandingPage from '$lib/components/LandingPage.svelte'
    import AuthModal from '$lib/components/AuthModal.svelte'
    import ForgotPasswordForm from '$lib/components/ForgotPasswordForm.svelte'
    import { m } from '$lib/paraglide/messages'

    const { api, authorizationService } = getAppContext()
    let { data } = $props()
    const id = $props.id()
    let open = $state(true)
    let password = $state('')
    let submitting = $state(false)
    let resetFailed = $state(false)
    let linkRejected = $state(false)
    let resetSuccess = $state(false)
    let accountUsername = $state<string>()
    let passwordError = $state(false)

    async function submit(event: SubmitEvent) {
        event.preventDefault()
        if (submitting) return
        passwordError = password.trim().length < 12
        if (passwordError) return
        submitting = true
        resetFailed = false
        try {
            accountUsername = await api.setPassword({
                password: password.trim(),
                challenge: data.challenge
            })
            password = ''
            // Set Password ends every session of the Account, including one this browser held
            authorizationService.clearSessionUser()
            resetSuccess = true
        } catch (error) {
            if (error instanceof Error && error.name === 'InvalidChallengeError') {
                linkRejected = true
            } else {
                resetFailed = true
            }
        } finally {
            submitting = false
        }
    }

    function signIn() {
        goto(
            accountUsername
                ? `/login/username?${new URLSearchParams({ username: accountUsername })}`
                : '/login/username'
        )
    }

    function close() {
        goto(authorizationService.getSessionUser() ? '/dashboard' : '/')
    }
</script>

<svelte:head>
    <title>{m.auth_page_title_reset_password()}</title>
</svelte:head>

<LandingPage />
<AuthModal
    bind:open
    title={resetSuccess ? m.auth_title_password_reset() : m.auth_title_reset_password()}
    label={m.auth_title_reset_password()}
    variant="form"
    oncancel={close}
>
    {#if linkRejected}
        <Alert color="red" class="mb-4" role="alert">
            {m.auth_reset_link_rejected()}
        </Alert>
        <ForgotPasswordForm onback={() => goto('/login/username')} />
    {:else if resetSuccess}
        <p role="status" tabindex="-1" {@attach (node) => node.focus()}>
            {m.auth_reset_success()}
        </p>
        {#if accountUsername}
            <div class="mt-4">
                <p class="text-sm text-gray-600 dark:text-gray-300">
                    {m.auth_reset_your_username()}
                </p>
                <p class="text-lg font-semibold break-all text-gray-900 dark:text-white">
                    {accountUsername}
                </p>
            </div>
        {:else}
            <p class="mt-4">{m.auth_reset_sign_in_with_email()}</p>
        {/if}
        <div class="flex justify-end mt-8">
            <Button color="blue" onclick={signIn}>{m.auth_sign_in()}</Button>
        </div>
    {:else}
        {#if resetFailed}
            <Alert color="red" class="mb-4" role="alert">
                {m.auth_reset_failed()}
            </Alert>
        {/if}
        <form class="flex flex-col gap-4" onsubmit={submit}>
            {#if data.username}
                <input hidden name="username" autocomplete="username" value={data.username} />
            {/if}
            <div>
                <Label for={`${id}-password`} class="mb-2">{m.auth_new_password()}</Label>
                <PasswordInput
                    id={`${id}-password`}
                    bind:value={password}
                    autocomplete="new-password"
                    describedby={`${id}-password-help`}
                    invalid={passwordError}
                    minlength={12}
                />
                <Helper
                    id={`${id}-password-help`}
                    class="mt-2"
                    color={passwordError ? 'red' : 'gray'}
                >
                    {m.auth_password_min_length_help()}
                </Helper>
            </div>
            <div class="flex justify-end mt-4">
                <Button color="blue" type="submit" disabled={submitting}>
                    {submitting ? m.saving() : m.auth_reset_set_password()}
                </Button>
            </div>
        </form>
    {/if}
</AuthModal>

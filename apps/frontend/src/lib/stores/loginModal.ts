import { createContext } from 'svelte'
import type { LoginView } from '$lib/components/LoginPanel.svelte'

export const [getLoginModal, setLoginModal] = createContext<(view?: LoginView) => void>()

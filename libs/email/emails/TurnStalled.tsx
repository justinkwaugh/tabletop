import { Section, Text } from '@react-email/components'
import {
    ButtonFallback,
    CardButton,
    DarkCardEmail,
    darkStyles as styles,
} from '../components/darkCard.js'
import { TurnNotificationsWarning } from '../components/turnNotificationsWarning.js'
import { baseLocale, m, type Locale } from '../i18n.js'

export interface TurnStalledProps {
    title: string
    gameName: string
    eventName: string
    days: number
    turnNotificationsOn: boolean
    replyable: boolean
    url?: string
    notificationsUrl?: string
    locale: Locale
}

export const TurnStalled = ({
    title,
    gameName,
    eventName,
    days,
    turnNotificationsOn,
    replyable,
    url = ``,
    notificationsUrl = ``,
    locale,
}: TurnStalledProps) => (
    <DarkCardEmail
        locale={locale}
        preview={m.email_turn_stalled_preview({ game: gameName, days }, { locale })}
        wordmarkHref={url}
        eyebrow={m.email_turn_stalled_eyebrow({}, { locale })}
        heading={gameName}
        subline={m.email_turn_stalled_subline({ title, event: eventName, days }, { locale })}
        footer={
            <>
                {m.email_turn_stalled_footer({ event: eventName }, { locale })}{' '}
                <ButtonFallback url={url} locale={locale} />
            </>
        }
    >
        <CardButton href={url}>{m.email_open_game({}, { locale })}</CardButton>
        {!turnNotificationsOn && (
            <TurnNotificationsWarning notificationsUrl={notificationsUrl} locale={locale} />
        )}
        <Section style={styles.panel}>
            <Text style={styles.panelValue}>
                {m.email_turn_stalled_cannot_play({}, { locale })}
            </Text>
            <Text style={styles.panelDetail}>
                {replyable
                    ? m.email_turn_stalled_cannot_play_reply({}, { locale })
                    : m.email_turn_stalled_cannot_play_admin({}, { locale })}
            </Text>
        </Section>
    </DarkCardEmail>
)

TurnStalled.PreviewProps = {
    title: 'Fresh Fish',
    gameName: 'Autumn League · Group A · Table 2',
    eventName: 'Autumn League',
    days: 2,
    turnNotificationsOn: false,
    replyable: true,
    url: 'https://boardtogether.games/game/abc',
    notificationsUrl: 'https://boardtogether.games/notifications',
    locale: baseLocale,
} satisfies TurnStalledProps

export default TurnStalled

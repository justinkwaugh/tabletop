import { Section, Text } from '@react-email/components'
import { Fragment, type CSSProperties } from 'react'
import {
    ButtonFallback,
    CardButton,
    DarkCardEmail,
    darkPalette,
    darkStyles as styles,
} from '../components/darkCard.js'
import { baseLocale, m, type Locale } from '../i18n.js'

export interface AdminMessageGame {
    title: string
    gameName: string
    url: string
}

export interface AdminMessageProps {
    message: string
    game?: AdminMessageGame
    siteUrl: string
    replyable: boolean
    locale: Locale
}

const messageParagraph = {
    margin: 0,
    fontSize: '15px',
    lineHeight: '1.6',
    color: darkPalette.text,
} satisfies CSSProperties

const laterParagraph = { ...messageParagraph, marginTop: '12px' } satisfies CSSProperties

const replyNote = { ...styles.panelDetail, margin: '12px 0 0' } satisfies CSSProperties

const paragraphs = (message: string): string[][] =>
    message
        .trim()
        .split(/\n\s*\n/)
        .map((paragraph) => paragraph.split('\n'))

export const adminMessageSubject = ({
    game,
    locale,
}: Pick<AdminMessageProps, 'game' | 'locale'>): string =>
    game
        ? m.email_admin_message_subject({ game: game.gameName }, { locale })
        : m.email_admin_message_subject_general({}, { locale })

export const AdminMessage = ({ message, game, siteUrl, replyable, locale }: AdminMessageProps) => {
    const url = game?.url ?? siteUrl
    return (
        <DarkCardEmail
            locale={locale}
            preview={
                game
                    ? m.email_admin_message_preview({ game: game.gameName }, { locale })
                    : m.email_admin_message_subline_general({}, { locale })
            }
            wordmarkHref={siteUrl}
            eyebrow={m.email_admin_message_eyebrow({}, { locale })}
            heading={game ? game.gameName : m.email_admin_message_heading({}, { locale })}
            subline={
                game
                    ? m.email_admin_message_subline({ title: game.title }, { locale })
                    : m.email_admin_message_subline_general({}, { locale })
            }
            footer={
                <>
                    {game
                        ? m.email_admin_message_footer({}, { locale })
                        : m.email_admin_message_footer_general({}, { locale })}{' '}
                    <ButtonFallback url={url} locale={locale} />
                </>
            }
        >
            <Section style={styles.panel}>
                {paragraphs(message).map((lines, index) => (
                    <Text key={index} style={index === 0 ? messageParagraph : laterParagraph}>
                        {lines.map((line, lineIndex) => (
                            <Fragment key={lineIndex}>
                                {lineIndex > 0 && <br />}
                                {line}
                            </Fragment>
                        ))}
                    </Text>
                ))}
            </Section>
            {replyable && (
                <Text style={replyNote}>{m.email_admin_message_reply({}, { locale })}</Text>
            )}
            <CardButton href={url}>
                {game
                    ? m.email_open_game({}, { locale })
                    : m.email_admin_message_open_site({}, { locale })}
            </CardButton>
        </DarkCardEmail>
    )
}

AdminMessage.PreviewProps = {
    message:
        "Hi Riley, it's been your turn in the league game for four days.\n\nCan you still play? If not, just reply and we'll find a substitute.\n\nThanks,\nSam",
    game: {
        title: 'Fresh Fish',
        gameName: 'Autumn League · Group A · Table 2',
        url: 'https://boardtogether.games/game/abc',
    },
    siteUrl: 'https://boardtogether.games',
    replyable: true,
    locale: baseLocale,
} satisfies AdminMessageProps

export default AdminMessage

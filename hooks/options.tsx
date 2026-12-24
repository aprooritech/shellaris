// The "Einstellungen" tab: everything about the look in one place, each choice one press away.
import { atom, read, update } from 'claude-code'
import type { EngineInterface, RenderElement, RenderInput } from 'claude-code'

import { closeMenu, registerCommand } from './bar'
import { LANGUAGES, later, t } from './i18n'
import type { Language } from './i18n'
import { button } from './pill'
import { changeSettings, P, S, THEMES } from './settings'
import type { Settings } from './settings'
import { cells, ICON } from './ui'
import { changeFenster, readFenster } from './window'
import type { Fenster } from './window'

const tick = atom({ plugin: 'shellaris', key: 'options' } as const, 0, { shape: 'options-1' })

async function setWindow($: EngineInterface, patch: Fenster) {
  if (!(await changeFenster($, patch).catch(() => false))) $.ui.toast(t('The settings of Windows Terminal could not be changed'))
  await update($, tick, n => n + 1)
}

const NO_IMAGE: Fenster = { backgroundImage: undefined, backgroundImageOpacity: undefined, backgroundImageStretchMode: undefined }
const withImage = (path: string): Fenster => ({ backgroundImage: path, backgroundImageOpacity: 0.25, backgroundImageStretchMode: 'uniformToFill' })

const SHOW: [string, [keyof Settings, string][]][] = [
  [later('Bottom'), [['leiste', later('Button bar')], ['info', later('Line with model, context, usage, Git')], ['tasten', later('Keys line (F2, F3 …)')], ['modus', later('Hints beside “auto mode on”')]]],
  [later('In the chat'), [['start', later('Start picture')], ['fragen', later('Questions as cards')], ['bilder', later('Pictures in replies')]]],
  [later('Everywhere'), [['rund', later('Round buttons')], ['bewegung', later('Animations')], ['panel', later('Open the side panel at the start')], ['mini', later('Small network while the panel is closed')], ['fremde', later('Lines of other mods')]]],
]
const CLAUDE: Record<string, string> = { auto: later('Automatic'), dark: later('Dark'), light: later('Light'), 'dark-daltonized': later('Dark, colour-blind'), 'light-daltonized': later('Light, colour-blind'), 'dark-ansi': later('Dark, simple'), 'light-ansi': later('Light, simple') }

export async function drawOptions($: EngineInterface, e: RenderInput<'Pane'>): Promise<RenderElement> {
  const { Box, Button, Input, Text } = $.ui.resolve(e)
  await read($, tick)
  const [fenster, rows] = await Promise.all([readFenster($), $.config.list().catch(() => [])])
  const theme = rows.find(r => r.key === 'theme'), opacity = fenster?.opacity ?? 100
  const pill = (key: string, label: string, isOn: boolean, onPress: () => Promise<unknown>, ink = P.accent) => button({ Box, Button, Text }, key, label, onPress, isOn ? { ground: ink, ink: P.on, isBold: true } : { ground: P.raised, ink: ink === P.accent ? P.soft : ink })
  // A free row between a name and its choices and between rows of choices, two before the next name.
  const row = (title: string, pills: RenderElement[], note = '') => <Box flexDirection="column" marginBottom={2} rowGap={1}><Text color={P.soft}>{title}{note !== '' && <Text color={P.dim}>  {note}</Text>}</Text><Box columnGap={1} rowGap={1} flexWrap="wrap">{pills}</Box></Box>
  const pick = <K extends 'antwort' | 'netz' | 'grund' | 'staerke'>(field: K, names: Record<Settings[K], string>) => (Object.entries(names) as [Settings[K], string][]).map(([id, name]) => pill(`${field}:${id}`, name, S[field] === id, () => changeSettings($, { [field]: id } as Partial<Settings>)))
  const head = (text: string) => <Box marginBottom={1}><Text bold color={P.accent}>{text} <Text color={P.line}>{'─'.repeat(Math.max(0, e.props.bodyColumns - 5 - cells(text)))}</Text></Text></Box>
  return (
    <Box flexDirection="column" overflowY="scroll" paddingRight={3}>
      {row(t('Language'), (Object.entries(LANGUAGES) as [Language, string][]).map(([id, name]) => pill(`sprache:${id}`, name, S.sprache === id, async () => { await changeSettings($, { sprache: id }); await closeMenu($); await registerCommand($).catch(() => {}) })))}
      {head(t('Look'))}
      {row(t('Colour theme'), Object.entries(THEMES).map(([id, p]) => pill(`thema:${id}`, `● ${t(p.name)}`, S.thema === id, () => changeSettings($, { thema: id }), p.accent)))}
      {row(t('Messages'), pick('antwort', { karten: t('Cards'), schlicht: t('Light frames'), original: t('Original') }))}
      {row(t('Agent network'), pick('netz', { kugel: t('Sphere'), galaxie: t('Galaxy'), gehirn: t('Brain') }))}
      {row(t('Background in the chat'), pick('grund', { aus: t('Off'), sterne: t('Stars'), matrix: t('Matrix'), wellen: t('Waves'), schnee: t('Snow'), regen: t('Rain'), glut: t('Embers'), licht: t('Aurora'), faden: t('Threads'), raster: t('Grid') }))}
      {S.grund !== 'aus' && row(t('Strength of the background'), pick('staerke', { zart: t('Subtle'), normal: t('Normal'), stark: t('Strong') }))}
      {theme?.options !== undefined && row(t('Claude\'s own colours'), [pill('claude:shellaris', t('Like the colour theme'), theme.value === 'custom:shellaris', async () => {
        if (theme.value === 'custom:shellaris') return
        $.ui.toast(t('Choose “Shellaris” in the list and press Enter'), { timeoutMs: 9000 })
        await $.command.run({ command: 'theme', args: '' })
      }), ...theme.options.filter(o => !o.endsWith('-ansi') || o === theme.value).map(o => pill(`claude:${o}`, t(CLAUDE[o] ?? o), theme.value === o, async () => { await $.config.set({ key: 'theme', value: o }); await update($, tick, n => n + 1) }))], t('for all chats'))}
      {head(t('Terminal window'))}
      {fenster === undefined ? <Box marginBottom={1}><Text color={P.dim}>{t('Windows Terminal was not found.')}</Text></Box> : (
        <Box flexDirection="column">
          {row(t('Opacity in %'), [100, 95, 90, 80, 70, 60, 50].map(n => pill(`deck:${n}`, `${n}`, opacity === n, () => setWindow($, { opacity: n }))), t('less = more see-through'))}
          {row(t('See-through like'), [pill('acryl:an', t('Frosted glass'), fenster.useAcrylic === true, () => setWindow($, { useAcrylic: true, opacity: opacity === 100 ? 80 : opacity })), pill('acryl:aus', t('Clear glass'), fenster.useAcrylic !== true, () => setWindow($, { useAcrylic: false }))])}
          {row(t('Background picture'), [pill('bild:aus', t('None'), fenster.backgroundImage === undefined, () => setWindow($, NO_IMAGE)), pill('bild:desktop', t('Desktop picture'), fenster.backgroundImage === 'desktopWallpaper', () => setWindow($, withImage('desktopWallpaper')))])}
          {fenster.backgroundImage !== undefined && row(t('Strength of the picture in %'), [10, 25, 40, 60].map(n => pill(`stark:${n}`, `${n}`, fenster.backgroundImageOpacity === n / 100, () => setWindow($, { backgroundImageOpacity: n / 100 }))))}
          <Input key="bild" placeholder={t('or the path of a picture, then Enter')} value={fenster.backgroundImage === 'desktopWallpaper' ? '' : fenster.backgroundImage ?? ''} submitLabel={t('take')} onSubmit={v => void (async () => {
            const path = v.trim().replace(/^"|"$/g, '')
            if (path !== '' && !/^([a-z]:[\\/]|\\\\)/i.test(path)) return $.ui.toast(t('Give the whole path, such as {0}', 'C:\\Pictures\\sea.jpg'))
            if (path !== '' && !(await $.fs.exists(path).catch(() => false))) return $.ui.toast(t('There is no such picture'))
            await setWindow($, path === '' ? NO_IMAGE : withImage(path))
          })().catch(() => {})} />
          <Text> </Text>
        </Box>
      )}
      {head(t('Show'))}
      {SHOW.map(([title, fields]) => (
        <Box flexDirection="column" marginBottom={1}>
          <Text color={P.soft}>{t(title)}</Text>
          {fields.map(([field, name]) => (
            <Button key={`zeigen:${field}`} plain onPress={() => changeSettings($, { [field]: !S[field] } as Partial<Settings>)}>
              <Text color={S[field] ? P.accent : P.dim}>  {S[field] ? ICON.aufgabe : ICON.offen}</Text>  <Text color={S[field] ? P.text : P.dim}>{t(name)}</Text>
            </Button>
          ))}
        </Box>
      ))}
    </Box>
  )
}

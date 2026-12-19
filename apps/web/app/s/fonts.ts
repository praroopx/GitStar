import { Albert_Sans, Anek_Devanagari, Anek_Latin, Besley, Martel, Source_Serif_4 } from 'next/font/google'

// A site uses one style, so nothing is preloaded: the browser fetches only the fonts and scripts it draws.
const albert = Albert_Sans({ variable: '--albert', preload: false })
const anek = Anek_Latin({ variable: '--anek', axes: ['wdth'], preload: false })
const anekHindi = Anek_Devanagari({ variable: '--anek-hindi', axes: ['wdth'], preload: false })
const besley = Besley({ variable: '--besley', preload: false })
const source = Source_Serif_4({ variable: '--source', preload: false })
const martel = Martel({ variable: '--martel', weight: ['400', '700'], preload: false })

export const fonts = {
  calm: `${albert.variable} ${anekHindi.variable}`,
  bold: `${anek.variable} ${anekHindi.variable}`,
  classic: `${besley.variable} ${source.variable} ${martel.variable}`,
}

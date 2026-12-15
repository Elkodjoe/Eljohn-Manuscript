// Offline common-word translations — bundled, no network. Limited by design:
// covers everyday words; anything missing shows "not in offline dictionary".

export const TRANSLATION_LANGS = [
  'French', 'Spanish', 'German', 'Portuguese', 'Italian', 'Swahili',
  'Hausa', 'Yoruba', 'Igbo', 'Arabic', 'Chinese',
] as const

export type TranslationLang = (typeof TRANSLATION_LANGS)[number]

const EN = [
  'hello', 'yes', 'no', 'please', 'thank you', 'water', 'food', 'bread', 'house', 'home',
  'book', 'friend', 'family', 'mother', 'father', 'love', 'peace', 'day', 'night', 'morning',
  'sun', 'moon', 'star', 'tree', 'river', 'mountain', 'man', 'woman', 'child', 'good',
  'bad', 'big', 'small', 'one', 'two', 'three', 'work', 'time', 'life', 'road',
]

type Row = [string, string, string, string, string, string, string, string, string, string, string, string]

const ROWS: Row[] = [
  //                     French      Spanish     German      Portuguese  Italian     Swahili    Hausa       Yoruba           Igbo          Arabic      Chinese
  ['hello',          'bonjour',   'hola',      'hallo',     'olá',      'ciao',     'hujambo',  'sannu',    'pẹlẹ o',        'ndewo',      'مرحبا',    '你好'],
  ['yes',            'oui',       'sí',        'ja',        'sim',      'sì',       'ndiyo',    'i',        'bẹ́ẹ̀ni',        'eeh',        'نعم',      '是'],
  ['no',             'non',       'no',        'nein',      'não',      'no',       'hapana',   "a'a",      'rárá',          'mba',        'لا',       '不'],
  ['please',         "s'il vous plaît", 'por favor', 'bitte', 'por favor', 'per favore', 'tafadhali', 'don Allah', 'jọ̀wọ́',       'biko',       'من فضلك',  '请'],
  ['thank you',      'merci',     'gracias',   'danke',     'obrigado', 'grazie',   'asante',   'na gode',  'o ṣeun',        'daalụ',      'شكرا',     '谢谢'],
  ['water',          'eau',       'agua',      'Wasser',    'água',     'acqua',    'maji',     'ruwa',     'omi',           'mmiri',      'ماء',      '水'],
  ['food',           'nourriture', 'comida',   'Essen',     'comida',   'cibo',     'chakula',  'abinci',   'oúnjẹ',         'nri',        'طعام',     '食物'],
  ['bread',          'pain',      'pan',       'Brot',      'pão',      'pane',     'mkate',    'gurasa',   'búrẹ́dì',        'achịcha',    'خبز',      '面包'],
  ['house',          'maison',    'casa',      'Haus',      'casa',     'casa',     'nyumba',   'gida',     'ilé',           'ụlọ',        'بيت',      '房子'],
  ['home',           'foyer',     'hogar',     'Zuhause',   'lar',      'casa',     'nyumbani', 'gida',     'ilé',           'ụlọ',        'بيت',      '家'],
  ['book',           'livre',     'libro',     'Buch',      'livro',    'libro',    'kitabu',   'littafi',  'ìwé',           'akwụkwọ',    'كتاب',     '书'],
  ['friend',         'ami',       'amigo',     'Freund',    'amigo',    'amico',    'rafiki',   'aboki',    'ọrẹ́',           'enyi',       'صديق',     '朋友'],
  ['family',         'famille',   'familia',   'Familie',   'família',  'famiglia', 'familia',  'iyali',    'idile',         'ezinụlọ',    'أسرة',     '家庭'],
  ['mother',         'mère',      'madre',     'Mutter',    'mãe',      'madre',    'mama',     'uwa',      'ìyá',           'nne',        'أم',       '母亲'],
  ['father',         'père',      'padre',     'Vater',     'pai',      'padre',    'baba',     'uba',      'baba',          'nna',        'أب',       '父亲'],
  ['love',           'amour',     'amor',      'Liebe',     'amor',     'amore',    'upendo',   'kauna',    'ifẹ́',           'ịhụnanya',   'حب',       '爱'],
  ['peace',          'paix',      'paz',       'Frieden',   'paz',      'pace',     'amani',    'zaman lafiya', 'àlàáfíà',    'udo',        'سلام',     '和平'],
  ['day',            'jour',      'día',       'Tag',       'dia',      'giorno',   'siku',     'rana',     'ọjọ́',           'ụbọchị',     'يوم',      '天'],
  ['night',          'nuit',      'noche',     'Nacht',     'noite',    'notte',    'usiku',    'dare',     'òru',           'abalị',      'ليل',      '夜'],
  ['morning',        'matin',     'mañana',    'Morgen',    'manhã',    'mattina',  'asubuhi',  'safe',     'àárọ̀',          'ụtụtụ',      'صباح',     '早上'],
  ['sun',            'soleil',    'sol',       'Sonne',     'sol',      'sole',     'jua',      'rana',     'òòrùn',         'anyanwụ',    'شمس',      '太阳'],
  ['moon',           'lune',      'luna',      'Mond',      'lua',      'luna',     'mwezi',    'watse',    'òṣùpá',         'onwa',       'قمر',      '月亮'],
  ['star',           'étoile',    'estrella',  'Stern',     'estrela',  'stella',   'nyota',    'tauraro',  'ìràwọ̀',         'kpakpando',  'نجم',      '星'],
  ['tree',           'arbre',     'árbol',     'Baum',      'árvore',   'albero',   'mti',      'itace',    'igi',           'osisi',      'شجرة',     '树'],
  ['river',          'rivière',   'río',       'Fluss',     'rio',      'fiume',    'mto',      'kogi',     'odò',           'osimiri',    'نهر',      '河'],
  ['mountain',       'montagne',  'montaña',   'Berg',      'montanha', 'montagna', 'mlima',    'dutse',    'òkè',           'ugwu',       'جبل',      '山'],
  ['man',            'homme',     'hombre',    'Mann',      'homem',    'uomo',     'mwanaume', 'namiji',   'ọkùnrin',       'nwoke',      'رجل',      '男人'],
  ['woman',          'femme',     'mujer',     'Frau',      'mulher',   'donna',    'mwanamke', 'mace',     'obìnrin',       'nwanyị',     'امرأة',    '女人'],
  ['child',          'enfant',    'niño',      'Kind',      'criança',  'bambino',  'mtoto',    'yaro',     'ọmọ',           'nwa',        'طفل',      '孩子'],
  ['good',           'bon',       'bueno',     'gut',       'bom',      'buono',    'nzuri',    'kyau',     'dára',          'ọma',        'جيد',      '好'],
  ['bad',            'mauvais',   'malo',      'schlecht',  'mau',      'cattivo',  'mbaya',    'mugu',     'búburú',        'ọjọọ',       'سيئ',      '坏'],
  ['big',            'grand',     'grande',    'groß',      'grande',   'grande',   'kubwa',    'babba',    'ńlá',           'ukwu',       'كبير',     '大'],
  ['small',          'petit',     'pequeño',   'klein',     'pequeno',  'piccolo',  'ndogo',    'karami',   'kékeré',        'nta',        'صغير',     '小'],
  ['one',            'un',        'uno',       'eins',      'um',       'uno',      'moja',     'ɗaya',     'ọ̀kan',          'otu',        'واحد',     '一'],
  ['two',            'deux',      'dos',       'zwei',      'dois',     'due',      'mbili',    'biyu',     'èjì',           'abụọ',       'اثنان',    '二'],
  ['three',          'trois',     'tres',      'drei',      'três',     'tre',      'tatu',     'uku',      'ẹ̀ta',           'atọ',        'ثلاثة',    '三'],
  ['work',           'travail',   'trabajo',   'Arbeit',    'trabalho', 'lavoro',   'kazi',     'aiki',     'iṣẹ́',           'ọrụ',        'عمل',      '工作'],
  ['time',           'temps',     'tiempo',    'Zeit',      'tempo',    'tempo',    'wakati',   'lokaci',   'àkókò',         'oge',        'وقت',      '时间'],
  ['life',           'vie',       'vida',      'Leben',     'vida',     'vita',     'maisha',   'rayuwa',   'ayé',           'ndụ',        'حياة',     '生命'],
  ['road',           'route',     'camino',    'Straße',    'estrada',  'strada',   'barabara', 'hanya',    'ọ̀nà',           'ụzọ',        'طريق',     '路'],
]

export const TRANSLATIONS: Record<TranslationLang, Record<string, string>> = (() => {
  const out: Record<string, Record<string, string>> = {}
  for (const lang of TRANSLATION_LANGS) out[lang] = {}
  EN.forEach((word, i) => {
    // row layout: [english, ...11 translations] — column 0 is the word itself
    ROWS[i].forEach((tr, li) => {
      if (li === 0) return
      const lang = TRANSLATION_LANGS[li - 1]
      if (!lang) return
      out[lang][word] = tr
    })
  })
  return out
})()

export function translateWord(lang: TranslationLang, raw: string): string | null {
  const w = (raw || '').trim().toLowerCase().replace(/[^a-z' ]/g, '')
  return TRANSLATIONS[lang][w] ?? null
}

export const MENU_LOCALES = ['ru', 'kk', 'en'] as const
export type MenuLocale = (typeof MENU_LOCALES)[number]
export const DEFAULT_MENU_LOCALE: MenuLocale = 'ru'

/** Short self-names shown in the guest language switcher. */
export const MENU_LOCALE_LABELS: Record<MenuLocale, string> = {
  ru: 'Рус',
  kk: 'Қаз',
  en: 'Eng',
}

const INTL_LOCALES: Record<MenuLocale, string> = {
  ru: 'ru-RU',
  kk: 'kk-KZ',
  en: 'en',
}

const RU_MESSAGES = {
  restaurantMenu: 'Меню ресторана',
  featured: 'Рекомендуем',
  allergens: 'Аллергены: {value}',
  ingredients: 'Состав: {value}',
  socialLinks: 'Социальные сети',
  website: 'Сайт',
  menuSections: 'Разделы меню',
  loadError:
    'Не удалось загрузить меню. Обновите страницу или обратитесь в ресторан.',
  searchLabel: 'Поиск по меню',
  searchPlaceholder: 'Найти блюдо или ингредиент',
  noResults: 'Ничего не найдено.',
  emptyMenu: 'В меню пока нет блюд.',
  languageSwitcher: 'Язык меню',
  itemDetails: 'Подробнее о блюде: {name}',
  closeDetails: 'Закрыть',
  openingHours: 'Часы работы',
  services: 'Услуги',
  dineIn: 'В зале',
  takeout: 'Самовывоз',
  delivery: 'Доставка',
  deliveryFee: 'Стоимость доставки: {value}',
  freeDelivery: 'Бесплатная доставка',
  dayOff: 'Выходной',
  monday: 'Понедельник',
  tuesday: 'Вторник',
  wednesday: 'Среда',
  thursday: 'Четверг',
  friday: 'Пятница',
  saturday: 'Суббота',
  sunday: 'Воскресенье',
  askWaiter: 'Уточните у официанта',
  allSections: 'Все разделы',
  hoursAndContacts: 'Часы и контакты',
  openUntil: 'Открыто до {time}',
  openNow: 'Открыто',
  closedOpensAt: 'Закрыто · откроется в {time}',
  closed: 'Закрыто',
  address: 'Адрес',
  phone: 'Телефон',
  previousSlide: 'Назад',
  nextSlide: 'Вперёд',
  showSlide: 'Показать блюдо {number}',
  allergenSeafood: 'Морепродукты',
  allergenPeanut: 'Арахис',
  allergenLactose: 'Лактоза',
  allergenNut: 'Орехи',
  allergenGluten: 'Глютен',
  allergenFish: 'Рыба',
  allergenVegetarian: 'Вегетарианское',
  allergenSpicy: 'Острое',
  priceFrom: 'от {value}',
  updatedOn: 'Обновлено {date}',
  poweredBy: 'Сделано на Bron',
}

export type MenuMessageKey = keyof typeof RU_MESSAGES

export const MENU_MESSAGES: Record<
  MenuLocale,
  Record<MenuMessageKey, string>
> = {
  ru: RU_MESSAGES,
  kk: {
    restaurantMenu: 'Мейрамхана мәзірі',
    featured: 'Ұсынамыз',
    allergens: 'Аллергендер: {value}',
    ingredients: 'Құрамы: {value}',
    socialLinks: 'Әлеуметтік желілер',
    website: 'Сайт',
    menuSections: 'Мәзір бөлімдері',
    loadError:
      'Мәзірді жүктеу мүмкін болмады. Бетті жаңартыңыз немесе мейрамханаға хабарласыңыз.',
    searchLabel: 'Мәзірден іздеу',
    searchPlaceholder: 'Тағамды немесе ингредиентті іздеу',
    noResults: 'Ештеңе табылмады.',
    emptyMenu: 'Мәзірде әзірге тағамдар жоқ.',
    languageSwitcher: 'Мәзір тілі',
    itemDetails: 'Тағам туралы толығырақ: {name}',
    closeDetails: 'Жабу',
    openingHours: 'Жұмыс уақыты',
    services: 'Қызметтер',
    dineIn: 'Залда',
    takeout: 'Өзі алып кету',
    delivery: 'Жеткізу',
    deliveryFee: 'Жеткізу құны: {value}',
    freeDelivery: 'Тегін жеткізу',
    dayOff: 'Демалыс күні',
    monday: 'Дүйсенбі',
    tuesday: 'Сейсенбі',
    wednesday: 'Сәрсенбі',
    thursday: 'Бейсенбі',
    friday: 'Жұма',
    saturday: 'Сенбі',
    sunday: 'Жексенбі',
    askWaiter: 'Даяшыдан сұраңыз',
    allSections: 'Барлық бөлімдер',
    hoursAndContacts: 'Жұмыс уақыты мен байланыс',
    openUntil: '{time} дейін ашық',
    openNow: 'Ашық',
    closedOpensAt: 'Жабық · {time} ашылады',
    closed: 'Жабық',
    address: 'Мекенжай',
    phone: 'Телефон',
    previousSlide: 'Артқа',
    nextSlide: 'Алға',
    showSlide: '{number}-тағамды көрсету',
    allergenSeafood: 'Теңіз өнімдері',
    allergenPeanut: 'Жержаңғақ',
    allergenLactose: 'Лактоза',
    allergenNut: 'Жаңғақ',
    allergenGluten: 'Глютен',
    allergenFish: 'Балық',
    allergenVegetarian: 'Вегетариандық',
    allergenSpicy: 'Ащы',
    priceFrom: '{value} бастап',
    updatedOn: '{date} жаңартылды',
    poweredBy: 'Bron-да жасалған',
  },
  en: {
    restaurantMenu: 'Restaurant menu',
    featured: 'Recommended',
    allergens: 'Allergens: {value}',
    ingredients: 'Ingredients: {value}',
    socialLinks: 'Social media',
    website: 'Website',
    menuSections: 'Menu sections',
    loadError:
      'Could not load the menu. Refresh the page or contact the restaurant.',
    searchLabel: 'Search the menu',
    searchPlaceholder: 'Find a dish or ingredient',
    noResults: 'Nothing found.',
    emptyMenu: 'There are no dishes on the menu yet.',
    languageSwitcher: 'Menu language',
    itemDetails: 'More about {name}',
    closeDetails: 'Close',
    openingHours: 'Opening hours',
    services: 'Services',
    dineIn: 'Dine in',
    takeout: 'Takeout',
    delivery: 'Delivery',
    deliveryFee: 'Delivery fee: {value}',
    freeDelivery: 'Free delivery',
    dayOff: 'Closed',
    monday: 'Monday',
    tuesday: 'Tuesday',
    wednesday: 'Wednesday',
    thursday: 'Thursday',
    friday: 'Friday',
    saturday: 'Saturday',
    sunday: 'Sunday',
    askWaiter: 'Ask your waiter',
    allSections: 'All sections',
    hoursAndContacts: 'Hours and contacts',
    openUntil: 'Open until {time}',
    openNow: 'Open',
    closedOpensAt: 'Closed · opens at {time}',
    closed: 'Closed',
    address: 'Address',
    phone: 'Phone',
    previousSlide: 'Previous',
    nextSlide: 'Next',
    showSlide: 'Show dish {number}',
    allergenSeafood: 'Seafood',
    allergenPeanut: 'Peanut',
    allergenLactose: 'Lactose',
    allergenNut: 'Nuts',
    allergenGluten: 'Gluten',
    allergenFish: 'Fish',
    allergenVegetarian: 'Vegetarian',
    allergenSpicy: 'Spicy',
    priceFrom: 'from {value}',
    updatedOn: 'Updated {date}',
    poweredBy: 'Powered by Bron',
  },
}

export function t(
  locale: MenuLocale,
  key: MenuMessageKey,
  params: Record<string, string | number> = {},
): string {
  const template = MENU_MESSAGES[locale][key] || MENU_MESSAGES.ru[key]
  return template.replace(/\{(\w+)\}/g, (match, name: string) =>
    name in params ? String(params[name]) : match,
  )
}

export function isMenuLocale(value: unknown): value is MenuLocale {
  return (
    typeof value === 'string' &&
    (MENU_LOCALES as readonly string[]).includes(value)
  )
}

export function intlLocale(locale: MenuLocale): string {
  return INTL_LOCALES[locale]
}

/** Maps a BCP 47 tag (`ru-KZ`, `kk`, `en-US`) to a supported menu locale. */
export function localeFromLanguageTag(tag: string): MenuLocale | undefined {
  const primary = tag.trim().toLowerCase().split(/[-_]/)[0]
  if (primary === 'ru') return 'ru'
  if (primary === 'kk' || primary === 'kz') return 'kk'
  if (primary === 'en') return 'en'
  return undefined
}

/**
 * Picks the guest locale: an explicit stored choice, then the browser
 * languages (an unsupported browser language falls back to English), then
 * the restaurant default, then Russian.
 */
export function resolveMenuLocale({
  stored,
  browserLanguages = [],
  available = MENU_LOCALES,
  restaurantDefault,
}: {
  stored?: unknown
  browserLanguages?: readonly string[]
  available?: readonly MenuLocale[]
  restaurantDefault?: unknown
}): MenuLocale {
  const isAvailable = (value: unknown): value is MenuLocale =>
    isMenuLocale(value) && available.includes(value)

  if (isAvailable(stored)) return stored

  const languages = browserLanguages.filter((tag) => tag.trim().length > 0)
  for (const tag of languages) {
    const locale = localeFromLanguageTag(tag)
    if (isAvailable(locale)) return locale
  }
  if (languages.length > 0 && isAvailable('en')) return 'en'

  if (isAvailable(restaurantDefault)) return restaurantDefault
  if (isAvailable(DEFAULT_MENU_LOCALE)) return DEFAULT_MENU_LOCALE
  return available[0] ?? DEFAULT_MENU_LOCALE
}

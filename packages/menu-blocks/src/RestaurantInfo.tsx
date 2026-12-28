import { ChevronRight, MapPin, Phone } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { formatPrice } from './format'
import { t, type MenuLocale } from './i18n'
import {
  formatTime,
  localMoment,
  OPENING_WEEKDAYS,
  openingStatus,
} from './opening-hours'
import type { PublicMenuPayload } from './payload'

type Restaurant = PublicMenuPayload['restaurant']

function addressText(address: Restaurant['address']): string {
  return [
    address.address_line1,
    address.address_line2,
    address.city,
    address.state,
    address.country,
    address.pincode,
  ]
    .filter((value): value is string => typeof value === 'string' && value.length > 0)
    .join(', ')
}

/** Groups +7 / 8 numbers as `+7 775 151 61 89`; other formats stay as entered. */
export function formatPhone(phone: string): string {
  const digits = phone.replace(/\D/g, '')
  const match = /^[78](\d{3})(\d{3})(\d{2})(\d{2})$/.exec(digits)
  return match ? `+7 ${match.slice(1).join(' ')}` : phone
}

function activeServices(restaurant: Restaurant, locale: MenuLocale): string[] {
  return [
    restaurant.services?.dine_in ? t(locale, 'dineIn') : null,
    restaurant.services?.takeout ? t(locale, 'takeout') : null,
    restaurant.services?.delivery ? t(locale, 'delivery') : null,
  ].filter((service): service is string => service !== null)
}

/** Open/closed pill; it opens the contacts, hours and services dialog. */
export function RestaurantInfoButton({
  restaurant,
  locale,
  onOpen,
}: {
  restaurant: Restaurant
  locale: MenuLocale
  onOpen?: (trigger: HTMLButtonElement) => void
}) {
  const [now, setNow] = useState(() => new Date())

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 60_000)
    return () => window.clearInterval(timer)
  }, [])

  const hours = restaurant.opening_hours
  const hasHours = OPENING_WEEKDAYS.some((day) => (hours?.days[day]?.length ?? 0) > 0)
  if (
    !hasHours &&
    !restaurant.phone &&
    !addressText(restaurant.address) &&
    activeServices(restaurant, locale).length === 0
  ) {
    return null
  }
  const status = hours && hasHours ? openingStatus(hours, now, locale) : null
  const label = status?.label ?? t(locale, 'hoursAndContacts')

  return (
    <button
      type="button"
      className="restaurant-info-button"
      aria-haspopup="dialog"
      aria-label={status ? `${t(locale, 'hoursAndContacts')}: ${label}` : label}
      onClick={(event) => onOpen?.(event.currentTarget)}
    >
      {status && (
        <span
          aria-hidden
          className={status.open ? 'restaurant-status-dot is-open' : 'restaurant-status-dot'}
        />
      )}
      <span>{label}</span>
      <ChevronRight aria-hidden size={14} />
    </button>
  )
}

export function RestaurantInfoDialog({
  restaurant,
  locale,
  onClose,
}: {
  restaurant: Restaurant
  locale: MenuLocale
  onClose: () => void
}) {
  const closeButton = useRef<HTMLButtonElement>(null)
  const address = addressText(restaurant.address)
  const phoneHref = restaurant.phone?.replace(/[^\d+*#;]/g, '')
  const services = activeServices(restaurant, locale)
  const hours = restaurant.opening_hours
  const hasHours = OPENING_WEEKDAYS.some((day) => (hours?.days[day]?.length ?? 0) > 0)
  const now = new Date()
  const today = hours ? localMoment(now, hours.timezone).day : null
  const status = hours && hasHours ? openingStatus(hours, now, locale) : null

  useEffect(() => {
    closeButton.current?.focus()
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [onClose])

  return (
    <div
      className="menu-dialog-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <div
        className="menu-item-dialog restaurant-information"
        role="dialog"
        aria-modal="true"
        aria-labelledby="menu-info-dialog-title"
      >
        <button
          ref={closeButton}
          className="menu-dialog-close"
          type="button"
          aria-label={t(locale, 'closeDetails')}
          onClick={onClose}
        >
          ×
        </button>
        <header className="restaurant-info-header">
          <h2 id="menu-info-dialog-title">{restaurant.name}</h2>
          {status && (
            <span className="restaurant-info-status">
              <span
                aria-hidden
                className={status.open ? 'restaurant-status-dot is-open' : 'restaurant-status-dot'}
              />
              {status.label}
            </span>
          )}
        </header>
        {(address || restaurant.phone) && (
          <address className="restaurant-info-contacts">
            {address && (
              <a
                className="restaurant-info-row"
                href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`}
                target="_blank"
                rel="noreferrer"
              >
                <MapPin aria-hidden size={18} />
                <span>{address}</span>
              </a>
            )}
            {restaurant.phone && phoneHref && (
              <a className="restaurant-info-row" href={`tel:${phoneHref}`}>
                <Phone aria-hidden size={18} />
                <span>{formatPhone(restaurant.phone)}</span>
              </a>
            )}
          </address>
        )}
        {hours && hasHours && (
          <section className="restaurant-info-section" aria-label={t(locale, 'openingHours')}>
            <h3>{t(locale, 'openingHours')}</h3>
            <ul className="restaurant-opening-hours">
              {OPENING_WEEKDAYS.map((day) => {
                const windows = hours.days[day] ?? []
                return (
                  <li
                    key={day}
                    className={windows.length === 0 ? 'is-day-off' : undefined}
                    aria-current={day === today ? 'date' : undefined}
                  >
                    <span>{t(locale, day)}</span>
                    <span className="restaurant-opening-times">
                      {windows.length === 0
                        ? t(locale, 'dayOff')
                        : windows.map(({ service, opens, closes }) => (
                            <span key={`${service}-${opens}`}>
                              {/* One window per day needs no service label. */}
                              {windows.length > 1 && service ? `${service} ` : ''}
                              {formatTime(opens)}–{formatTime(closes)}
                            </span>
                          ))}
                    </span>
                  </li>
                )
              })}
            </ul>
          </section>
        )}
        {services.length > 0 && (
          <section className="restaurant-info-section" aria-label={t(locale, 'services')}>
            <h3>{t(locale, 'services')}</h3>
            <ul className="restaurant-services">
              {services.map((service) => (
                <li key={service}>{service}</li>
              ))}
            </ul>
            {restaurant.services?.delivery && restaurant.delivery_fee !== undefined && (
              <p className="restaurant-delivery-fee">
                {restaurant.delivery_fee > 0
                  ? t(locale, 'deliveryFee', {
                      value: formatPrice(restaurant.delivery_fee, restaurant.currency, locale),
                    })
                  : t(locale, 'freeDelivery')}
              </p>
            )}
          </section>
        )}
      </div>
    </div>
  )
}

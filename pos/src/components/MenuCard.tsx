import { FC } from 'react';
import { MenuItemCard } from '@ury/ui';
import { formatCurrency } from '@ury/core';
import { t } from '../i18n';
import {
  getAvailabilityTranslationKey,
  ItemAvailability,
} from '../lib/availability-api';

interface MenuCardProps {
  id: string;
  name: string;
  price: number;
  item_image: string | null;
  course?: string;
  item: string;
  onClick?: () => void;
  disabled?: boolean;
  /** Loaded by the owning list (`useMenuAvailability`); absent means unknown. */
  availability?: ItemAvailability | null;
  showImage?: boolean;
}

const MenuCard: FC<MenuCardProps> = ({
  name,
  price,
  item_image,
  course,
  item: _item,
  onClick,
  disabled,
  availability,
  showImage = true,
}) => {
  // `available_qty == null` means "unconstrained" (e.g. an "Always
  // Available" override) -- never treat it as zero/out-of-stock.
  const isUnavailable =
    !!availability &&
    (!availability.sellable ||
      (availability.available_qty != null && availability.available_qty <= 0));
  const unavailableMessage = isUnavailable
    ? t(getAvailabilityTranslationKey(availability?.reason_code))
    : null;

  // Determine badge variant and text for availability status
  const getAvailabilityTag = (): {
    variant: 'tagDestructive' | 'tagWarning' | 'tagSuccess';
    text: string;
    showDot: boolean;
  } | null => {
    if (!availability) return null;

    if (
      !availability.sellable ||
      (availability.available_qty != null && availability.available_qty <= 0)
    ) {
      return {
        variant: 'tagDestructive',
        text: unavailableMessage || t('availability.unavailable'),
        showDot: false,
      };
    }

    if (availability.available_qty != null && availability.available_qty < 5) {
      return {
        variant: 'tagWarning',
        text: t('availability.left', { count: availability.available_qty }),
        showDot: false,
      };
    }

    if (availability.available_qty == null) {
      return { variant: 'tagSuccess', text: t('availability.available'), showDot: true };
    }

    return {
      variant: 'tagSuccess',
      text: t('availability.left', { count: availability.available_qty }),
      showDot: true,
    };
  };

  const availabilityTag = getAvailabilityTag();

  return (
    <MenuItemCard
      name={name}
      priceLabel={formatCurrency(price)}
      imageUrl={showImage ? item_image : null}
      course={course}
      onClick={onClick}
      disabled={disabled || isUnavailable}
      availabilityTag={availabilityTag}
    />
  );
};

export default MenuCard;

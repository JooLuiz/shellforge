import PrettyIcons from "js-pretty-icons";
import { useTranslation } from "../../../i18n";

const FAVORITE_ICON_SIZE = 28;

interface FavoriteToggleProps {
  isFavorite: boolean;
  disabled: boolean;
  onToggle: () => void;
}

export function FavoriteToggle({
  isFavorite,
  disabled,
  onToggle,
}: FavoriteToggleProps): JSX.Element {
  const { t } = useTranslation();
  const label = isFavorite ? t.customActions.favoriteRemove : t.customActions.favoriteAdd;
  return (
    <button
      type="button"
      className={isFavorite ? "favorite-toggle favorite-toggle--active" : "favorite-toggle"}
      aria-label={label}
      aria-pressed={isFavorite}
      title={label}
      disabled={disabled}
      onClick={onToggle}
    >
      <PrettyIcons
        icon={isFavorite ? "star-filled" : "star"}
        width={FAVORITE_ICON_SIZE}
        height={FAVORITE_ICON_SIZE}
        color="currentColor"
      />
    </button>
  );
}

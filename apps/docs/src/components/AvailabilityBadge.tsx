import { AVAILABILITY } from '../content/docs';
import type { Availability } from '../content/docs';

interface AvailabilityBadgeProps {
  availability: Availability;
  compact?: boolean;
}

export function AvailabilityBadge(props: AvailabilityBadgeProps) {
  const entry = () => AVAILABILITY[props.availability];

  return (
    <span
      class={`availability-badge availability-${props.availability}`}
      title={entry().description}
      aria-label={`Availability: ${entry().label}`}
    >
      <span class="availability-dot" aria-hidden="true" />
      {props.compact ? entry().label.replace('Available in ', '') : entry().label}
    </span>
  );
}

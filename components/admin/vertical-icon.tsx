import type { LucideIcon } from 'lucide-react';
import {
  Building2,
  Church,
  GraduationCap,
  HandHeart,
  Hotel,
  Star,
  Store,
  Trophy,
  UsersRound,
} from 'lucide-react';
import type { VerticalIconKey } from '@/modules/organizations';

const verticalIcons: Record<VerticalIconKey, LucideIcon> = {
  building: Building2,
  church: Church,
  graduation_cap: GraduationCap,
  heart_handshake: HandHeart,
  hotel: Hotel,
  star: Star,
  store: Store,
  trophy: Trophy,
  users: UsersRound,
};

export function VerticalIcon({
  iconKey,
  className,
}: {
  iconKey: VerticalIconKey;
  className?: string;
}) {
  const Icon = verticalIcons[iconKey];
  return <Icon aria-hidden="true" className={className} />;
}

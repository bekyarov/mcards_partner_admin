import { PartnerGatedModulePage } from '@/components/admin/gated-admin-module';

export default function ModerationPage() {
  return (
    <PartnerGatedModulePage
      capability="Configuration moderation"
      phase="Mensa M01"
      title="Moderation"
    />
  );
}

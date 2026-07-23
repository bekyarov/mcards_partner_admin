import { PartnerGatedModulePage } from '@/components/admin/gated-admin-module';

export default function PartnerLandingPreviewPage() {
  return (
    <PartnerGatedModulePage
      capability="Published Agency site preview"
      phase="Norma N02–N03"
      title="Landing preview"
    />
  );
}

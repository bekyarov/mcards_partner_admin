import { PartnerGatedModulePage } from '@/components/admin/gated-admin-module';

export default function PartnerLandingBuilderPage() {
  return (
    <PartnerGatedModulePage
      capability="Agency site editing and publication"
      phase="Norma N02–N03"
      title="Landing page"
    />
  );
}

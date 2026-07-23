import { PartnerGatedModulePage } from '@/components/admin/gated-admin-module';

export default function DistributorApplicationPage() {
  return (
    <PartnerGatedModulePage
      capability="Distributor application review and provisioning"
      phase="Norma N01"
      title="Distributor application"
    />
  );
}

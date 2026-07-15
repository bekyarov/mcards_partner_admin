import { NetworkBrandPage } from "@/components/network-brand-page";
import { partnerSiteNetworkConfig } from "@/components/v2/admin/page-builder-data";

export default function B2BSignupPage() {
  return <NetworkBrandPage network={partnerSiteNetworkConfig} />;
}

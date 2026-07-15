import { NetworkBrandPage, networks } from "@/components/network-brand-page";

export default function HomePage() {
  return <NetworkBrandPage network={networks[0]} />;
}

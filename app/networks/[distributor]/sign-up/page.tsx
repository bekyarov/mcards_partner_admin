import type { Metadata } from 'next';
import {
  PublicSitePage,
  publicSiteMetadata,
} from '../public-site-page';

type PageProps = {
  params: Promise<{ distributor: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export async function generateMetadata({
  params,
}: PageProps): Promise<Metadata> {
  const { distributor } = await params;
  return publicSiteMetadata(`/networks/${distributor}/sign-up`);
}

export default async function DistributorSignupPage({
  params,
  searchParams,
}: PageProps) {
  const { distributor } = await params;
  return (
    <PublicSitePage
      pathname={`/networks/${distributor}/sign-up`}
      searchParams={await searchParams}
    />
  );
}

import type { Metadata } from 'next';
import {
  PublicSitePage,
  publicSiteMetadata,
} from './public-site-page';

type PageProps = {
  params: Promise<{ distributor: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export async function generateMetadata({
  params,
}: PageProps): Promise<Metadata> {
  const { distributor } = await params;
  return publicSiteMetadata(`/networks/${distributor}`);
}

export default async function DistributorPublicPage({
  params,
  searchParams,
}: PageProps) {
  const { distributor } = await params;
  return (
    <PublicSitePage
      pathname={`/networks/${distributor}`}
      searchParams={await searchParams}
    />
  );
}

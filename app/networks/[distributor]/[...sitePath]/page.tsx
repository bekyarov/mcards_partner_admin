import type { Metadata } from 'next';
import {
  PublicSitePage,
  publicSiteMetadata,
} from '../public-site-page';

type PageProps = {
  params: Promise<{ distributor: string; sitePath: string[] }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

function pathname(params: {
  distributor: string;
  sitePath: string[];
}) {
  return `/networks/${params.distributor}/${params.sitePath.join('/')}`;
}

export async function generateMetadata({
  params,
}: PageProps): Promise<Metadata> {
  return publicSiteMetadata(pathname(await params));
}

export default async function CompiledPublicSitePage({
  params,
  searchParams,
}: PageProps) {
  return (
    <PublicSitePage
      pathname={pathname(await params)}
      searchParams={await searchParams}
    />
  );
}

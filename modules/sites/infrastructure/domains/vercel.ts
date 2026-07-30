import type {
  DomainDnsInstruction,
  DomainProviderState,
  SiteDomainProvider,
} from '../../application/domains';
import { SiteInvariantError } from '../../application/sites';

type VercelDomain = {
  name?: string;
  verified?: boolean;
  verification?: Array<{
    type?: string;
    domain?: string;
    value?: string;
    reason?: string;
  }>;
};

type VercelDomainConfig = {
  misconfigured?: boolean;
  recommendedCNAME?: Array<{ rank?: number; value?: string }>;
  recommendedIPv4?: Array<{ rank?: number; value?: string }>;
};

function configuration(
  environment: Readonly<Record<string, string | undefined>>
) {
  const token = environment.VERCEL_API_TOKEN?.trim();
  const projectId =
    environment.VERCEL_PROJECT_ID?.trim() ||
    environment.VERCEL_PROJECT_NAME?.trim();
  const teamId = environment.VERCEL_TEAM_ID?.trim();
  if (!token || !projectId) {
    throw new SiteInvariantError(
      'Vercel domain integration is not configured',
      'site_domain_provider_unavailable'
    );
  }
  return { token, projectId, teamId };
}

export function createVercelSiteDomainProvider(
  environment: Readonly<Record<string, string | undefined>> = process.env
): SiteDomainProvider {
  const config = configuration(environment);
  const query = config.teamId
    ? `?teamId=${encodeURIComponent(config.teamId)}`
    : '';
  const request = async <T>(path: string, init?: RequestInit) => {
    const response = await fetch(`https://api.vercel.com${path}${query}`, {
      ...init,
      headers: {
        authorization: `Bearer ${config.token}`,
        'content-type': 'application/json',
        ...init?.headers,
      },
      signal: AbortSignal.timeout(15_000),
    });
    if (!response.ok) {
      throw new Error(`Vercel domain request failed with ${response.status}`);
    }
    return (await response.json().catch(() => ({}))) as T;
  };
  const projectPath = `/v10/projects/${encodeURIComponent(
    config.projectId
  )}/domains`;
  const instructions = (
    hostname: string,
    domain: VercelDomain,
    domainConfig: VercelDomainConfig
  ): DomainDnsInstruction[] => {
    const verification = (domain.verification ?? []).flatMap((entry) =>
      entry.type && entry.domain && entry.value
        ? [
            {
              type: entry.type.toUpperCase() as DomainDnsInstruction['type'],
              name: entry.domain,
              value: entry.value,
              purpose: entry.reason ?? 'Domain ownership verification',
            },
          ]
        : []
    );
    if (verification.length > 0) return verification;
    const cname = domainConfig.recommendedCNAME?.[0]?.value;
    if (cname) {
      return [
        {
          type: 'CNAME',
          name: hostname,
          value: cname,
          purpose: 'Route this hostname to the public site',
        },
      ];
    }
    const address = domainConfig.recommendedIPv4?.[0]?.value;
    return address
      ? [
          {
            type: 'A',
            name: hostname,
            value: address,
            purpose: 'Route this hostname to the public site',
          },
        ]
      : [];
  };
  const inspect = async (
    hostname: string,
    domain: VercelDomain
  ): Promise<DomainProviderState> => {
    const domainConfig = await request<VercelDomainConfig>(
      `/v6/domains/${encodeURIComponent(hostname)}/config`
    );
    const verified = domain.verified === true;
    return {
      providerDomainId: hostname,
      verified,
      tlsReady: verified && domainConfig.misconfigured === false,
      dnsInstructions: instructions(hostname, domain, domainConfig),
      state: {
        verified,
        misconfigured: domainConfig.misconfigured ?? null,
      },
    };
  };
  return {
    name: 'vercel',
    async provision(hostname) {
      const domain = await request<VercelDomain>(projectPath, {
        method: 'POST',
        body: JSON.stringify({ name: hostname }),
      });
      return inspect(hostname, domain);
    },
    async verify(hostname) {
      const domain = await request<VercelDomain>(
        `/v9/projects/${encodeURIComponent(
          config.projectId
        )}/domains/${encodeURIComponent(hostname)}/verify`,
        { method: 'POST' }
      );
      return inspect(hostname, domain);
    },
    async remove(hostname) {
      await request(
        `${projectPath}/${encodeURIComponent(hostname)}`,
        { method: 'DELETE' }
      );
    },
  };
}

import { Suspense } from 'react';
import { notFound } from 'next/navigation';
import {
  AdminContentLoading,
  DistributorAdminPageFrame,
} from '@/components/admin/admin-page-frame';
import { LyraReadConsole } from '@/components/admin/lyra-read-console';
import { CustomCurrencyManager } from '@/components/distributor/custom-currency-manager';
import { GatedProgramControls } from '@/components/distributor/gated-program-controls';
import { MensaProviderControls } from '@/components/distributor/mensa-provider-controls';
import { requirePortalWorkspace } from '@/lib/auth/workspaces';
import { db } from '@/lib/db';
import { distributorConfigurationDefaults } from '@/lib/network-builder/configuration-defaults';
import { loadConfigurationAssets } from '@/modules/integrations-mcards';
import { loadOrganizationSettings } from '@/modules/organizations';
import { loadConfigurationWorkspace } from '@/modules/program-config';

export default function DistributorPerksPage({
  params,
}: {
  params: Promise<{ distributor: string }>;
}) {
  return (
    <DistributorAdminPageFrame
      description="Create and publish branded currency, configure earning behavior, review restrictions, and inspect mapped provider balances."
      title="Benefits"
    >
      <Suspense
        fallback={<AdminContentLoading label="Loading benefit configuration…" variant="form" />}
      >
        <DistributorPerksContent params={params} />
      </Suspense>
    </DistributorAdminPageFrame>
  );
}

async function DistributorPerksContent({
  params,
}: {
  params: Promise<{ distributor: string }>;
}) {
  const { distributor: organizationId } = await params;
  const { session, selectedWorkspace } = await requirePortalWorkspace(
    'distributor',
    organizationId
  );
  if (
    !selectedWorkspace
    || selectedWorkspace.organizationId !== organizationId
  ) {
    notFound();
  }
  const permissions = new Set(selectedWorkspace.permissionKeys);
  const [settings, configuration, assets] = await Promise.all([
    loadOrganizationSettings(db, {
      userId: session.user.id,
      organizationId,
      organizationType: 'distributor',
      requestId: crypto.randomUUID(),
    }),
    loadConfigurationWorkspace(db, {
      userId: session.user.id,
      distributorOrganizationId: organizationId,
      requestId: crypto.randomUUID(),
    }),
    loadConfigurationAssets(db, {
      userId: session.user.id,
      distributorOrganizationId: organizationId,
      requestId: crypto.randomUUID(),
    }),
  ]);
  const defaults = distributorConfigurationDefaults(settings);
  const benefitConfiguration = configuration.configurations.find(
    ({ kind }) => kind === 'benefit_program'
  )!;
  const currencyConfiguration = configuration.configurations.find(
    ({ kind }) => kind === 'currency_display'
  )!;
  const canWrite = permissions.has('distributor.configuration.write');
  const canPublish = permissions.has('distributor.configuration.publish');

  return (
    <div className="space-y-6">
        <CustomCurrencyManager
          benefitConfiguration={benefitConfiguration}
          canPublish={canPublish}
          canWrite={canWrite}
          currencyConfiguration={currencyConfiguration}
          defaultBenefitDocument={defaults.benefit_program}
          defaultCurrencyDocument={defaults.currency_display}
          key={`${benefitConfiguration.draft?.revision ?? 0}:${currencyConfiguration.draft?.revision ?? 0}`}
          organizationId={organizationId}
        />

        <GatedProgramControls
          canWrite={canWrite}
          organizationId={organizationId}
          sections={['currency_restrictions', 'round_up']}
        />

        <MensaProviderControls
          assetPurposes={['mcash_icon']}
          assets={assets.assets.filter(({ purpose }) => purpose === 'mcash_icon')}
          canPublish={canPublish}
          canWrite={canWrite}
          mode="styling"
          organizationId={organizationId}
          showStylingAction={false}
        />

        {permissions.has('distributor.transactions.read') ? (
          <LyraReadConsole
            organizationId={organizationId}
            surfaces={['currency', 'round-ups']}
          />
        ) : null}
    </div>
  );
}

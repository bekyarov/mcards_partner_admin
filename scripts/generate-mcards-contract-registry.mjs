import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as yaml from 'js-yaml';

const scriptDirectory = dirname(fileURLToPath(import.meta.url));
const repositoryRoot = resolve(scriptDirectory, '..');
const snapshotDirectory = join(repositoryRoot, 'docs/contracts/mcards/2026-07-23');
const registryPath = join(
  repositoryRoot,
  'docs/specs/implementation/mcards-operation-registry.md',
);

const contracts = [
  {
    key: 'admin',
    label: 'Admin',
    file: 'admin.swagger.yaml',
    sourceUrl: 'https://staging-us.mcards.com/api-docs/admin/swagger.yaml',
    sha256: 'aed4b25cdec83e888987f848b62c5ba6d18c85b5d48bc470c72064ec85d0cdea',
  },
  {
    key: 'card_distribution',
    label: 'Card Distribution',
    file: 'card-distribution.swagger.yaml',
    sourceUrl:
      'https://staging-us.mcards.com/api-docs/card_distribution/swagger.yaml',
    sha256: 'f20e6a298d0c36b670c42758b74c36ca0bd9c18b2b555a11cd0f1949aec716ed',
  },
  {
    key: 'cards',
    label: 'Cards',
    file: 'cards.swagger.yaml',
    sourceUrl: 'https://staging-us.mcards.com/api-docs/cards/swagger.yaml',
    sha256: '294befc569b7a713412dd1fd12489fe8436d2817ca1382ebe88dbd1e6a5fba30',
  },
  {
    key: 'currency',
    label: 'Currency',
    file: 'currency.swagger.yaml',
    sourceUrl: 'https://staging-us.mcards.com/api-docs/currency/swagger.yaml',
    sha256: '5416648ea684dd9c683e325285dbb9bb811b976611e24a9f742efb4256495d40',
  },
  {
    key: 'distributors',
    label: 'Distributors',
    file: 'distributors.swagger.yaml',
    sourceUrl:
      'https://staging-us.mcards.com/api-docs/distributors/swagger.yaml',
    sha256: 'b41019a7ca8860875ed10503d8279a1e8f24e0ad9681e7752a522128936560f3',
  },
  {
    key: 'marketer',
    label: 'Marketer',
    file: 'marketer.swagger.yaml',
    sourceUrl: 'https://staging-us.mcards.com/api-docs/marketer/swagger.yaml',
    sha256: 'a643d66af775330122cf3c496b0e25d20856e508db820297920484d07264f746',
  },
  {
    key: 'payment',
    label: 'Payment',
    file: 'payment.swagger.yaml',
    sourceUrl: 'https://staging-us.mcards.com/api-docs/payment/swagger.yaml',
    sha256: '4a38133f43cf7b054c827d25cf9d97c88001bc8ec1efd89ef5941fa22a00365e',
  },
  {
    key: 'webhooks',
    label: 'Webhooks',
    file: 'webhooks.swagger.yaml',
    sourceUrl: 'https://staging-us.mcards.com/api-docs/webhooks/swagger.yaml',
    sha256: '8b1dcc54d6775d284518f368d59ecd10b1efcceb734d3bd53e485e920d711ada',
  },
];

const httpMethods = ['get', 'post', 'put', 'patch', 'delete'];

function hash(contents) {
  return createHash('sha256').update(contents).digest('hex');
}

function operationKey(api, method, path) {
  const normalizedPath = path
    .replaceAll(/[{}]/g, '')
    .replaceAll(/[^a-zA-Z0-9]+/g, '.')
    .replaceAll(/^\.+|\.+$/g, '')
    .toLowerCase();
  return `${api}.${method}.${normalizedPath}`;
}

function readPhase(api, path) {
  if (api === 'admin' || api === 'marketer' || api === 'webhooks') return 'L05';
  if (api === 'cards' || api === 'payment') return 'L03';
  if (api === 'currency') return 'L04';
  if (
    path.includes('/transactions')
    || path.includes('/locations')
    || path.includes('/terminals')
    || path.includes('/merchant_categories')
    || path.includes('/card_campaigns')
    || path.includes('/round_up')
  ) {
    return 'L04';
  }
  return 'L02';
}

function guarded(phase, reason) {
  return {
    scope: 'Guarded',
    tier: 'B',
    phase,
    defaultState: 'disabled',
    reason,
  };
}

function gated(tier, phase, reason) {
  return {
    scope: 'Contract-gated',
    tier,
    phase,
    defaultState: 'disabled',
    reason,
  };
}

function classify(api, method, path) {
  if (api === 'card_distribution') {
    return {
      scope: 'Legacy exception',
      tier: 'E',
      phase: 'separate approval',
      defaultState: 'disabled',
      reason: 'Modern APIs are preferred; a documented gap and production-host approval are required.',
    };
  }

  if (method === 'get') {
    return {
      scope: 'Core',
      tier: 'A',
      phase: readPhase(api, path),
      defaultState: 'planned',
      reason: 'Enable only through a mapped parent, purpose-built DTO, PII review, and degraded-state handling.',
    };
  }

  if (api === 'webhooks') {
    return guarded(
      'M06',
      'Manage registered desired state only; signed delivery remains separately contract-gated.',
    );
  }

  if (api === 'payment') {
    if (method === 'post') {
      return gated(
        'C',
        'N09',
        'Requires onboarding, duplicate, state, privacy, webhook, and closure contracts.',
      );
    }
    return guarded(
      'N09',
      'Requires ownership, state-transition, sensitive-data, read-back, and closure policy.',
    );
  }

  if (api === 'currency') {
    if (path.includes('/balances/')) {
      return gated(
        'D',
        'post-Mensa financial release',
        'Financial mutation requires units, precision, concurrency, idempotency, reversal, separation of duties, and reconciliation.',
      );
    }
    return guarded(
      'M05',
      'Restriction precedence and composition must be approved before publication.',
    );
  }

  if (api === 'admin') {
    const createsFeature = method === 'post' && path.endsWith('/features');
    const createsSyndication =
      method === 'post' && path.endsWith('/syndications');
    if (createsFeature || createsSyndication) {
      return gated(
        'C',
        'M03',
        'Provider creation requires uniqueness, duplicate, lifecycle, partial-failure, and reconciliation contracts.',
      );
    }
    return guarded(
      'M03',
      'Requires platform permission, approved local intent, preflight, confirmation, audit, read-back, and reconciliation.',
    );
  }

  if (api === 'marketer') {
    if (method === 'post') {
      return gated(
        'C',
        'M04',
        'Assignment creation requires confirmed mode, duplicate, selected-card, and partial-failure behavior.',
      );
    }
    return guarded(
      'M04',
      'Requires an explicit Agency-to-Marketer mapping and approved local execute/request policy.',
    );
  }

  if (api === 'distributors') {
    if (path.endsWith('/issue_card')) {
      return gated(
        'D',
        'N09',
        'Direct issuance requires compliance, verified consent, duplicate protection, operation lookup, and recovery.',
      );
    }
    if (path.endsWith('/send_card')) {
      return gated(
        'C',
        'N09',
        'Requires confirmed create/invite semantics, matching, consent, idempotency, and result lookup.',
      );
    }
    if (path.includes('/round_up_')) {
      return gated(
        'C',
        'M06/N09',
        'Requires accounting-position ownership, fee, cap, failure, reversal, idempotency, and lookup rules.',
      );
    }
    if (path.includes('/card_campaigns')) {
      if (method === 'put') {
        return guarded(
          'N06',
          'Publish/unpublish requires approved immutable intent, confirmation, read-back, and ambiguity recovery.',
        );
      }
      return gated(
        'C',
        'N06',
        'Campaign or recipient creation requires uniqueness, consent, duplicate, partial-failure, and reconciliation contracts.',
      );
    }
    if (path.includes('/styling') || path.includes('/features')) {
      return guarded(
        'M02',
        'Requires entitlement, moderation, mapped card, current-state preflight, read-back, and reconciliation.',
      );
    }
    if (path.includes('/cardholders/')) {
      return guarded(
        'M05/N08',
        'Requires local cardholder ownership, PII policy or card-status policy, confirmation where applicable, and read-back.',
      );
    }
  }

  throw new Error(`Unclassified operation: ${api} ${method.toUpperCase()} ${path}`);
}

const manifestContracts = [];
const operations = [];

for (const contract of contracts) {
  const contractPath = join(snapshotDirectory, contract.file);
  const contents = readFileSync(contractPath);
  const actualSha256 = hash(contents);
  if (actualSha256 !== contract.sha256) {
    throw new Error(
      `${contract.file} hash mismatch: expected ${contract.sha256}, received ${actualSha256}`,
    );
  }

  const document = yaml.load(contents.toString('utf8'));
  let operationCount = 0;
  for (const [path, pathItem] of Object.entries(document.paths ?? {})) {
    for (const method of httpMethods) {
      const operation = pathItem?.[method];
      if (!operation) continue;
      operationCount += 1;
      operations.push({
        key: operationKey(contract.key, method, path),
        api: contract.key,
        apiLabel: contract.label,
        method: method.toUpperCase(),
        path,
        summary: operation.summary ?? operation.description?.split('\n')[0] ?? '',
        tags: operation.tags ?? [],
        ...classify(contract.key, method, path),
      });
    }
  }

  manifestContracts.push({
    api: contract.key,
    label: contract.label,
    file: contract.file,
    sourceUrl: contract.sourceUrl,
    retrievedAt: '2026-07-23',
    sha256: actualSha256,
    openapi: document.openapi,
    declaredVersion: document.info?.version ?? null,
    servers: (document.servers ?? []).map((server) => server.url),
    operations: operationCount,
    componentSchemas: Object.keys(document.components?.schemas ?? {}).length,
  });
}

operations.sort((left, right) =>
  left.api.localeCompare(right.api)
  || left.path.localeCompare(right.path)
  || left.method.localeCompare(right.method),
);

const manifest = {
  snapshotDate: '2026-07-23',
  generatedAt: 'deterministic-from-pinned-contracts',
  contracts: manifestContracts,
  totals: {
    contracts: manifestContracts.length,
    operations: operations.length,
    componentSchemas: manifestContracts.reduce(
      (sum, contract) => sum + contract.componentSchemas,
      0,
    ),
  },
};

writeFileSync(
  join(snapshotDirectory, 'manifest.json'),
  `${JSON.stringify(manifest, null, 2)}\n`,
);
writeFileSync(
  join(snapshotDirectory, 'operations.json'),
  `${JSON.stringify({ snapshotDate: manifest.snapshotDate, operations }, null, 2)}\n`,
);

const totalsByScope = Object.entries(
  operations.reduce((totals, operation) => {
    totals[operation.scope] = (totals[operation.scope] ?? 0) + 1;
    return totals;
  }, {}),
).sort(([left], [right]) => left.localeCompare(right));

const markdown = [
  '# mCards Operation Registry',
  '',
  '## Document status',
  '',
  '- Status: Generated implementation control',
  '- Snapshot date: July 23, 2026',
  '- Generator: `scripts/generate-mcards-contract-registry.mjs`',
  '- Contract manifest: [`manifest.json`](../../contracts/mcards/2026-07-23/manifest.json)',
  '- Machine-readable operations: [`operations.json`](../../contracts/mcards/2026-07-23/operations.json)',
  '- Source interpretation: [mCards API Contract Reference](../../mcards-api-reference-2026-07-23.md)',
  '',
  'Do not edit the operation tables manually. Update classification logic or the pinned contracts and run `npm run docs:contracts:generate`.',
  '',
  '## Classification totals',
  '',
  '| Classification | Operations |',
  '|---|---:|',
  ...totalsByScope.map(([scope, count]) => `| ${scope} | ${count} |`),
  `| **Total** | **${operations.length}** |`,
  '',
  '## Safety rules',
  '',
  '- Every operation begins with local authentication, authorization, and a connection-scoped mapped parent.',
  '- Tier A reads are not automatically enabled; they still require a purpose-built local DTO, PII review, pagination, and degraded-state behavior.',
  '- Tier B commands remain disabled until their phase implements permission, entitlement, flag, preflight, confirmation, audit, no-blind-retry, read-back, reconciliation, and recovery.',
  '- Tier C and D commands remain disabled until their named external contract and product gates are approved.',
  '- Tier E operations have no default implementation path.',
  '',
  '## Operations',
  '',
];

for (const contract of contracts) {
  const contractOperations = operations.filter(
    (operation) => operation.api === contract.key,
  );
  markdown.push(`### ${contract.label}`, '');
  markdown.push(
    '| Local operation key | Method | Declared path | Scope | Tier | Phase | Default | Reason |',
    '|---|---|---|---|---:|---|---|---|',
  );
  for (const operation of contractOperations) {
    markdown.push(
      `| \`${operation.key}\` | ${operation.method} | \`${operation.path}\` | ${operation.scope} | ${operation.tier} | ${operation.phase} | ${operation.defaultState} | ${operation.reason} |`,
    );
  }
  markdown.push('');
}

writeFileSync(registryPath, `${markdown.join('\n')}\n`);

console.log(
  `Generated ${manifestContracts.length} contract records and ${operations.length} operation records.`,
);

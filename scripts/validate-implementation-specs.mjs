import { createHash } from 'node:crypto';
import {
  existsSync,
  readFileSync,
  readdirSync,
  statSync,
} from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const scriptDirectory = dirname(fileURLToPath(import.meta.url));
const repositoryRoot = resolve(scriptDirectory, '..');
const implementationDirectory = join(
  repositoryRoot,
  'docs/specs/implementation',
);
const phasePlanPath = join(
  repositoryRoot,
  'docs/specs/architecture-aligned-mcards-implementation-phases-2026-07-23.md',
);
const snapshotDirectory = join(
  repositoryRoot,
  'docs/contracts/mcards/2026-07-23',
);

const requiredImplementationFiles = [
  'README.md',
  'baseline.md',
  'progress.md',
  'decisions.md',
  'traceability.md',
  'feature-flags.md',
  'mcards-operation-registry.md',
  'runbooks/README.md',
  'runbooks/provider-degraded-mode.md',
  'runbooks/ambiguous-provider-command.md',
];

const allowedNonPhaseTargets = new Set([
  'post-Mensa financial release',
  'separate approval',
]);

function fail(message) {
  throw new Error(message);
}

function sha256(contents) {
  return createHash('sha256').update(contents).digest('hex');
}

function walkMarkdown(directory) {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) return walkMarkdown(path);
    return entry.name.endsWith('.md') ? [path] : [];
  });
}

for (const file of requiredImplementationFiles) {
  const path = join(implementationDirectory, file);
  if (!existsSync(path)) fail(`Missing implementation control file: ${file}`);
}

const phasePlan = readFileSync(phasePlanPath, 'utf8');
const phaseIds = [
  ...phasePlan.matchAll(
    /^#{2,3} (?:\d+\. )?(?:Phase )?([PALMN]\d{2})\b/gm,
  ),
].map((match) => match[1]);
const uniquePhaseIds = new Set(phaseIds);
if (phaseIds.length !== 31 || uniquePhaseIds.size !== 31) {
  fail(`Expected 31 unique phase IDs, received ${phaseIds.length}/${uniquePhaseIds.size}`);
}

for (const label of ['**Outcome:**', '**Verification:**', '**Exit gate:**']) {
  const count = phasePlan.split(label).length - 1;
  if (count !== 31) fail(`Expected 31 ${label} entries, received ${count}`);
}

const progress = readFileSync(join(implementationDirectory, 'progress.md'), 'utf8');
for (const phaseId of uniquePhaseIds) {
  if (!new RegExp(`^\\| ${phaseId} \\|`, 'm').test(progress)) {
    fail(`Progress ledger is missing ${phaseId}`);
  }
}

const decisions = readFileSync(join(implementationDirectory, 'decisions.md'), 'utf8');
const decisionIds = [
  ...decisions.matchAll(/^\| (D\d{2}) \|/gm),
].map((match) => match[1]);
if (decisionIds.length !== 20 || new Set(decisionIds).size !== 20) {
  fail('Decision register must contain D01 through D20 exactly once');
}
for (let index = 1; index <= 20; index += 1) {
  const id = `D${String(index).padStart(2, '0')}`;
  if (!decisionIds.includes(id)) fail(`Decision register is missing ${id}`);
}

const featureFlags = readFileSync(
  join(implementationDirectory, 'feature-flags.md'),
  'utf8',
);
const flagNames = [
  ...featureFlags.matchAll(/^\| `([^`]+)` \|/gm),
].map((match) => match[1]);
if (flagNames.length === 0 || new Set(flagNames).size !== flagNames.length) {
  fail('Feature-flag registry is empty or contains duplicate flag names');
}

const manifestPath = join(snapshotDirectory, 'manifest.json');
const operationsPath = join(snapshotDirectory, 'operations.json');
const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
const operationDocument = JSON.parse(readFileSync(operationsPath, 'utf8'));

if (
  manifest.totals.contracts !== 8
  || manifest.totals.operations !== 159
  || manifest.totals.componentSchemas !== 124
) {
  fail(`Unexpected contract totals: ${JSON.stringify(manifest.totals)}`);
}

for (const contract of manifest.contracts) {
  const path = join(snapshotDirectory, contract.file);
  if (!existsSync(path) || !statSync(path).isFile()) {
    fail(`Missing pinned contract ${contract.file}`);
  }
  const actualHash = sha256(readFileSync(path));
  if (actualHash !== contract.sha256) {
    fail(`Pinned contract hash mismatch for ${contract.file}`);
  }
}

const operations = operationDocument.operations;
if (operations.length !== 159) fail(`Expected 159 operations, received ${operations.length}`);
const operationKeys = new Set();
for (const operation of operations) {
  if (operationKeys.has(operation.key)) fail(`Duplicate operation key ${operation.key}`);
  operationKeys.add(operation.key);
  if (!['A', 'B', 'C', 'D', 'E'].includes(operation.tier)) {
    fail(`Invalid tier for ${operation.key}`);
  }
  if (!['planned', 'disabled'].includes(operation.defaultState)) {
    fail(`Invalid default state for ${operation.key}`);
  }
  if (!allowedNonPhaseTargets.has(operation.phase)) {
    const referencedPhases = operation.phase.split('/');
    if (
      referencedPhases.length === 0
      || referencedPhases.some((phase) => !uniquePhaseIds.has(phase))
    ) {
      fail(`Unknown phase target "${operation.phase}" for ${operation.key}`);
    }
  }
}

const registry = readFileSync(
  join(implementationDirectory, 'mcards-operation-registry.md'),
  'utf8',
);
for (const operation of operations) {
  if (!registry.includes(`\`${operation.key}\``)) {
    fail(`Generated registry is missing ${operation.key}`);
  }
}

const markdownFiles = [
  phasePlanPath,
  ...walkMarkdown(implementationDirectory),
  join(snapshotDirectory, 'README.md'),
];
const placeholderPattern = /\b(?:TODO|TBD|FIXME|PLACEHOLDER)\b/;
let checkedLinks = 0;

for (const file of markdownFiles) {
  const source = readFileSync(file, 'utf8');
  if (placeholderPattern.test(source)) {
    fail(`Placeholder marker found in ${relative(repositoryRoot, file)}`);
  }
  if (source.split('\n').some((line) => /[ \t]+$/.test(line))) {
    fail(`Trailing whitespace found in ${relative(repositoryRoot, file)}`);
  }
  const links = [
    ...source.matchAll(/\[[^\]]*]\(([^)#]+)(?:#[^)]+)?\)/g),
  ].map((match) => match[1]);
  for (const link of links) {
    if (link.includes('://')) continue;
    checkedLinks += 1;
    const target = resolve(dirname(file), decodeURIComponent(link));
    if (!existsSync(target)) {
      fail(
        `Broken link in ${relative(repositoryRoot, file)}: ${link}`,
      );
    }
  }
}

console.log(
  [
    `Validated ${uniquePhaseIds.size} implementation phases`,
    `${decisionIds.length} decisions`,
    `${flagNames.length} feature flags`,
    `${manifest.totals.contracts} pinned contracts`,
    `${operations.length} classified operations`,
    `and ${checkedLinks} local documentation links.`,
  ].join(', '),
);

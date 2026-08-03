'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { queryOptions, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertCircle,
  Check,
  ChevronDown,
  ChevronUp,
  Eye,
  FileText,
  Globe2,
  History,
  Images,
  Loader2,
  Menu,
  Monitor,
  Palette,
  RefreshCw,
  Save,
  Send,
  ShieldCheck,
  TableProperties,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  createDefaultSiteSection,
  materializeSitePreset,
  sitePresets,
} from '@/modules/sites/domain/presets';
import {
  sectionTypeKeys,
  type DataBinding,
  type DataBindingType,
  type SectionTypeKey,
  type SiteDocument,
  type SiteType,
} from '@/modules/sites/domain/site-document';
import type {
  CompiledProgramPresentation,
} from '@/modules/sites/domain/compiler';
import { sectionRegistry } from '@/modules/sites/domain/registry';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { AdminImmersiveWorkspace } from '@/components/admin/immersive-workspace';
import {
  adminQueryFreshness,
  adminQueryKeys,
} from '@/lib/client/admin-query';
import {
  SiteContentPanel,
  SiteDataPanel,
  SiteGovernancePanel,
  SiteHistoryPanel,
  SiteMediaPanel,
  SiteRoutesPanel,
} from './site-builder-resource-panels';
import type { SiteVersionItem } from './site-builder-resource-panels';
import {
  siteBuilderPreviewChannelName,
  type SiteBuilderPreviewMessage,
  type SiteBuilderPreviewSnapshot,
} from './site-builder-preview-channel';
import {
  SiteBuilderWorkspace,
  SiteBuilderToolWorkspace,
  type SiteBuilderTool,
} from './site-builder-workspace';

type SiteModel = {
  id: string;
  siteType: SiteType;
  status: string;
  publicationStatus: string;
  publishedVersionId: string | null;
  preset: { key: string; version: number } | null;
  draft: {
    revision: number;
    contentHash: string;
    document: SiteDocument;
  };
};

type BuilderView = 'editor' | SiteBuilderTool;

type PublicationActionState = 'idle' | 'validating' | 'submitting';

async function responseJson(response: Response) {
  const body = await response.json().catch(() => ({}));
  if (!response.ok) {
    const requestId = body?.error?.requestId;
    const error = new Error(
      `${
        body?.error?.message ??
        body?.message ??
        'The site request failed'
      }${requestId ? ` (request ${requestId})` : ''}`
    );
    Object.assign(error, { body, status: response.status });
    throw error;
  }
  return body;
}

function renderPreviewWindowStatus(
  previewWindow: Window,
  state: 'loading' | 'error',
  detail?: string
) {
  const previewDocument = previewWindow.document;
  previewDocument.title =
    state === 'loading'
      ? 'Preparing site preview…'
      : 'Site preview unavailable';
  previewDocument.documentElement.style.colorScheme = 'light';
  previewDocument.body.style.cssText =
    'margin:0;min-height:100vh;background:#f8fafc;color:#0f172a;font-family:Inter,ui-sans-serif,system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;';

  const container = previewDocument.createElement('main');
  container.style.cssText =
    'min-height:100vh;display:grid;place-items:center;padding:24px;box-sizing:border-box;';
  const panel = previewDocument.createElement('section');
  panel.style.cssText =
    'width:min(420px,100%);border:1px solid #e2e8f0;border-radius:18px;background:#fff;padding:28px;box-sizing:border-box;box-shadow:0 18px 48px rgba(15,23,42,.08);text-align:center;';
  const indicator = previewDocument.createElement('div');
  indicator.setAttribute('aria-hidden', 'true');
  indicator.style.cssText =
    state === 'loading'
      ? 'width:30px;height:30px;margin:0 auto 18px;border:3px solid #e2e8f0;border-top-color:#0f172a;border-radius:999px;animation:site-preview-spin .75s linear infinite;'
      : 'width:34px;height:34px;margin:0 auto 18px;border-radius:999px;background:#fef2f2;color:#b91c1c;display:grid;place-items:center;font-size:20px;font-weight:700;';
  if (state === 'error') indicator.textContent = '!';

  const heading = previewDocument.createElement('h1');
  heading.style.cssText =
    'margin:0;font-size:20px;line-height:1.3;font-weight:650;';
  heading.textContent =
    state === 'loading' ? 'Preparing your preview' : 'Preview could not open';
  const copy = previewDocument.createElement('p');
  copy.style.cssText =
    'margin:10px 0 0;color:#64748b;font-size:14px;line-height:1.55;';
  copy.textContent =
    detail ??
    'Opening the live draft. This tab will update automatically.';

  const style = previewDocument.createElement('style');
  style.textContent =
    '@keyframes site-preview-spin{to{transform:rotate(360deg)}}@media (prefers-reduced-motion:reduce){*{animation:none!important}}';
  previewDocument.head.append(style);
  panel.append(indicator, heading, copy);
  container.append(panel);
  previewDocument.body.replaceChildren(container);
}

function siteQueryOptions(input: {
  organizationId: string;
  siteType: SiteType;
  canWrite: boolean;
}) {
  const scope = new URLSearchParams({
    ownerOrganizationId: input.organizationId,
    siteType: input.siteType,
  });
  return queryOptions({
    queryKey: adminQueryKeys.site(input.organizationId, input.siteType),
    queryFn: async ({ signal }): Promise<SiteModel> => {
      let response = await fetch(`/api/v1/sites?${scope}`, {
        cache: 'no-store',
        credentials: 'same-origin',
        signal,
      });
      if (response.status === 404 && input.canWrite) {
        response = await fetch('/api/v1/sites', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            ownerOrganizationId: input.organizationId,
            siteType: input.siteType,
          }),
          cache: 'no-store',
          credentials: 'same-origin',
          signal,
        });
      }
      return (await responseJson(response)) as SiteModel;
    },
    staleTime: adminQueryFreshness.configuration,
    refetchOnWindowFocus: false,
  });
}

export function SiteBuilderConsole({
  organizationId,
  organizationName,
  siteType,
  governingAgencyOrganizationId,
  capabilities,
  programPresentation,
  initialSite,
  initialVersions,
}: {
  organizationId: string;
  organizationName: string;
  siteType: SiteType;
  governingAgencyOrganizationId?: string | null;
  programPresentation?: CompiledProgramPresentation;
  initialSite?: SiteModel;
  initialVersions?: SiteVersionItem[];
  capabilities: {
    preview: boolean;
    publish: boolean;
    write: boolean;
  };
}) {
  const queryClient = useQueryClient();
  const siteQuery = useQuery(
    {
      ...siteQueryOptions({
        organizationId,
        siteType,
        canWrite: capabilities.write,
      }),
      initialData: initialSite,
    }
  );
  const [site, setSite] = useState<SiteModel | null>(
    () => initialSite ?? null
  );
  const [document, setDocument] = useState<SiteDocument | null>(
    () =>
      initialSite
        ? structuredClone(initialSite.draft.document)
        : null
  );
  const [selectedPageId, setSelectedPageId] = useState<string | null>(
    () => initialSite?.draft.document.pages[0]?.id ?? null
  );
  const [selectedSectionId, setSelectedSectionId] = useState<string | null>(
    () =>
      initialSite?.draft.document.pages[0]?.sections[0]?.id ?? null
  );
  const [view, setView] = useState<BuilderView>('editor');
  const [state, setState] = useState<
    | 'loading'
    | 'saved'
    | 'dirty'
    | 'dirty_immediate'
    | 'saving'
    | 'conflict'
    | 'error'
  >(() => (initialSite ? 'saved' : 'loading'));
  const [message, setMessage] = useState('');
  const [issues, setIssues] = useState<
    Array<{ code: string; severity: string; path: string; message: string }>
  >([]);
  const [sectionJson, setSectionJson] = useState<Record<string, string>>({});
  const [settingsJson, setSettingsJson] = useState<Record<string, string>>(
    {}
  );
  const [publicationAction, setPublicationAction] =
    useState<PublicationActionState>('idle');
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const saveInFlight = useRef(false);
  const editSequence = useRef(0);
  const detachedPreview = useRef<{
    channel: BroadcastChannel;
    id: string;
  } | null>(null);
  const latestPreviewSnapshot =
    useRef<SiteBuilderPreviewSnapshot | null>(null);

  const applySite = useCallback((model: SiteModel) => {
    setSite(model);
    setDocument(structuredClone(model.draft.document));
    const firstPage = model.draft.document.pages[0];
    setSelectedPageId(firstPage?.id ?? null);
    setSelectedSectionId(firstPage?.sections[0]?.id ?? null);
    setState('saved');
    setMessage('');
  }, []);

  const initialize = useCallback(async () => {
    setState('loading');
    try {
      const model = await queryClient.fetchQuery({
        ...siteQueryOptions({
          organizationId,
          siteType,
          canWrite: capabilities.write,
        }),
        staleTime: 0,
      });
      applySite(model);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Unable to load site');
      setState('error');
    }
  }, [
    applySite,
    capabilities.write,
    organizationId,
    queryClient,
    siteType,
  ]);

  useEffect(() => {
    if (site || !siteQuery.data) return;
    applySite(siteQuery.data);
  }, [applySite, site, siteQuery.data]);

  useEffect(() => {
    if (site || !siteQuery.error) return;
    setMessage(siteQuery.error.message || 'Unable to load site');
    setState('error');
  }, [site, siteQuery.error]);

  const save = useCallback(async () => {
    if (
      !capabilities.write ||
      !site ||
      !document ||
      saveInFlight.current
    ) {
      return;
    }
    const savingDocument = document;
    const savingEditSequence = editSequence.current;
    saveInFlight.current = true;
    setState('saving');
    try {
      const draft = await responseJson(
        await fetch(`/api/v1/sites/${site.id}/draft`, {
          method: 'PUT',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            organizationId,
            siteType,
            expectedRevision: site.draft.revision,
            document: savingDocument,
          }),
        })
      );
      setSite((current) => (current ? { ...current, draft } : current));
      queryClient.setQueryData<SiteModel>(
        adminQueryKeys.site(organizationId, siteType),
        (current) => (current ? { ...current, draft } : current)
      );
      if (editSequence.current === savingEditSequence) {
        setDocument(structuredClone(draft.document));
        setState('saved');
        setMessage('All changes saved');
      } else {
        setState('dirty_immediate');
        setMessage('Saving latest changes…');
      }
    } catch (error) {
      const status =
        typeof error === 'object' && error !== null && 'status' in error
          ? error.status
          : null;
      setState(status === 409 ? 'conflict' : 'error');
      setMessage(
        status === 409
          ? 'This draft changed elsewhere. Reload before continuing.'
          : error instanceof Error
            ? error.message
            : 'Save failed'
      );
    } finally {
      saveInFlight.current = false;
    }
  }, [
    capabilities.write,
    document,
    organizationId,
    queryClient,
    site,
    siteType,
  ]);

  useEffect(() => {
    if (state !== 'dirty' && state !== 'dirty_immediate') return;
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(
      () => void save(),
      state === 'dirty_immediate' ? 0 : 400
    );
    return () => {
      if (saveTimer.current) clearTimeout(saveTimer.current);
    };
  }, [save, state]);

  const updateDocument = (
    change: (draft: SiteDocument) => void,
    immediate = false
  ) => {
    if (!capabilities.write) return;
    setDocument((current) => {
      if (!current) return current;
      const next = structuredClone(current);
      change(next);
      return next;
    });
    editSequence.current += 1;
    setState(immediate ? 'dirty_immediate' : 'dirty');
    setMessage('Saving changes…');
  };

  const selectedPage = useMemo(
    () => document?.pages.find(({ id }) => id === selectedPageId) ?? null,
    [document, selectedPageId]
  );
  const previewSnapshot = useMemo<SiteBuilderPreviewSnapshot | null>(
    () =>
      site && document
        ? {
            document,
            organizationId,
            programPresentation,
            revision: site.draft.revision,
            selectedPageId:
              selectedPageId ?? document.pages[0]?.id ?? '',
            siteId: site.id,
            siteType,
          }
        : null,
    [
      document,
      organizationId,
      programPresentation,
      selectedPageId,
      site,
      siteType,
    ]
  );
  useEffect(() => {
    latestPreviewSnapshot.current = previewSnapshot;
    if (!previewSnapshot || !detachedPreview.current) return;
    detachedPreview.current.channel.postMessage({
      type: 'snapshot',
      snapshot: previewSnapshot,
    } satisfies SiteBuilderPreviewMessage);
  }, [previewSnapshot]);
  useEffect(
    () => () => {
      detachedPreview.current?.channel.close();
      detachedPreview.current = null;
    },
    []
  );
  const presetDocument = useMemo(
    () => {
      const recordedPreset =
        site?.preset?.key &&
        sitePresets[site.preset.key as keyof typeof sitePresets];
      const preset =
        recordedPreset && recordedPreset.siteType === siteType
          ? recordedPreset
          : siteType === 'agency'
            ? sitePresets.agency_acquisition
            : sitePresets.distributor_general;
      return materializeSitePreset(preset, { organizationName });
    },
    [organizationName, site?.preset?.key, siteType]
  );
  const bindingTargets = useMemo(
    () =>
      document?.pages.flatMap((page) =>
        page.sections.map((section) => ({
          sectionId: section.id,
          label: `${page.name} — ${section.type.replaceAll('_', ' ')}`,
          supportedBindings:
            sectionRegistry[section.type].supportedBindings,
          bindings: section.bindings ?? {},
        }))
      ) ?? [],
    [document]
  );

  const applyPreset = (mode: 'replace' | 'merge_missing') => {
    if (
      mode === 'replace' &&
      !window.confirm(
        'Replace the complete draft with a fresh preset? Existing editorial content and references will be removed from the draft.'
      )
    ) {
      return;
    }
    updateDocument((draft) => {
      if (mode === 'replace') {
        Object.assign(draft, structuredClone(presetDocument));
        return;
      }
      for (const presetPage of presetDocument.pages) {
        const existing = draft.pages.find(
          ({ pageType }) => pageType === presetPage.pageType
        );
        if (!existing) {
          draft.pages.push(structuredClone(presetPage));
          const nav = presetDocument.navigation.find(
            (item) =>
              item.destination.type === 'page' &&
              item.destination.pageId === presetPage.id
          );
          if (nav) draft.navigation.push(structuredClone(nav));
          if (presetPage.pageType === 'legal') {
            draft.footer.legalPageIds.push(presetPage.id);
          }
          continue;
        }
        for (const presetSection of presetPage.sections) {
          if (
            !existing.sections.some(
              ({ type }) => type === presetSection.type
            )
          ) {
            existing.sections.push(structuredClone(presetSection));
          }
        }
      }
    }, true);
    if (mode === 'replace') {
      const firstPage = presetDocument.pages[0];
      setSelectedPageId(firstPage?.id ?? null);
      setSelectedSectionId(firstPage?.sections[0]?.id ?? null);
      setIssues([]);
    }
  };

  const validate = async (mode: 'draft' | 'publication') => {
    if (!site || !document) return null;
    try {
      const result = (await responseJson(
        await fetch(`/api/v1/sites/${site.id}/validate`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ organizationId, siteType, document, mode }),
        })
      )) as {
        valid: boolean;
        issues: Array<{
          code: string;
          severity: string;
          path: string;
          message: string;
        }>;
      };
      setIssues(result.issues);
      setMessage(
        result.valid
          ? mode === 'publication'
            ? 'Ready to publish'
            : 'Draft is valid'
          : `${result.issues.length} publication ${
              result.issues.length === 1 ? 'issue needs' : 'issues need'
            } attention`
      );
      return result;
    } catch (error) {
      const detail =
        error instanceof Error
          ? error.message
          : 'Publication validation failed';
      setMessage(detail);
      toast.error('The publication check could not be completed', {
        description: detail,
      });
      return null;
    }
  };

  const reviewSubmissionExists = async () => {
    if (!site || siteType !== 'distributor') return false;
    try {
      const result = (await responseJson(
        await fetch(
          `/api/v1/sites/${site.id}/moderation-submissions?organizationId=${organizationId}&audience=distributor`,
          { cache: 'no-store' }
        )
      )) as {
        items: Array<{
          status: string;
          sourceDraftRevision: number;
          contentHash: string;
        }>;
      };
      return result.items.some(
        (submission) =>
          submission.status === 'pending' &&
          submission.sourceDraftRevision === site.draft.revision &&
          submission.contentHash === site.draft.contentHash
      );
    } catch {
      return false;
    }
  };

  const publish = async () => {
    if (
      !capabilities.publish ||
      !site ||
      state !== 'saved' ||
      publicationAction !== 'idle' ||
      (siteType === 'distributor' &&
        site.publicationStatus === 'in_review')
    ) {
      return;
    }
    const publishingApprovedRelease =
      siteType === 'distributor' &&
      site.publicationStatus === 'approved';
    setPublicationAction('validating');
    const notificationId = toast.loading(
      siteType === 'agency'
        ? 'Checking the site before publication…'
        : publishingApprovedRelease
          ? 'Preparing the approved release…'
          : 'Checking the site before review submission…'
    );
    const validation = publishingApprovedRelease
      ? { valid: true, issues: [] }
      : await validate('publication');
    if (!validation?.valid) {
      const count = validation?.issues.length ?? 0;
      toast.error(
        count
          ? `Submission blocked by ${count} publication ${
              count === 1 ? 'issue' : 'issues'
            }`
          : 'Submission could not be checked',
        {
          id: notificationId,
          description: count
            ? 'Open Publication readiness to review every required change.'
            : 'Try the publication check again.',
        }
      );
      setPublicationAction('idle');
      return;
    }
    setPublicationAction('submitting');
    toast.loading(
      publishingApprovedRelease
        ? 'Publishing the Agency-approved snapshot…'
        : siteType === 'agency'
          ? 'Publishing the exact saved revision…'
        : 'Submitting the exact saved revision for Agency review…',
      { id: notificationId }
    );
    const idempotencyKey = crypto.randomUUID();
    const endpoint =
      siteType === 'agency' || publishingApprovedRelease
        ? `/api/v1/sites/${site.id}/publish`
        : `/api/v1/sites/${site.id}/moderation-submissions`;
    const body =
      siteType === 'agency' || publishingApprovedRelease
        ? {
            organizationId,
            siteType,
            expectedDraftRevision: site.draft.revision,
            reason: publishingApprovedRelease
              ? 'Published by the Distributor after Agency approval'
              : 'Published from the site builder',
          }
        : {
            organizationId,
            expectedDraftRevision: site.draft.revision,
          };
    try {
      await responseJson(
        await fetch(endpoint, {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            'idempotency-key': idempotencyKey,
            'x-request-id': idempotencyKey,
          },
          body: JSON.stringify(body),
        })
      );
      setMessage(
        siteType === 'agency' || publishingApprovedRelease
          ? 'Site published'
          : 'Submitted to your Agency for review'
      );
      toast.success(
        siteType === 'agency' || publishingApprovedRelease
          ? 'Site published'
          : 'Site submitted to your Agency for review',
        {
          id: notificationId,
          description: publishingApprovedRelease
            ? 'The approved snapshot is public. Any newer draft edits remain pending.'
            : `Revision ${site.draft.revision} is now ${
                siteType === 'agency' ? 'public' : 'locked for review'
              }.`,
        }
      );
      await initialize();
    } catch (error) {
      if (!publishingApprovedRelease && await reviewSubmissionExists()) {
        const detail = `Revision ${site.draft.revision} is safely pending Agency review. The submission was confirmed after its response was interrupted.`;
        setMessage(detail);
        toast.success('Site submitted to your Agency for review', {
          id: notificationId,
          description: detail,
        });
        await initialize();
        return;
      }
      const detail =
        error instanceof Error ? error.message : 'Publication failed';
      setMessage(detail);
      toast.error(
        siteType === 'agency' || publishingApprovedRelease
          ? 'Publication failed'
          : 'Review submission failed',
        { id: notificationId, description: detail }
      );
    } finally {
      setPublicationAction('idle');
    }
  };

  const openPreview = () => {
    if (!capabilities.preview || !site || !document) return;
    const previewWindow = window.open('about:blank', '_blank');
    if (!previewWindow) {
      const detail =
        'Allow pop-ups for this workspace to open the live preview.';
      setMessage(detail);
      toast.error('Preview window was blocked', { description: detail });
      return;
    }
    previewWindow.opener = null;
    renderPreviewWindowStatus(previewWindow, 'loading');
    if (!detachedPreview.current) {
      const id = crypto.randomUUID();
      const channel = new BroadcastChannel(
        siteBuilderPreviewChannelName(id)
      );
      channel.addEventListener(
        'message',
        (event: MessageEvent<SiteBuilderPreviewMessage>) => {
          if (
            event.data?.type !== 'ready' ||
            !latestPreviewSnapshot.current
          ) {
            return;
          }
          channel.postMessage({
            type: 'snapshot',
            snapshot: latestPreviewSnapshot.current,
          } satisfies SiteBuilderPreviewMessage);
        }
      );
      detachedPreview.current = { channel, id };
    }
    const { channel, id } = detachedPreview.current;
    if (latestPreviewSnapshot.current) {
      channel.postMessage({
        type: 'snapshot',
        snapshot: latestPreviewSnapshot.current,
      } satisfies SiteBuilderPreviewMessage);
    }
    previewWindow.location.replace(`/sites/editor-preview#${id}`);
    const detail = 'Live draft preview opened and will update automatically.';
    setMessage(detail);
    toast.success('Preview opened', { description: detail });
  };

  const changeAvailability = async (action: 'suspend' | 'restore') => {
    if (!site) return;
    const reason =
      action === 'suspend'
        ? 'Suspended from the site builder'
        : 'Restored from the site builder';
    try {
      await responseJson(
        await fetch(`/api/v1/sites/${site.id}/availability`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            organizationId,
            siteType,
            action,
            reason,
          }),
        })
      );
      await initialize();
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : 'Site availability update failed'
      );
    }
  };

  const cancelPendingReview = async () => {
    if (!site || siteType !== 'distributor') return;
    try {
      const submissions = await responseJson(
        await fetch(
          `/api/v1/sites/${site.id}/moderation-submissions?organizationId=${organizationId}&audience=distributor`,
          { cache: 'no-store' }
        )
      );
      const pending = submissions.items.find(
        (submission: { status: string }) =>
          submission.status === 'pending'
      );
      if (!pending) {
        setMessage('No pending review submission remains');
        await initialize();
        return;
      }
      await responseJson(
        await fetch(
          `/api/v1/sites/${site.id}/moderation-submissions/${pending.id}/cancel`,
          {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ organizationId }),
          }
        )
      );
      setMessage('Pending review submission cancelled');
      await initialize();
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : 'Review cancellation failed'
      );
    }
  };

  if (!site || !document) {
    return (
      <SiteBuilderLoadingWorkspace
        canPreview={capabilities.preview}
        canPublish={capabilities.publish}
        canWrite={capabilities.write}
        message={state === 'error' ? message : 'Opening the site builder…'}
        onReload={() => void initialize()}
        organizationName={organizationName}
        siteType={siteType}
        state={state}
      />
    );
  }

  if (view === 'editor') {
    const activePage =
      document.pages.find(({ id }) => id === selectedPageId) ??
      document.pages[0];
    return (
      <SiteBuilderWorkspace
          document={document}
          issues={issues}
          canPreview={capabilities.preview}
          canPublish={capabilities.publish}
          canWrite={capabilities.write}
          message={message}
          onCancelReview={() => void cancelPendingReview()}
          onApplyStarterContent={() => applyPreset('replace')}
          onChangeAvailability={(action) => void changeAvailability(action)}
          onOpenPreview={() => void openPreview()}
          onOpenTool={setView}
          onPublish={() => void publish()}
          onReload={() => void initialize()}
          onSave={() => void save()}
          onSelectPage={(pageId) => {
            setSelectedPageId(pageId);
            const page = document.pages.find(({ id }) => id === pageId);
            setSelectedSectionId(page?.sections[0]?.id ?? null);
          }}
          onSelectSection={setSelectedSectionId}
          onUpdateDocument={updateDocument}
          onValidate={() => void validate('publication')}
          organizationId={organizationId}
          publicationAction={publicationAction}
          programPresentation={programPresentation}
          selectedPageId={activePage?.id ?? ''}
          selectedSectionId={selectedSectionId}
          site={site}
          siteType={siteType}
          state={state}
        />
    );
  }

  return (
    <SiteBuilderToolWorkspace
      activeTool={view}
      canPreview={capabilities.preview}
      canPublish={capabilities.publish}
      canWrite={capabilities.write}
      message={message}
      onCancelReview={() => void cancelPendingReview()}
      onChangeAvailability={(action) => void changeAvailability(action)}
      onOpenPreview={() => void openPreview()}
      onOpenTool={setView}
      onPublish={() => void publish()}
      onReload={() => void initialize()}
      onSave={() => void save()}
      publicationAction={publicationAction}
      site={site}
      siteType={siteType}
      state={state}
    >
    <div className="min-h-full bg-zinc-100">
      <div className="hidden sticky top-0 z-30 flex-wrap items-center justify-between gap-3 border-b bg-white px-5 py-3">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="font-semibold">
              {siteType === 'agency' ? 'Agency site' : 'Distributor site'}
            </h1>
            <span className="rounded-full bg-zinc-100 px-2 py-0.5 text-xs">
              {site.publicationStatus.replaceAll('_', ' ')}
            </span>
          </div>
          <p className="mt-0.5 text-xs text-zinc-500">
            Revision {site.draft.revision} · {message || 'Durable shared draft'}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" onClick={() => setView('editor')}>
            <Monitor className="size-4" />
            Visual editor
          </Button>
          {state === 'conflict' ? (
            <Button variant="outline" onClick={() => void initialize()}>
              Reload draft
            </Button>
          ) : null}
          <Button
            variant="outline"
            disabled={
              !capabilities.write ||
              state === 'saving' ||
              state === 'loading'
            }
            onClick={() => void save()}
          >
            {state === 'saving' ? (
              <Loader2 className="size-4 animate-spin" />
            ) : state === 'saved' ? (
              <Check className="size-4" />
            ) : (
              <Save className="size-4" />
            )}
            Save
          </Button>
          <Button
            variant="outline"
            disabled={!capabilities.preview}
            onClick={() => void openPreview()}
          >
            <Eye className="size-4" />
            Preview
          </Button>
          {site.status === 'active' ? (
            <Button
              variant="outline"
              onClick={() => void changeAvailability('suspend')}
            >
              Suspend
            </Button>
          ) : site.status === 'suspended' ? (
            <Button
              variant="outline"
              onClick={() => void changeAvailability('restore')}
            >
              Restore
            </Button>
          ) : null}
          <Button
            disabled={
              !capabilities.publish ||
              state !== 'saved' ||
              site.publicationStatus === 'in_review'
            }
            onClick={() => void publish()}
          >
            <Send className="size-4" />
            {siteType === 'agency'
              ? 'Publish'
              : site.publicationStatus === 'approved'
                ? 'Publish approved'
                : site.publicationStatus === 'in_review'
                  ? 'In review'
                  : 'Submit for review'}
          </Button>
          {siteType === 'distributor' &&
          site.publicationStatus === 'in_review' ? (
            <Button
              variant="outline"
              onClick={() => void cancelPendingReview()}
            >
              Cancel review
            </Button>
          ) : null}
        </div>
      </div>

      <div className="min-h-full">
        <aside className="hidden border-r bg-white p-3">
          <nav className="space-y-1">
            {([
              ['editor', Monitor, 'Visual editor'],
              ['overview', Globe2, 'Overview'],
              ['pages', FileText, 'Pages'],
              ['theme', Palette, 'Theme'],
              ['navigation', Menu, 'Navigation & footer'],
              ['seo', Eye, 'SEO & social'],
              ['content', TableProperties, 'Content library'],
              ['media', Images, 'Media'],
              ['data', TableProperties, 'Data bindings'],
              ['governance', ShieldCheck, 'Governance'],
              ['routes', Globe2, 'Routes & domains'],
              ['history', History, 'History'],
              ['diagnostics', AlertCircle, 'Diagnostics'],
            ] as const).map(([key, Icon, label]) => (
              <button
                key={key}
                onClick={() => setView(key)}
                className={`flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm ${
                  view === key ? 'bg-zinc-900 text-white' : 'hover:bg-zinc-100'
                }`}
              >
                <Icon className="size-4" />
                {label}
              </button>
            ))}
          </nav>
          {view === 'pages' ? (
            <div className="mt-5 border-t pt-4">
              <p className="px-2 text-xs font-semibold uppercase tracking-wide text-zinc-500">
                Site pages
              </p>
              <div className="mt-2 space-y-1">
                {document.pages.map((page) => (
                  <button
                    key={page.id}
                    onClick={() => setSelectedPageId(page.id)}
                    className={`w-full rounded-lg px-3 py-2 text-left text-sm ${
                      page.id === selectedPageId
                        ? 'bg-blue-50 font-medium text-blue-800'
                        : 'hover:bg-zinc-50'
                    }`}
                  >
                    {page.name}
                    {!page.enabled ? (
                      <span className="ml-2 text-xs text-zinc-400">Hidden</span>
                    ) : null}
                  </button>
                ))}
              </div>
              <Button
                className="mt-3 w-full"
                size="sm"
                variant="outline"
                onClick={() =>
                  updateDocument((draft) => {
                    const pageId = crypto.randomUUID();
                    const suffix = draft.pages.filter(
                      ({ pageType }) => pageType === 'content'
                    ).length + 1;
                    draft.pages.push({
                      id: pageId,
                      pageType: 'content',
                      name: `Content ${suffix}`,
                      path: `/content-${suffix}`,
                      enabled: true,
                      includeInNavigation: false,
                      navigationLabel: `Content ${suffix}`,
                      seo: {
                        title: `Content ${suffix}`,
                        description: `Content ${suffix} information.`,
                        indexable: true,
                      },
                      sections: [
                        createDefaultSiteSection('rich_content', siteType),
                      ],
                    });
                    setSelectedPageId(pageId);
                  }, true)
                }
              >
                Add content page
              </Button>
            </div>
          ) : null}
        </aside>

        <main className="p-5 md:p-8">
          {view === 'overview' ? (
            <div className="mx-auto max-w-4xl space-y-5">
              <section className="rounded-xl border bg-white p-6">
                <h2 className="text-lg font-semibold">Site overview</h2>
                <p className="mt-1 text-sm text-zinc-600">
                  Durable authoring and immutable public delivery for this
                  exact {siteType} organization.
                </p>
                <dl className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {[
                    ['Site state', site.status],
                    ['Publication', site.publicationStatus],
                    ['Draft revision', String(site.draft.revision)],
                    [
                      'Public version',
                      site.publishedVersionId ?? 'Not published',
                    ],
                    [
                      'Preset',
                      site.preset
                        ? `${site.preset.key} v${site.preset.version}`
                        : 'None',
                    ],
                    ['Draft hash', site.draft.contentHash.slice(0, 16)],
                  ].map(([label, value]) => (
                    <div key={label} className="rounded-lg bg-zinc-50 p-4">
                      <dt className="text-xs font-medium uppercase tracking-wide text-zinc-500">
                        {label}
                      </dt>
                      <dd className="mt-1 break-all text-sm font-semibold">
                        {value.replaceAll('_', ' ')}
                      </dd>
                    </div>
                  ))}
                </dl>
                <div className="mt-6 flex flex-wrap gap-2">
                  <Button
                    variant="outline"
                    onClick={() => setView('routes')}
                  >
                    Public origins
                  </Button>
                  <Button
                    variant="outline"
                    onClick={() => setView('history')}
                  >
                    Version history
                  </Button>
                  <Button
                    variant="outline"
                    onClick={() => void validate('publication')}
                  >
                    Publication readiness
                  </Button>
                </div>
              </section>
            </div>
          ) : null}

          {view === 'pages' && selectedPage ? (
            <div className="mx-auto max-w-3xl space-y-6">
              <section className="rounded-xl border bg-white p-5">
                <details>
                  <summary className="cursor-pointer font-semibold">
                    Preset comparison and recovery
                  </summary>
                  <p className="mt-3 text-sm text-zinc-600">
                    Current: {document.pages.length} pages · preset:{' '}
                    {presetDocument.pages.length} pages. Merge adds only
                    missing page and section types. Replace is explicit and
                    destructive to this draft only.
                  </p>
                  <div className="mt-4 flex flex-wrap gap-2">
                    <Button
                      variant="outline"
                      onClick={() => applyPreset('merge_missing')}
                    >
                      Merge missing
                    </Button>
                    <Button
                      variant="outline"
                      onClick={() => applyPreset('replace')}
                    >
                      Replace draft
                    </Button>
                  </div>
                </details>
              </section>
              <section className="rounded-xl border bg-white p-5">
                <div className="flex items-center justify-between gap-3">
                  <h2 className="font-semibold">Page settings</h2>
                  <div className="flex gap-1">
                    <Button
                      size="icon"
                      variant="ghost"
                      aria-label="Move page up"
                      disabled={
                        document.pages.findIndex(
                          ({ id }) => id === selectedPage.id
                        ) === 0
                      }
                      onClick={() =>
                        updateDocument((draft) => {
                          const index = draft.pages.findIndex(
                            ({ id }) => id === selectedPage.id
                          );
                          [draft.pages[index - 1], draft.pages[index]] = [
                            draft.pages[index]!,
                            draft.pages[index - 1]!,
                          ];
                        }, true)
                      }
                    >
                      <ChevronUp className="size-4" />
                    </Button>
                    <Button
                      size="icon"
                      variant="ghost"
                      aria-label="Move page down"
                      disabled={
                        document.pages.findIndex(
                          ({ id }) => id === selectedPage.id
                        ) ===
                        document.pages.length - 1
                      }
                      onClick={() =>
                        updateDocument((draft) => {
                          const index = draft.pages.findIndex(
                            ({ id }) => id === selectedPage.id
                          );
                          [draft.pages[index], draft.pages[index + 1]] = [
                            draft.pages[index + 1]!,
                            draft.pages[index]!,
                          ];
                        }, true)
                      }
                    >
                      <ChevronDown className="size-4" />
                    </Button>
                  </div>
                </div>
                <div className="mt-4 grid gap-4 md:grid-cols-2">
                  <label className="text-sm">
                    <span className="mb-1 block text-zinc-600">Name</span>
                    <Input
                      value={selectedPage.name}
                      onChange={(event) =>
                        updateDocument((draft) => {
                          draft.pages.find(({ id }) => id === selectedPage.id)!.name =
                            event.target.value;
                        })
                      }
                    />
                  </label>
                  <label className="text-sm">
                    <span className="mb-1 block text-zinc-600">Public path</span>
                    <Input
                      disabled={selectedPage.pageType === 'home'}
                      value={selectedPage.path}
                      onChange={(event) =>
                        updateDocument((draft) => {
                          draft.pages.find(({ id }) => id === selectedPage.id)!.path =
                            event.target.value;
                        })
                      }
                    />
                  </label>
                </div>
                <label className="mt-4 flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={selectedPage.enabled}
                    onChange={(event) =>
                      updateDocument((draft) => {
                        draft.pages.find(({ id }) => id === selectedPage.id)!.enabled =
                          event.target.checked;
                      }, true)
                    }
                  />
                  Publicly enabled
                </label>
                <div className="mt-4 grid gap-4 md:grid-cols-2">
                  <label className="flex items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      checked={selectedPage.includeInNavigation}
                      onChange={(event) =>
                        updateDocument((draft) => {
                          draft.pages.find(
                            ({ id }) => id === selectedPage.id
                          )!.includeInNavigation = event.target.checked;
                        })
                      }
                    />
                    Mark for primary navigation
                  </label>
                  <label className="text-sm">
                    <span className="mb-1 block text-zinc-600">
                      Navigation label
                    </span>
                    <Input
                      value={selectedPage.navigationLabel ?? ''}
                      onChange={(event) =>
                        updateDocument((draft) => {
                          draft.pages.find(
                            ({ id }) => id === selectedPage.id
                          )!.navigationLabel = event.target.value;
                        })
                      }
                    />
                  </label>
                </div>
                <details className="mt-5 border-t pt-4">
                  <summary className="cursor-pointer text-sm font-semibold">
                    Page SEO and social
                  </summary>
                  <div className="mt-4 space-y-4">
                    <label className="block text-sm">
                      <span className="mb-1 block text-zinc-600">
                        Search title
                      </span>
                      <Input
                        value={selectedPage.seo.title ?? ''}
                        onChange={(event) =>
                          updateDocument((draft) => {
                            draft.pages.find(
                              ({ id }) => id === selectedPage.id
                            )!.seo.title = event.target.value;
                          })
                        }
                      />
                    </label>
                    <label className="block text-sm">
                      <span className="mb-1 block text-zinc-600">
                        Search description
                      </span>
                      <textarea
                        className="min-h-20 w-full rounded-md border px-3 py-2 text-sm"
                        value={selectedPage.seo.description ?? ''}
                        onChange={(event) =>
                          updateDocument((draft) => {
                            draft.pages.find(
                              ({ id }) => id === selectedPage.id
                            )!.seo.description = event.target.value;
                          })
                        }
                      />
                    </label>
                    <label className="flex items-center gap-2 text-sm">
                      <input
                        type="checkbox"
                        checked={selectedPage.seo.indexable}
                        onChange={(event) =>
                          updateDocument((draft) => {
                            draft.pages.find(
                              ({ id }) => id === selectedPage.id
                            )!.seo.indexable = event.target.checked;
                          })
                        }
                      />
                      Allow search indexing after publication
                    </label>
                    <label className="block text-sm">
                      <span className="mb-1 block text-zinc-600">
                        Social image reference
                      </span>
                      <textarea
                        className="min-h-24 w-full rounded-md border px-3 py-2 font-mono text-xs"
                        placeholder='{"assetId":"…","alt":"Preview","decorative":false}'
                        value={
                          settingsJson[`page-social:${selectedPage.id}`] ??
                          (selectedPage.seo.socialImage
                            ? JSON.stringify(
                                selectedPage.seo.socialImage,
                                null,
                                2
                              )
                            : '')
                        }
                        onChange={(event) =>
                          setSettingsJson((current) => ({
                            ...current,
                            [`page-social:${selectedPage.id}`]:
                              event.target.value,
                          }))
                        }
                        onBlur={() => {
                          const key = `page-social:${selectedPage.id}`;
                          const value = settingsJson[key];
                          if (value === undefined) return;
                          try {
                            updateDocument((draft) => {
                              const seo = draft.pages.find(
                                ({ id }) => id === selectedPage.id
                              )!.seo;
                              if (value.trim()) {
                                seo.socialImage = JSON.parse(value);
                              } else {
                                delete seo.socialImage;
                              }
                            });
                          } catch {
                            setMessage(
                              'Social image reference must be valid JSON'
                            );
                          }
                        }}
                      />
                    </label>
                  </div>
                </details>
                {selectedPage.pageType === 'content' ? (
                  <Button
                    className="mt-4"
                    variant="outline"
                    onClick={() =>
                      updateDocument((draft) => {
                        draft.pages = draft.pages.filter(
                          ({ id }) => id !== selectedPage.id
                        );
                        draft.navigation = draft.navigation.filter(
                          ({ destination }) =>
                            destination.type !== 'page' ||
                            destination.pageId !== selectedPage.id
                        );
                        setSelectedPageId(draft.pages[0]?.id ?? null);
                      }, true)
                    }
                  >
                    Remove page
                  </Button>
                ) : null}
              </section>

              <section className="rounded-xl border bg-white p-5">
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="font-semibold">Sections</h2>
                    <p className="text-sm text-zinc-500">
                      Reorder, disable, add, or edit typed section content.
                    </p>
                  </div>
                  <select
                    className="h-9 rounded-md border px-2 text-sm"
                    value=""
                    onChange={(event) => {
                      if (!event.target.value) return;
                      updateDocument((draft) => {
                        draft.pages
                          .find(({ id }) => id === selectedPage.id)!
                          .sections.push(
                            createDefaultSiteSection(
                              event.target.value as SectionTypeKey,
                              siteType
                            )
                          );
                      }, true);
                    }}
                  >
                    <option value="">Add section…</option>
                    {sectionTypeKeys
                      .filter((key) => {
                        const registration = sectionRegistry[key];
                        return (
                          registration.allowedSiteTypes.includes(siteType) &&
                          registration.allowedPageTypes.includes(
                            selectedPage.pageType
                          ) &&
                          (registration.maximumPerPage === undefined ||
                            selectedPage.sections.filter(
                              ({ type }) => type === key
                            ).length <
                              registration.maximumPerPage)
                        );
                      })
                      .map((key) => (
                      <option key={key} value={key}>
                        {key.replaceAll('_', ' ')}
                      </option>
                      ))}
                  </select>
                </div>
                <div className="mt-4 space-y-3">
                  {selectedPage.sections.map((section, index) => (
                    <div key={section.id} className="rounded-lg border p-4">
                      <div className="flex items-center justify-between gap-3">
                        <div>
                          <p className="font-medium capitalize">
                            {section.type.replaceAll('_', ' ')}
                          </p>
                          <p className="text-xs text-zinc-500">
                            {section.variant} · definition {section.definitionVersion}
                          </p>
                        </div>
                        <div className="flex items-center gap-1">
                          <button
                            aria-label="Move section up"
                            disabled={index === 0}
                            className="rounded p-2 hover:bg-zinc-100 disabled:opacity-30"
                            onClick={() =>
                              updateDocument((draft) => {
                                const sections = draft.pages.find(
                                  ({ id }) => id === selectedPage.id
                                )!.sections;
                                [sections[index - 1], sections[index]] = [
                                  sections[index]!,
                                  sections[index - 1]!,
                                ];
                              }, true)
                            }
                          >
                            <ChevronUp className="size-4" />
                          </button>
                          <button
                            aria-label="Move section down"
                            disabled={index === selectedPage.sections.length - 1}
                            className="rounded p-2 hover:bg-zinc-100 disabled:opacity-30"
                            onClick={() =>
                              updateDocument((draft) => {
                                const sections = draft.pages.find(
                                  ({ id }) => id === selectedPage.id
                                )!.sections;
                                [sections[index], sections[index + 1]] = [
                                  sections[index + 1]!,
                                  sections[index]!,
                                ];
                              }, true)
                            }
                          >
                            <ChevronDown className="size-4" />
                          </button>
                          <label className="ml-2 text-xs">
                            <input
                              className="mr-1"
                              type="checkbox"
                              checked={section.enabled}
                              onChange={(event) =>
                                updateDocument((draft) => {
                                  draft.pages
                                    .find(({ id }) => id === selectedPage.id)!
                                    .sections.find(({ id }) => id === section.id)!.enabled =
                                    event.target.checked;
                                }, true)
                              }
                            />
                            Enabled
                          </label>
                          <Button
                            size="sm"
                            variant="ghost"
                            disabled={
                              sectionRegistry[section.type].maximumPerPage !==
                                undefined &&
                              selectedPage.sections.filter(
                                ({ type }) => type === section.type
                              ).length >=
                                sectionRegistry[section.type].maximumPerPage!
                            }
                            onClick={() =>
                              updateDocument((draft) => {
                                const sections = draft.pages.find(
                                  ({ id }) => id === selectedPage.id
                                )!.sections;
                                const copy = structuredClone(sections[index]!);
                                copy.id = crypto.randomUUID();
                                sections.splice(index + 1, 0, copy);
                              }, true)
                            }
                          >
                            Duplicate
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() =>
                              updateDocument((draft) => {
                                draft.pages.find(
                                  ({ id }) => id === selectedPage.id
                                )!.sections.splice(index, 1);
                              }, true)
                            }
                          >
                            Remove
                          </Button>
                        </div>
                      </div>
                      <details className="mt-3">
                        <summary className="cursor-pointer text-sm font-medium text-blue-700">
                          Design and visibility
                        </summary>
                        <div className="mt-3 grid gap-3 sm:grid-cols-2">
                          <label className="text-xs">
                            <span className="mb-1 block">Variant</span>
                            <select
                              className="h-9 w-full rounded-md border px-2"
                              value={section.variant}
                              onChange={(event) =>
                                updateDocument((draft) => {
                                  draft.pages
                                    .find(
                                      ({ id }) => id === selectedPage.id
                                    )!
                                    .sections.find(
                                      ({ id }) => id === section.id
                                    )!.variant = event.target.value;
                                }, true)
                              }
                            >
                              {sectionRegistry[section.type].variants.map(
                                (variant) => (
                                  <option key={variant} value={variant}>
                                    {variant.replaceAll('_', ' ')}
                                  </option>
                                )
                              )}
                            </select>
                          </label>
                          {([
                            [
                              'tone',
                              ['default', 'subtle', 'brand', 'contrast', 'image'],
                            ],
                            ['width', ['contained', 'wide', 'full']],
                            [
                              'spacing',
                              ['none', 'compact', 'normal', 'spacious'],
                            ],
                            ['alignment', ['left', 'center']],
                          ] as const).map(([field, options]) => (
                            <label key={field} className="text-xs">
                              <span className="mb-1 block capitalize">
                                {field}
                              </span>
                              <select
                                className="h-9 w-full rounded-md border px-2"
                                value={section.appearance[field] ?? ''}
                                onChange={(event) =>
                                  updateDocument((draft) => {
                                    const target = draft.pages
                                      .find(
                                        ({ id }) => id === selectedPage.id
                                      )!
                                      .sections.find(
                                        ({ id }) => id === section.id
                                      )!;
                                    if (event.target.value) {
                                      Object.assign(target.appearance, {
                                        [field]: event.target.value,
                                      });
                                    } else {
                                      delete target.appearance[field];
                                    }
                                  })
                                }
                              >
                                <option value="">Theme default</option>
                                {options.map((option) => (
                                  <option key={option} value={option}>
                                    {option}
                                  </option>
                                ))}
                              </select>
                            </label>
                          ))}
                          <label className="text-xs sm:col-span-2">
                            <span className="mb-1 block">Anchor ID</span>
                            <Input
                              value={section.appearance.anchorId ?? ''}
                              onChange={(event) =>
                                updateDocument((draft) => {
                                  const target = draft.pages
                                    .find(
                                      ({ id }) => id === selectedPage.id
                                    )!
                                    .sections.find(
                                      ({ id }) => id === section.id
                                    )!;
                                  if (event.target.value) {
                                    target.appearance.anchorId =
                                      event.target.value;
                                  } else {
                                    delete target.appearance.anchorId;
                                  }
                                })
                              }
                            />
                          </label>
                        </div>
                      </details>
                      <details className="mt-3">
                        <summary className="cursor-pointer text-sm font-medium text-blue-700">
                          Edit structured content
                        </summary>
                        <textarea
                          className="mt-3 min-h-52 w-full rounded-md border border-zinc-300 bg-white px-3 py-2 font-mono text-xs"
                          value={
                            sectionJson[section.id] ??
                            JSON.stringify(section.content, null, 2)
                          }
                          onChange={(event) =>
                            setSectionJson((current) => ({
                              ...current,
                              [section.id]: event.target.value,
                            }))
                          }
                          onBlur={() => {
                            const value = sectionJson[section.id];
                            if (!value) return;
                            try {
                              const content = JSON.parse(value);
                              updateDocument((draft) => {
                                draft.pages
                                  .find(({ id }) => id === selectedPage.id)!
                                  .sections.find(({ id }) => id === section.id)!.content =
                                  content;
                              });
                              setIssues((current) =>
                                current.filter(
                                  ({ path }) => !path.includes(section.id)
                                )
                              );
                            } catch {
                              setMessage('Section content must be valid JSON');
                            }
                          }}
                        />
                      </details>
                    </div>
                  ))}
                </div>
              </section>
            </div>
          ) : null}

          {view === 'theme' ? (
            <div className="mx-auto max-w-3xl rounded-xl border bg-white p-6">
              <h2 className="text-lg font-semibold">Semantic theme</h2>
              <label className="mt-5 block text-sm">
                <span className="mb-1 block">
                  Logo asset references
                </span>
                <textarea
                  className="min-h-32 w-full rounded-md border p-3 font-mono text-xs"
                  value={
                    settingsJson['theme-logos'] ??
                    JSON.stringify(document.theme.logos, null, 2)
                  }
                  onChange={(event) =>
                    setSettingsJson((current) => ({
                      ...current,
                      'theme-logos': event.target.value,
                    }))
                  }
                  onBlur={() => {
                    const value = settingsJson['theme-logos'];
                    if (value === undefined) return;
                    try {
                      updateDocument((draft) => {
                        draft.theme.logos = JSON.parse(value);
                      });
                    } catch {
                      setMessage('Logo references must be valid JSON');
                    }
                  }}
                />
              </label>
              <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {Object.entries(document.theme.colors).map(([key, value]) => (
                  <label key={key} className="flex items-center gap-3 rounded-lg border p-3 text-sm capitalize">
                    <input
                      type="color"
                      value={value}
                      onChange={(event) =>
                        updateDocument((draft) => {
                          (draft.theme.colors as Record<string, string>)[key] =
                            event.target.value;
                        })
                      }
                    />
                    {key.replaceAll(/([A-Z])/g, ' $1')}
                  </label>
                ))}
              </div>
              <div className="mt-6 grid gap-4 sm:grid-cols-2">
                {([
                  ['headingFont', 'Heading font'],
                  ['bodyFont', 'Body font'],
                ] as const).map(([field, label]) => (
                  <label key={field} className="text-sm">
                    <span className="mb-1 block">{label}</span>
                    <select
                      className="h-9 w-full rounded-md border px-3"
                      value={document.theme.typography[field]}
                      onChange={(event) =>
                        updateDocument((draft) => {
                          draft.theme.typography[field] =
                            event.target.value;
                        })
                      }
                    >
                      <option value="inter">Inter</option>
                      <option value="geist">Geist</option>
                      <option value="source_sans_3">Source Sans 3</option>
                      <option value="merriweather">Merriweather</option>
                    </select>
                  </label>
                ))}
                <label className="text-sm">
                  <span className="mb-1 block">Typography scale</span>
                  <select
                    className="h-9 w-full rounded-md border px-3"
                    value={document.theme.typography.scale}
                    onChange={(event) =>
                      updateDocument((draft) => {
                        draft.theme.typography.scale = event.target.value as
                          | 'compact'
                          | 'default'
                          | 'expressive';
                      })
                    }
                  >
                    <option value="compact">Compact</option>
                    <option value="default">Default</option>
                    <option value="expressive">Expressive</option>
                  </select>
                </label>
                <label className="text-sm">
                  <span className="mb-1 block">Corner radius</span>
                  <select
                    className="h-9 w-full rounded-md border px-3"
                    value={document.theme.shape.radius}
                    onChange={(event) =>
                      updateDocument((draft) => {
                        draft.theme.shape.radius = event.target.value as
                          | 'none'
                          | 'small'
                          | 'medium'
                          | 'large';
                      })
                    }
                  >
                    <option value="none">None</option>
                    <option value="small">Small</option>
                    <option value="medium">Medium</option>
                    <option value="large">Large</option>
                  </select>
                </label>
                <label className="text-sm">
                  <span className="mb-1 block">Button shape</span>
                  <select
                    className="h-9 w-full rounded-md border px-3"
                    value={document.theme.shape.buttonStyle}
                    onChange={(event) =>
                      updateDocument((draft) => {
                        draft.theme.shape.buttonStyle = event.target.value as
                          | 'square'
                          | 'rounded'
                          | 'pill';
                      })
                    }
                  >
                    <option value="square">Square</option>
                    <option value="rounded">Rounded</option>
                    <option value="pill">Pill</option>
                  </select>
                </label>
                <label className="text-sm">
                  <span className="mb-1 block">Card style</span>
                  <select
                    className="h-9 w-full rounded-md border px-3"
                    value={document.theme.shape.cardStyle}
                    onChange={(event) =>
                      updateDocument((draft) => {
                        draft.theme.shape.cardStyle = event.target.value as
                          | 'flat'
                          | 'bordered'
                          | 'elevated';
                      })
                    }
                  >
                    <option value="flat">Flat</option>
                    <option value="bordered">Bordered</option>
                    <option value="elevated">Elevated</option>
                  </select>
                </label>
                <label className="text-sm">
                  <span className="mb-1 block">Content density</span>
                  <select
                    className="h-9 w-full rounded-md border px-3"
                    value={document.theme.spacing.density}
                    onChange={(event) =>
                      updateDocument((draft) => {
                        draft.theme.spacing.density = event.target.value as
                          | 'compact'
                          | 'comfortable'
                          | 'spacious';
                      })
                    }
                  >
                    <option value="compact">Compact</option>
                    <option value="comfortable">Comfortable</option>
                    <option value="spacious">Spacious</option>
                  </select>
                </label>
              </div>
            </div>
          ) : null}

          {view === 'navigation' ? (
            <div className="mx-auto max-w-3xl space-y-5">
              <section className="rounded-xl border bg-white p-6">
                <h2 className="text-lg font-semibold">Primary navigation</h2>
                <div className="mt-4 space-y-3">
                  {document.navigation.map((item, index) => (
                    <div
                      key={item.id}
                      className="grid gap-2 rounded-lg border p-3 sm:grid-cols-[1fr_auto_auto_auto]"
                    >
                      <Input
                        aria-label={`Navigation label ${index + 1}`}
                        value={item.label}
                        onChange={(event) =>
                          updateDocument((draft) => {
                            draft.navigation[index]!.label =
                              event.target.value;
                          })
                        }
                      />
                      <Button
                        size="icon"
                        variant="ghost"
                        aria-label={`Move ${item.label} up`}
                        disabled={index === 0}
                        onClick={() =>
                          updateDocument((draft) => {
                            [
                              draft.navigation[index - 1],
                              draft.navigation[index],
                            ] = [
                              draft.navigation[index]!,
                              draft.navigation[index - 1]!,
                            ];
                          }, true)
                        }
                      >
                        <ChevronUp className="size-4" />
                      </Button>
                      <Button
                        size="icon"
                        variant="ghost"
                        aria-label={`Move ${item.label} down`}
                        disabled={index === document.navigation.length - 1}
                        onClick={() =>
                          updateDocument((draft) => {
                            [
                              draft.navigation[index],
                              draft.navigation[index + 1],
                            ] = [
                              draft.navigation[index + 1]!,
                              draft.navigation[index]!,
                            ];
                          }, true)
                        }
                      >
                        <ChevronDown className="size-4" />
                      </Button>
                      <Button
                        variant="outline"
                        onClick={() =>
                          updateDocument((draft) => {
                            draft.navigation.splice(index, 1);
                          }, true)
                        }
                      >
                        Remove
                      </Button>
                    </div>
                  ))}
                </div>
                <select
                  className="mt-4 h-9 rounded-md border px-3 text-sm"
                  value=""
                  onChange={(event) => {
                    const page = document.pages.find(
                      ({ id }) => id === event.target.value
                    );
                    if (!page) return;
                    updateDocument((draft) => {
                      draft.navigation.push({
                        id: crypto.randomUUID(),
                        label: page.navigationLabel ?? page.name,
                        destination: { type: 'page', pageId: page.id },
                      });
                    }, true);
                  }}
                >
                  <option value="">Add page link…</option>
                  {document.pages
                    .filter(
                      (page) =>
                        !document.navigation.some(
                          ({ destination }) =>
                            destination.type === 'page' &&
                            destination.pageId === page.id
                        )
                    )
                    .map((page) => (
                      <option key={page.id} value={page.id}>
                        {page.name}
                      </option>
                    ))}
                </select>
              </section>
              <section className="rounded-xl border bg-white p-6">
                <h2 className="text-lg font-semibold">Footer</h2>
                <label className="mt-4 block text-sm">
                  <span className="mb-1 block">Attribution</span>
                  <Input
                    value={document.footer.attribution ?? ''}
                    onChange={(event) =>
                      updateDocument((draft) => {
                        draft.footer.attribution = event.target.value;
                      })
                    }
                  />
                </label>
                <label className="mt-4 block text-sm">
                  <span className="mb-1 block">Copyright</span>
                  <Input
                    value={document.footer.copyrightText ?? ''}
                    onChange={(event) =>
                      updateDocument((draft) => {
                        draft.footer.copyrightText = event.target.value;
                      })
                    }
                  />
                </label>
                <fieldset className="mt-5">
                  <legend className="text-sm font-medium">
                    Legal footer links
                  </legend>
                  <div className="mt-2 grid gap-2 sm:grid-cols-2">
                    {document.pages.map((page) => (
                      <label
                        key={page.id}
                        className="flex items-center gap-2 rounded-md border p-3 text-sm"
                      >
                        <input
                          type="checkbox"
                          checked={document.footer.legalPageIds.includes(
                            page.id
                          )}
                          onChange={(event) =>
                            updateDocument((draft) => {
                              draft.footer.legalPageIds = event.target.checked
                                ? [
                                    ...new Set([
                                      ...draft.footer.legalPageIds,
                                      page.id,
                                    ]),
                                  ]
                                : draft.footer.legalPageIds.filter(
                                    (pageId) => pageId !== page.id
                                  );
                            }, true)
                          }
                        />
                        {page.name}
                      </label>
                    ))}
                  </div>
                </fieldset>
              </section>
            </div>
          ) : null}

          {view === 'seo' ? (
            <div className="mx-auto max-w-3xl space-y-4 rounded-xl border bg-white p-6">
              <h2 className="text-lg font-semibold">SEO and social defaults</h2>
              <label className="block text-sm">
                <span className="mb-1 block">Title template</span>
                <Input
                  value={document.seo.titleTemplate ?? ''}
                  onChange={(event) =>
                    updateDocument((draft) => {
                      draft.seo.titleTemplate = event.target.value;
                    })
                  }
                />
              </label>
              <label className="block text-sm">
                <span className="mb-1 block">
                  Default social image reference
                </span>
                <textarea
                  className="min-h-24 w-full rounded-md border border-zinc-300 bg-white px-3 py-2 font-mono text-xs"
                  value={
                    settingsJson['default-social'] ??
                    (document.seo.defaultSocialImage
                      ? JSON.stringify(
                          document.seo.defaultSocialImage,
                          null,
                          2
                        )
                      : '')
                  }
                  onChange={(event) =>
                    setSettingsJson((current) => ({
                      ...current,
                      'default-social': event.target.value,
                    }))
                  }
                  onBlur={() => {
                    const value = settingsJson['default-social'];
                    if (value === undefined) return;
                    try {
                      updateDocument((draft) => {
                        if (value.trim()) {
                          draft.seo.defaultSocialImage =
                            JSON.parse(value);
                        } else {
                          delete draft.seo.defaultSocialImage;
                        }
                      });
                    } catch {
                      setMessage(
                        'Default social image reference must be valid JSON'
                      );
                    }
                  }}
                />
              </label>
              <label className="block text-sm">
                <span className="mb-1 block">Default description</span>
                <textarea
                  className="min-h-24 w-full rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm"
                  value={document.seo.defaultDescription ?? ''}
                  onChange={(event) =>
                    updateDocument((draft) => {
                      draft.seo.defaultDescription = event.target.value;
                    })
                  }
                />
              </label>
              <Button variant="outline" onClick={() => void validate('draft')}>
                Validate metadata
              </Button>
            </div>
          ) : null}

          {view === 'routes' ? (
            <SiteRoutesPanel
              siteId={site.id}
              organizationId={organizationId}
              siteType={siteType}
            />
          ) : null}

          {view === 'content' ? (
            <SiteContentPanel
              siteId={site.id}
              organizationId={organizationId}
              siteType={siteType}
            />
          ) : null}

          {view === 'media' ? (
            <SiteMediaPanel
              siteId={site.id}
              organizationId={organizationId}
              siteType={siteType}
            />
          ) : null}

          {view === 'data' ? (
            <SiteDataPanel
              siteId={site.id}
              organizationId={organizationId}
              siteType={siteType}
              targets={bindingTargets}
              onBind={(
                sectionId,
                bindingType,
                sourceId,
                emptyState
              ) =>
                updateDocument((draft) => {
                  const section = draft.pages
                    .flatMap(({ sections }) => sections)
                    .find(({ id }) => id === sectionId);
                  if (!section) return;
                  section.bindings ??= {};
                  const binding: DataBinding | null =
                    bindingType === 'card_product'
                      ? {
                          type: 'card_product' as const,
                          configurationVersionId: sourceId,
                          emptyState,
                        }
                      : bindingType === 'published_benefits'
                        ? {
                            type: 'published_benefits' as const,
                            programConfigurationVersionId: sourceId,
                            sort: 'priority',
                            emptyState,
                          }
                        : null;
                  if (binding) {
                    section.bindings[
                      bindingType as DataBindingType
                    ] = binding;
                  }
                }, true)
              }
            />
          ) : null}

          {view === 'governance' ? (
            <SiteGovernancePanel
              siteId={site.id}
              organizationId={organizationId}
              siteType={siteType}
              governingAgencyOrganizationId={
                governingAgencyOrganizationId
              }
              draftRevision={site.draft.revision}
              fieldOwnership={document.fieldOwnership}
              onChanged={initialize}
            />
          ) : null}

          {view === 'history' ? (
            <SiteHistoryPanel
              siteId={site.id}
              organizationId={organizationId}
              siteType={siteType}
              draftRevision={site.draft.revision}
              initialItems={initialVersions}
              onChanged={initialize}
            />
          ) : null}

          {view === 'diagnostics' ? (
            <div className="mx-auto max-w-4xl rounded-xl border bg-white p-6">
              <h2 className="text-lg font-semibold">
                Safe recovery diagnostics
              </h2>
              <p className="mt-1 text-sm text-zinc-600">
                These identifiers are safe for support. Preview tokens,
                signed URLs, provider credentials, and private object keys
                are intentionally absent.
              </p>
              <dl className="mt-6 space-y-3 text-sm">
                {[
                  ['Site ID', site.id],
                  ['Organization ID', organizationId],
                  ['Site state', site.status],
                  ['Publication state', site.publicationStatus],
                  ['Draft revision', String(site.draft.revision)],
                  ['Draft content hash', site.draft.contentHash],
                  [
                    'Published version ID',
                    site.publishedVersionId ?? 'Not published',
                  ],
                ].map(([label, value]) => (
                  <div
                    key={label}
                    className="grid gap-1 rounded-lg bg-zinc-50 p-3 sm:grid-cols-[180px_1fr]"
                  >
                    <dt className="font-medium text-zinc-600">{label}</dt>
                    <dd className="break-all font-mono text-xs">{value}</dd>
                  </div>
                ))}
              </dl>
              <div className="mt-5 flex flex-wrap gap-2">
                <Button variant="outline" onClick={() => void initialize()}>
                  <RefreshCw className="size-4" />
                  Refresh safe state
                </Button>
                <Button variant="outline" onClick={() => setView('routes')}>
                  Inspect route/domain retries
                </Button>
                <Button variant="outline" onClick={() => setView('history')}>
                  Inspect last good version
                </Button>
              </div>
            </div>
          ) : null}
        </main>

        <aside className="hidden border-l bg-white p-5">
          <h2 className="font-semibold">Readiness</h2>
          <Button className="mt-3 w-full" variant="outline" onClick={() => void validate('publication')}>
            <Eye className="size-4" /> Check publication
          </Button>
          <div className="mt-5 space-y-2">
            {issues.length ? (
              issues.map((issue, index) => (
                <div
                  key={`${issue.code}:${issue.path}:${index}`}
                  className={`rounded-lg border p-3 text-xs ${
                    issue.severity === 'error'
                      ? 'border-red-200 bg-red-50 text-red-900'
                      : 'border-amber-200 bg-amber-50 text-amber-900'
                  }`}
                >
                  <div className="flex gap-2">
                    <AlertCircle className="mt-0.5 size-3.5 shrink-0" />
                    <div>
                      <p className="font-medium">{issue.message}</p>
                      <p className="mt-1 opacity-70">{issue.path}</p>
                    </div>
                  </div>
                </div>
              ))
            ) : (
              <p className="text-sm text-zinc-500">
                Run publication validation to see legal, flow, asset, SEO, and
                accessibility blockers.
              </p>
            )}
          </div>
        </aside>
      </div>
    </div>
    </SiteBuilderToolWorkspace>
  );
}

function SiteBuilderLoadingWorkspace({
  canPreview,
  canPublish,
  canWrite,
  message,
  onReload,
  organizationName,
  siteType,
  state,
}: {
  canPreview: boolean;
  canPublish: boolean;
  canWrite: boolean;
  message: string;
  onReload: () => void;
  organizationName: string;
  siteType: SiteType;
  state: 'loading' | 'saved' | 'dirty' | 'dirty_immediate' | 'saving' | 'conflict' | 'error';
}) {
  const toolbar = (
    <div className="flex w-full items-center justify-between gap-4">
      <div className="min-w-0">
        <p className="truncate text-sm font-semibold">
          {siteType === 'agency' ? 'Agency site' : 'Distributor site'}
        </p>
        <p className="truncate text-xs text-zinc-500">
          {organizationName} · {message}
        </p>
      </div>
      <div className="flex shrink-0 items-center gap-2">
        {canWrite ? (
          <Button aria-label="Save draft" disabled size="icon" variant="outline">
            <Save className="size-4" />
          </Button>
        ) : null}
        <Button disabled={state !== 'error'} onClick={onReload} size="sm" variant="outline">
          <RefreshCw className={`size-4 ${state !== 'error' ? 'animate-spin' : ''}`} />
          {state === 'error' ? 'Retry' : 'Loading'}
        </Button>
        {canPreview ? (
          <Button disabled size="sm" variant="outline">
            <Eye className="size-4" />
            Preview
          </Button>
        ) : null}
        {canPublish ? (
          <Button disabled size="sm">
            <Send className="size-4" />
            {siteType === 'agency' ? 'Publish' : 'Submit'}
          </Button>
        ) : null}
      </div>
    </div>
  );
  const inspector = (
    <div className="flex h-full min-h-0 flex-col" aria-busy="true">
      <div className="border-b border-zinc-200 p-4">
        <div className="h-11 animate-pulse rounded-xl bg-zinc-100" />
        <div className="mt-3 grid grid-cols-3 gap-1 rounded-xl bg-zinc-100 p-1">
          {[0, 1, 2].map((item) => (
            <div
              className="h-9 animate-pulse rounded-lg bg-white/80"
              key={item}
            />
          ))}
        </div>
      </div>
      <div className="min-h-0 flex-1 space-y-3 overflow-hidden p-4">
        <div className="flex items-center justify-between gap-4">
          <div className="h-5 w-28 animate-pulse rounded bg-zinc-100" />
          <div className="h-9 w-24 animate-pulse rounded-lg bg-zinc-100" />
        </div>
        {[0, 1, 2, 3, 4].map((item) => (
          <div
            className="h-[72px] animate-pulse rounded-xl border border-zinc-100 bg-zinc-50"
            key={item}
          />
        ))}
      </div>
      <div className="space-y-2 border-t border-zinc-200 p-4">
        <div className="h-11 animate-pulse rounded-xl bg-zinc-100" />
        <div className="h-11 animate-pulse rounded-xl bg-zinc-100" />
      </div>
    </div>
  );
  return (
    <AdminImmersiveWorkspace
      inspector={inspector}
      mobileInspector={inspector}
      toolbar={toolbar}
    >
      <main
        aria-busy="true"
        className="min-h-[calc(100vh-64px)] bg-zinc-100 p-5 md:p-8"
      >
        <div className="mx-auto max-w-[1200px] overflow-hidden rounded-xl border bg-white shadow-sm">
          <div className="flex items-center justify-between gap-6 border-b p-5">
            <div className="h-7 w-52 animate-pulse rounded bg-zinc-100" />
            <div className="hidden gap-3 md:flex">
              {[0, 1, 2, 3].map((item) => (
                <div
                  className="h-5 w-16 animate-pulse rounded bg-zinc-100"
                  key={item}
                />
              ))}
            </div>
          </div>
          <div className="space-y-6 p-6 md:p-10">
            <div className="h-5 w-20 animate-pulse rounded-full bg-blue-100" />
            <div className="h-16 max-w-3xl animate-pulse rounded-lg bg-zinc-100 md:h-24" />
            <div className="h-12 max-w-2xl animate-pulse rounded-lg bg-zinc-100" />
            <div className="h-11 w-32 animate-pulse rounded-lg bg-zinc-100" />
            <div className="grid gap-5 pt-8 md:grid-cols-3">
              {[0, 1, 2].map((item) => (
                <div
                  className="h-36 animate-pulse rounded-xl bg-zinc-100"
                  key={item}
                />
              ))}
            </div>
          </div>
        </div>
        <p className="mt-5 text-center text-sm text-zinc-500">{message}</p>
      </main>
    </AdminImmersiveWorkspace>
  );
}

import { listEmissionFactors } from '@/lib/emission-factors-api';
import { organisationToClientOrg, computePortfolioStats } from '@/lib/portfolio';
import { computeDashboardStats, emptyDashboardStats } from '@/lib/dashboard';
import { getOrganisation, listOrganisations } from '@/lib/organisations-api';
import { listFacilities } from '@/lib/facilities-api';
import { getUploadDetail, listUploads, listActivityRecords } from '@/lib/uploads-api';
import { listReports } from '@/lib/reports-api';
import { activityRecordToEmission } from '@/lib/activity-record-mapper';
import { uploadDtoToDoc } from '@/lib/upload-mapper';
import { useActiveClientStore } from '@/hooks/use-active-client-store';
import { useQuery } from '@tanstack/react-query';
import { useAuthStore } from '@/hooks/use-auth';
import { useIngestionLiveStore } from '@/hooks/use-ingestion-live';

function hasSession(): boolean {
  return useAuthStore.getState().isAuthenticated;
}

function isAwaitingApproval(status: string): boolean {
  return status === 'Needs Review' || status === 'Ready to Approve';
}

export function useClients() {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const access = useAuthStore((s) => s.access);
  const tenantId = useAuthStore((s) => s.tenant?.id ?? null);
  return useQuery({
    queryKey: ['clients', tenantId, isAuthenticated, access?.kind, access?.allowedOrgIds],
    queryFn: async () => {
      if (!isAuthenticated || !hasSession() || !access) return [];
      if (access.kind === 'client_viewer' && access.allowedOrgIds.length > 0) {
        const orgs = await Promise.all(access.allowedOrgIds.map((id) => getOrganisation(id)));
        return orgs.map(organisationToClientOrg);
      }
      if (access.kind !== 'consultant') return [];
      const orgs = await listOrganisations();
      return orgs.map(organisationToClientOrg);
    },
    enabled: isAuthenticated && !!access,
  });
}

export function useClient(id: string | null) {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const access = useAuthStore((s) => s.access);
  return useQuery({
    queryKey: ['client', id, isAuthenticated, access?.kind],
    queryFn: async () => {
      if (!id || !isAuthenticated || !hasSession() || !access) return null;
      if (access.kind === 'client_viewer' && !access.allowedOrgIds.includes(id)) {
        return null;
      }
      const org = await getOrganisation(id);
      return organisationToClientOrg(org);
    },
    enabled: !!id && isAuthenticated && !!access,
  });
}

/** Raw organisation DTO (for settings that need API fields beyond portfolio mapping). */
export function useOrganisation(id: string | null) {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const access = useAuthStore((s) => s.access);
  return useQuery({
    queryKey: ['organisation', id, isAuthenticated, access?.kind],
    queryFn: async () => {
      if (!id || !isAuthenticated || !hasSession() || !access) return null;
      if (access.kind === 'client_viewer' && !access.allowedOrgIds.includes(id)) {
        return null;
      }
      return getOrganisation(id);
    },
    enabled: !!id && isAuthenticated && !!access,
  });
}

export function usePortfolioStats() {
  const { data: clients } = useClients();
  const clientIds = clients?.map((c) => c.id) ?? [];
  return useQuery({
    queryKey: ['portfolioStats', clientIds.join(',')],
    queryFn: async () => {
      const base = computePortfolioStats(clients ?? []);
      if (clientIds.length === 0) return base;

      const perClient = await Promise.all(
        clientIds.map(async (orgId) => {
          const [uploads, records, reports] = await Promise.all([
            listUploads(orgId).catch(() => []),
            listActivityRecords(orgId).catch(() => []),
            listReports(orgId).catch(() => []),
          ]);
          const docs = uploads.map((row) => uploadDtoToDoc(row));
          return {
            pendingReviews: docs.filter((u) => isAwaitingApproval(u.status)).length,
            totalEmissionsKg: records.reduce((sum, row) => sum + row.kgCO2e, 0),
            reportsInProgress: reports.filter((r) => r.status === 'generating').length,
          };
        }),
      );

      return {
        ...base,
        pendingReviews: perClient.reduce((sum, row) => sum + row.pendingReviews, 0),
        totalEmissions: perClient.reduce((sum, row) => sum + row.totalEmissionsKg, 0),
        reportsInProgress: perClient.reduce((sum, row) => sum + row.reportsInProgress, 0),
      };
    },
    enabled: clients !== undefined,
  });
}

export function useEmissions(enabled = true) {
  const orgId = useActiveClientStore((s) => s.activeClientId);
  const tenantId = useAuthStore((s) => s.tenant?.id ?? null);
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);

  return useQuery({
    queryKey: ["emissions", tenantId, orgId, isAuthenticated],
    queryFn: async () => {
      if (!orgId || !hasSession() || !isAuthenticated || !enabled) return [];
      const records = await listActivityRecords(orgId);
      return records.map(activityRecordToEmission);
    },
    enabled: !!orgId && isAuthenticated && enabled,
  });
}

export function useUploads() {
  const orgId = useActiveClientStore((s) => s.activeClientId);
  const tenantId = useAuthStore((s) => s.tenant?.id ?? null);
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const wsConnected = useIngestionLiveStore((s) => s.wsConnected);
  return useQuery({
    queryKey: ['uploads', tenantId, orgId, isAuthenticated],
    queryFn: async () => {
      if (!orgId || !hasSession() || !isAuthenticated) return [];
      const rows = await listUploads(orgId);
      return rows.map((row) => uploadDtoToDoc(row));
    },
    enabled: !!orgId && isAuthenticated,
    refetchInterval: (query) => {
      const rows = query.state.data ?? [];
      const busy = rows.some((u) => u.status === 'Processing');
      if (busy) return 3000;
      if (!wsConnected) return 10_000;
      return false;
    },
  });
}

export function useUpload(id: string) {
  const orgId = useActiveClientStore((s) => s.activeClientId);
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  return useQuery({
    queryKey: ['upload', orgId, id, isAuthenticated],
    queryFn: async () => {
      if (!orgId || !hasSession() || !isAuthenticated) return null;
      const detail = await getUploadDetail(orgId, id);
      return uploadDtoToDoc(detail.upload, 'You', detail.lineItems.length);
    },
    enabled: !!id && !!orgId && isAuthenticated,
    refetchInterval: (query) => {
      const status = query.state.data?.status;
      if (status === 'Processing') return 3000;
      return false;
    },
  });
}

const reviewPollStarted = new Map<string, number>();

export function useUploadDetail(id: string) {
  const orgId = useActiveClientStore((s) => s.activeClientId);
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const wsConnected = useIngestionLiveStore((s) => s.wsConnected);
  return useQuery({
    queryKey: ['uploadDetail', orgId, id, isAuthenticated],
    queryFn: async () => {
      if (!orgId || !hasSession() || !isAuthenticated) return null;
      return getUploadDetail(orgId, id);
    },
    enabled: !!id && !!orgId && isAuthenticated,
    refetchInterval: (query) => {
      if (wsConnected) return false;
      const status = query.state.data?.upload.status;
      if (status === 'queued' || status === 'processing') return 3000;
      if (status === 'needs_review') {
        const uploadId = query.state.data?.upload.id;
        if (!uploadId) return false;
        if ((query.state.data?.overlapNotices?.length ?? 0) > 0) {
          reviewPollStarted.delete(uploadId);
          return false;
        }
        const started = reviewPollStarted.get(uploadId) ?? Date.now();
        reviewPollStarted.set(uploadId, started);
        if (Date.now() - started < 15000) return 3000;
      }
      return false;
    },
  });
}

export function useFactors(options?: { region?: string; year?: number }) {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const region = options?.region ?? 'India';
  const year = options?.year ?? new Date().getFullYear();
  return useQuery({
    queryKey: ['factors', region, year, isAuthenticated],
    queryFn: async () => {
      if (!hasSession() || !isAuthenticated) return [];
      return listEmissionFactors(region, year);
    },
    enabled: isAuthenticated,
  });
}

export function useFacilities(orgId?: string | null) {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const tenantId = useAuthStore((s) => s.tenant?.id ?? null);
  const activeClientId = useActiveClientStore((s) => s.activeClientId);
  const resolvedOrgId = orgId === undefined ? activeClientId : orgId;

  return useQuery({
    queryKey: ['facilities', tenantId, resolvedOrgId],
    queryFn: async () => {
      if (!resolvedOrgId) return [];
      return listFacilities(resolvedOrgId);
    },
    enabled: isAuthenticated && !!resolvedOrgId && hasSession(),
  });
}

export function useReports() {
  const orgId = useActiveClientStore((s) => s.activeClientId);
  const tenantId = useAuthStore((s) => s.tenant?.id ?? null);
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  return useQuery({
    queryKey: ['reports', tenantId, orgId, isAuthenticated],
    queryFn: async () => {
      if (!orgId || !hasSession() || !isAuthenticated) return [];
      return listReports(orgId);
    },
    enabled: !!orgId && isAuthenticated,
    refetchInterval: (query) => {
      const rows = query.state.data ?? [];
      return rows.some((r) => r.status === 'generating') ? 3000 : false;
    },
  });
}

export function useDashboardStats() {
  const orgId = useActiveClientStore((s) => s.activeClientId);
  const tenantId = useAuthStore((s) => s.tenant?.id ?? null);
  const uploadsQuery = useUploads();
  const emissionsQuery = useEmissions();
  const reportsQuery = useReports();

  return useQuery({
    queryKey: [
      'dashboardStats',
      tenantId,
      orgId,
      uploadsQuery.dataUpdatedAt,
      emissionsQuery.dataUpdatedAt,
      reportsQuery.dataUpdatedAt,
    ],
    queryFn: async () => {
      if (!orgId) return emptyDashboardStats();
      return computeDashboardStats(
        uploadsQuery.data ?? [],
        emissionsQuery.data ?? [],
        reportsQuery.data?.length ?? 0,
      );
    },
    enabled:
      !!orgId &&
      uploadsQuery.isFetched &&
      emissionsQuery.isFetched &&
      reportsQuery.isFetched,
    staleTime: 0,
  });
}

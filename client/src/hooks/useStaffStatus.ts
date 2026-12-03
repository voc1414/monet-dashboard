/**
 * useStaffStatus — DB-backed staff status hook
 *
 * Fetches staff statuses from the backend (staffStatus table) and provides
 * a function to check if a staff member is retired for a given month.
 * This replaces the hardcoded RETIRED_STAFF map in newBadge.ts.
 */
import { trpc } from "@/lib/trpc";
import { useMemo, useEffect } from "react";
import { setRetiredStaffMap, isRetiredStaff } from "@/lib/newBadge";

export type StaffStatusRecord = {
  staffName: string;
  storeName: string;
  status: "active" | "retired";
  retiredMonth: string | null;
};

/**
 * Hook to fetch and expose staff status data from the database.
 * Returns:
 * - statuses: array of all staff status records
 * - isRetired(staffName, storeName?, month?): check if a staff member is retired
 * - loading: whether the query is still loading
 * - statusMap: Map<"name|store", StaffStatusRecord> for direct lookups
 */
export function useStaffStatus() {
  const query = trpc.admin.getStaffStatuses.useQuery(undefined, {
    retry: 1,
    refetchOnWindowFocus: false,
    staleTime: 5 * 60 * 1000, // Cache for 5 minutes
  });

  const statusMap = useMemo(() => {
    const map = new Map<string, StaffStatusRecord>();
    if (query.data) {
      for (const s of query.data) {
        map.set(`${s.staffName}|${s.storeName}`, {
          staffName: s.staffName,
          storeName: s.storeName,
          status: s.status,
          retiredMonth: s.retiredMonth,
        });
      }
    }
    return map;
  }, [query.data]);

  // The single display rule lives in newBadge; legacy DB rows are only a fallback.
  const isRetired = isRetiredStaff;

  // Sync DB status to the global newBadge.ts isRetiredStaff function
  useEffect(() => {
    if (statusMap.size > 0) {
      const retiredMap = new Map<string, { status: "active" | "retired"; retiredMonth: string | null }>();
      for (const [key, record] of Array.from(statusMap.entries())) {
        retiredMap.set(key, { status: record.status, retiredMonth: record.retiredMonth });
      }
      setRetiredStaffMap(retiredMap);
    }
    return () => {
      // Cleanup on unmount (revert to hardcoded fallback)
      setRetiredStaffMap(null);
    };
  }, [statusMap]);

  return {
    statuses: query.data || [],
    statusMap,
    isRetired,
    loading: query.isLoading,
    refetch: query.refetch,
  };
}

/**
 * StaffStatusProvider — App最上位で呼び出し、
 * DBのスタッフステータスをnewBadge.tsのisRetiredStaffに注入する。
 * レンダリングはnull（非表示コンポーネント）。
 */
export function StaffStatusProvider() {
  useStaffStatus(); // This triggers the useEffect that syncs to newBadge.ts
  return null;
}

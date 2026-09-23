import { ReportPageSkeleton } from "@/components/ui/table-skeletons";

export default function DashboardLoading() {
  return (
    <ReportPageSkeleton
      summaryCards={6}
      summaryGridClassName="grid-cols-2 lg:grid-cols-4"
      chartCards={1}
      tables={[{ columns: 6, rows: 8 }]}
    />
  );
}

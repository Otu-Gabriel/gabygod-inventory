import { DashboardListPageSkeleton } from "@/components/ui/table-skeletons";

export default function HistoryLoading() {
  return (
    <DashboardListPageSkeleton
      toolbar="filters"
      columnCount={6}
      columnLabels={[
        "Timestamp",
        "User",
        "Action",
        "Entity",
        "Description",
        "IP Address",
      ]}
    />
  );
}

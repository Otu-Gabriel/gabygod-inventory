import { DashboardListPageSkeleton } from "@/components/ui/table-skeletons";

export default function CustomersLoading() {
  return (
    <DashboardListPageSkeleton
      summaryCards={4}
      toolbar="filters"
      columnCount={8}
      columnLabels={[
        "Name",
        "Contact",
        "Location",
        "Total Sales",
        "Total Spent",
        "Last Purchase",
        "Status",
        "Actions",
      ]}
    />
  );
}

import { DashboardListPageSkeleton } from "@/components/ui/table-skeletons";

export default function SalesLoading() {
  return (
    <DashboardListPageSkeleton
      showHeaderAction
      summaryCards={4}
      toolbar="filters"
      columnCount={7}
      columnLabels={[
        "Sale",
        "Customer",
        "Products",
        "Date",
        "Amount",
        "Status",
        "Actions",
      ]}
    />
  );
}

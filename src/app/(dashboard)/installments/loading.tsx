import { DashboardListPageSkeleton } from "@/components/ui/table-skeletons";

export default function InstallmentsLoading() {
  return (
    <DashboardListPageSkeleton
      summaryCards={4}
      toolbar="filters"
      columnCount={9}
      columnLabels={[
        "Sale Number",
        "Customer",
        "Total Amount",
        "Paid",
        "Remaining",
        "Installments",
        "Status",
        "Next Payment",
        "Actions",
      ]}
    />
  );
}

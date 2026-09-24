import { DashboardListPageSkeleton } from "@/components/ui/table-skeletons";

export default function ExpensesLoading() {
  return (
    <DashboardListPageSkeleton
      summaryCards={4}
      toolbar="filters"
      columnCount={7}
      columnLabels={[
        "Date",
        "Category",
        "Amount",
        "Paid with",
        "Notes",
        "Recorded by",
        "Actions",
      ]}
    />
  );
}

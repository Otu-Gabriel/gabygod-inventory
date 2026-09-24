import {
  DashboardDrawerStatsSkeleton,
  DashboardPageHeaderSkeleton,
  TablePageSkeleton,
} from "@/components/ui/table-skeletons";

export default function SalesLoading() {
  return (
    <div className="space-y-4" aria-busy="true" aria-label="Loading sales">
      <DashboardPageHeaderSkeleton showAction />
      <DashboardDrawerStatsSkeleton hasProfit />
      <TablePageSkeleton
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
    </div>
  );
}

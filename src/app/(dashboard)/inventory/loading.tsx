import { DashboardListPageSkeleton } from "@/components/ui/table-skeletons";

export default function InventoryLoading() {
  return (
    <DashboardListPageSkeleton
      showHeaderAction
      toolbar="inventory"
      columnCount={9}
      columnLabels={[
        "Image",
        "Name",
        "SKU",
        "Category",
        "Brand",
        "Price",
        "Stock",
        "Status",
        "Actions",
      ]}
    />
  );
}

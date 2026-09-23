import { DashboardListPageSkeleton } from "@/components/ui/table-skeletons";

export default function BrandsLoading() {
  return (
    <DashboardListPageSkeleton
      toolbar="filters"
      columnCount={5}
      columnLabels={[
        "Brand Name",
        "Category",
        "Description",
        "Created",
        "Actions",
      ]}
    />
  );
}

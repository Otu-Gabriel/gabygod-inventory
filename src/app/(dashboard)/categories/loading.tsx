import { DashboardListPageSkeleton } from "@/components/ui/table-skeletons";

export default function CategoriesLoading() {
  return (
    <DashboardListPageSkeleton
      toolbar="filters"
      columnCount={5}
      columnLabels={["Name", "Description", "Brands", "Created", "Actions"]}
    />
  );
}

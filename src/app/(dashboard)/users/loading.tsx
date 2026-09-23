import { DashboardListPageSkeleton } from "@/components/ui/table-skeletons";

export default function UsersLoading() {
  return (
    <DashboardListPageSkeleton
      summaryCards={4}
      toolbar="filters"
      columnCount={7}
      columnLabels={[
        "Name",
        "Email",
        "Role",
        "Permissions",
        "Sales Count",
        "Created",
        "Actions",
      ]}
    />
  );
}

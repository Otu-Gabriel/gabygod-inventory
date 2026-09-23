import { DashboardListPageSkeleton } from "@/components/ui/table-skeletons";

export default function EmployeesLoading() {
  return (
    <DashboardListPageSkeleton
      showHeaderAction
      toolbar="employee"
      columnCount={7}
      columnLabels={[
        "Name",
        "Email",
        "Position",
        "Department",
        "Salary",
        "Status",
        "Actions",
      ]}
    />
  );
}

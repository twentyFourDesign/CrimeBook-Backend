import { UsersAdminTable } from "../_components/UsersAdminTable";

export default function AdminPoliceOfficersPage() {
  return (
    <UsersAdminTable
      title="Police officers"
      description="Officers and command staff."
      fixedRoles="POLICE_OFFICER,POLICE_COMMAND"
    />
  );
}

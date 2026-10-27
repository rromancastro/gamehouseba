import "./dashboardCard.scss";
export const DashboardCard = ({ children, className = "" }) => (
  <article className={"dashboard-card " + className}>{children}</article>
);

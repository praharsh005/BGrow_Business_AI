import { Navigate, Route, Routes, useLocation } from "react-router-dom";
import { Layout } from "./components/Layout";
import { Spinner } from "./components/Icon";
import { useAuth } from "./context/AuthContext";
import { LoginPage, RegisterPage } from "./pages/Auth";
import { CustomersPage } from "./pages/Customers";
import { FinancePage } from "./pages/Finance";
import { InventoryPage } from "./pages/Inventory";
import { OverviewPage } from "./pages/Overview";
import { PosPage } from "./pages/Pos";

function Protected({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-3 bg-zinc-50 dark:bg-obsidian-950">
        <Spinner className="w-6 h-6 text-brand" />
        <p className="text-xs font-mono text-zinc-500">Connecting to your store workspace…</p>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />;
  }

  return <Layout>{children}</Layout>;
}

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Navigate to="/overview" replace />} />
      <Route path="/login" element={<LoginPage />} />
      <Route path="/register" element={<RegisterPage />} />
      <Route
        path="/overview"
        element={
          <Protected>
            <OverviewPage />
          </Protected>
        }
      />
      <Route
        path="/pos"
        element={
          <Protected>
            <PosPage />
          </Protected>
        }
      />
      <Route
        path="/inventory"
        element={
          <Protected>
            <InventoryPage />
          </Protected>
        }
      />
      <Route
        path="/finance"
        element={
          <Protected>
            <FinancePage />
          </Protected>
        }
      />
      <Route
        path="/customers"
        element={
          <Protected>
            <CustomersPage />
          </Protected>
        }
      />
      <Route path="*" element={<Navigate to="/overview" replace />} />
    </Routes>
  );
}

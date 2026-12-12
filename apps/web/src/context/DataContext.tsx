import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import type { ReactNode } from "react";
import { api } from "../lib/api";
import type {
  Connector,
  Customer,
  FinanceHealth,
  FinanceInputs,
  Overview,
  Product,
  Sale,
  Scheme,
} from "../lib/types";
import { useAuth } from "./AuthContext";

interface SalePayload {
  customer_name: string;
  customer_phone: string;
  product_id: number;
  qty: number;
  rating: number;
  payment_mode: string;
}

interface ImportSummary {
  filename: string;
  imported: number;
  skipped: number;
  errors: string[];
  total_rows: number;
}

interface DataValue {
  overview: Overview | null;
  inventory: Product[];
  customers: Customer[];
  finance: FinanceHealth | null;
  schemes: Scheme[];
  connectors: Connector[];
  loading: boolean;
  error: string | null;
  refreshAll: () => Promise<void>;
  loadOverview: (dailyRunRate?: number | null) => Promise<Overview | null>;
  refreshOverview: () => Promise<void>;
  refreshInventory: () => Promise<void>;
  refreshCustomers: () => Promise<void>;
  refreshFinance: () => Promise<void>;
  applyDiscount: (productId: number) => Promise<Product>;
  applyAllDiscounts: () => Promise<{ applied_count: number; message: string }>;
  recordSale: (payload: SalePayload) => Promise<Sale>;
  syncPos: () => Promise<Sale>;
  importFile: (file: File) => Promise<ImportSummary>;
  sendOffer: (customerId: number) => Promise<{ message: string }>;
  saveFinanceInputs: (inputs: FinanceInputs) => Promise<FinanceHealth>;
}

const DataContext = createContext<DataValue | null>(null);

export function DataProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const [overview, setOverview] = useState<Overview | null>(null);
  const [inventory, setInventory] = useState<Product[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [finance, setFinance] = useState<FinanceHealth | null>(null);
  const [schemes, setSchemes] = useState<Scheme[]>([]);
  const [connectors, setConnectors] = useState<Connector[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadOverview = useCallback(async (dailyRunRate?: number | null) => {
    const suffix =
      dailyRunRate !== undefined && dailyRunRate !== null
        ? `?daily_run_rate=${Math.round(dailyRunRate)}`
        : "";
    const result = await api.get<Overview>(`/api/v1/overview${suffix}`);
    setOverview(result);
    return result;
  }, []);

  const refreshOverview = useCallback(async () => {
    await loadOverview();
  }, [loadOverview]);

  const refreshInventory = useCallback(async () => {
    setInventory(await api.get<Product[]>("/api/v1/inventory"));
  }, []);

  const refreshCustomers = useCallback(async () => {
    setCustomers(await api.get<Customer[]>("/api/v1/customers"));
  }, []);

  const refreshFinance = useCallback(async () => {
    const result = await api.get<FinanceHealth>("/api/v1/finance/health");
    setFinance(result);
  }, []);

  const refreshAll = useCallback(async () => {
    if (!user) return;
    setError(null);
    try {
      const [overviewData, inventoryData, customerData, financeData, schemeData, connectorData] =
        await Promise.all([
          api.get<Overview>("/api/v1/overview"),
          api.get<Product[]>("/api/v1/inventory"),
          api.get<Customer[]>("/api/v1/customers"),
          api.get<FinanceHealth>("/api/v1/finance/health"),
          api.get<Scheme[]>("/api/v1/schemes"),
          api.get<{ connectors: Connector[] }>("/api/v1/pos/connectors"),
        ]);
      setOverview(overviewData);
      setInventory(inventoryData);
      setCustomers(customerData);
      setFinance(financeData);
      setSchemes(schemeData);
      setConnectors(connectorData.connectors);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not load store data.");
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    if (!user) {
      setOverview(null);
      setInventory([]);
      setCustomers([]);
      setFinance(null);
      setSchemes([]);
      setConnectors([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    void refreshAll();
  }, [user, refreshAll]);

  const applyDiscount = useCallback(async (productId: number) => {
    const updated = await api.post<Product>(`/api/v1/inventory/${productId}/discount`);
    setInventory((current) => current.map((item) => (item.id === productId ? updated : item)));
    return updated;
  }, []);

  const applyAllDiscounts = useCallback(async () => {
    const result = await api.post<{ applied_count: number; message: string }>(
      "/api/v1/inventory/discount-all"
    );
    return result;
  }, []);

  const recordSale = useCallback(async (payload: SalePayload) => {
    const sale = await api.post<Sale>("/api/v1/pos/sales", payload);
    return sale;
  }, []);

  const syncPos = useCallback(async () => api.post<Sale>("/api/v1/pos/sync"), []);

  const importFile = useCallback(
    async (file: File) => api.upload<ImportSummary>("/api/v1/pos/import", file),
    []
  );

  const sendOffer = useCallback(
    async (customerId: number) =>
      api.post<{ message: string }>(`/api/v1/customers/${customerId}/offer`),
    []
  );

  const saveFinanceInputs = useCallback(async (inputs: FinanceInputs) => {
    await api.put("/api/v1/finance/inputs", {
      past_rev: inputs.past_rev,
      past_margin: inputs.past_margin,
      past_debt: inputs.past_debt,
      present_margin: inputs.present_margin,
      debt_rate: inputs.debt_rate,
      manual_override: inputs.manual_override,
      present_rev: inputs.present_rev,
    });
    const result = await api.get<FinanceHealth>("/api/v1/finance/health");
    setFinance(result);
    return result;
  }, []);

  const value = useMemo(
    () => ({
      overview,
      inventory,
      customers,
      finance,
      schemes,
      connectors,
      loading,
      error,
      refreshAll,
      loadOverview,
      refreshOverview,
      refreshInventory,
      refreshCustomers,
      refreshFinance,
      applyDiscount,
      applyAllDiscounts,
      recordSale,
      syncPos,
      importFile,
      sendOffer,
      saveFinanceInputs,
    }),
    [
      overview,
      inventory,
      customers,
      finance,
      schemes,
      connectors,
      loading,
      error,
      refreshAll,
      loadOverview,
      refreshOverview,
      refreshInventory,
      refreshCustomers,
      refreshFinance,
      applyDiscount,
      applyAllDiscounts,
      recordSale,
      syncPos,
      importFile,
      sendOffer,
      saveFinanceInputs,
    ]
  );

  return <DataContext.Provider value={value}>{children}</DataContext.Provider>;
}

export function useData(): DataValue {
  const context = useContext(DataContext);
  if (!context) throw new Error("useData must be used inside DataProvider");
  return context;
}

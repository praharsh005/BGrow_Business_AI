import { useEffect, useState } from "react";
import { View, Text, Image, Pressable, StyleSheet, SafeAreaView } from "react-native";
import type { FinancialSummary } from "@sih26091/shared-types";

const API_URL = process.env.EXPO_PUBLIC_API_URL || "http://localhost:8000";

/**
 * Scaffold placeholder screen — mirrors apps/web/src/App.tsx so both clients
 * are proven against the same API contract from day one. Real charts
 * (Victory Native / react-native-chart-kit) and forms land per
 * docs/ROADMAP.md (Days 2, 10, 17).
 */
export default function App() {
  const [apiStatus, setApiStatus] = useState<"checking" | "up" | "down">("checking");
  const [summary, setSummary] = useState<FinancialSummary | null>(null);

  useEffect(() => {
    fetch(`${API_URL}/health`)
      .then((r) => r.json())
      .then(() => setApiStatus("up"))
      .catch(() => setApiStatus("down"));
  }, []);

  async function runSample() {
    const res = await fetch(`${API_URL}/api/financial-summary`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        business_type: "retail",
        location_city: "Hyderabad",
        location_state: "Telangana",
        location_postal_code: "500001",
        location_area_type: "tier-1",
        available_capital: 500000,
        expected_monthly_expenses: 60000,
        expected_sales_revenue: 90000,
        business_experience_years: 2,
        number_of_employees: 3,
        business_goals: "Open a retail store",
      }),
    });
    setSummary(await res.json());
  }

  return (
    <SafeAreaView style={styles.container}>
      <Image source={require("./assets/icon.png")} style={styles.logo} />
      <Text style={styles.title}>SIH26091 — Business Advisory (Mobile Scaffold)</Text>
      <Text style={styles.status}>
        API status: {apiStatus}
        {apiStatus === "checking" ? " — Render free tier may take 30-50s to wake up." : ""}
      </Text>

      <Pressable style={styles.button} onPress={runSample}>
        <Text style={styles.buttonText}>Run sample calculation</Text>
      </Pressable>

      {summary && (
        <View style={styles.card}>
          <Text>Break-even sales: {summary.break_even_sales ?? summary.break_even_note}</Text>
          <Text>Runway (months): {summary.working_capital_runway_months ?? summary.runway_note}</Text>
          <Text>Payback (months): {summary.payback_period_months ?? summary.payback_note}</Text>
          <Text style={styles.disclaimer}>{summary.disclaimer}</Text>
        </View>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#F8FAFC", padding: 24 },
  logo: { width: 48, height: 48, marginBottom: 12, resizeMode: "contain" },
  title: { fontSize: 20, fontWeight: "600", color: "#0F172A" },
  status: { marginTop: 8, fontSize: 13, color: "#475569" },
  button: {
    marginTop: 24,
    backgroundColor: "#0F172A",
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 6,
    alignSelf: "flex-start",
    minHeight: 44,
    justifyContent: "center",
  },
  buttonText: { color: "#FFFFFF", fontSize: 14 },
  card: {
    marginTop: 24,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E2E8F0",
    borderRadius: 6,
    padding: 16,
  },
  disclaimer: { marginTop: 12, fontSize: 11, color: "#64748B" },
});

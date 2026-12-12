import type { ChartOptions } from "chart.js";
import { Bar } from "react-chartjs-2";
import { useTheme } from "../../context/ThemeContext";
import type { Series } from "../../lib/types";
import { registerCharts } from "./register";

registerCharts();

export function chartPalette(isDark: boolean) {
  return {
    text: "#71717A",
    grid: isDark ? "rgba(255, 255, 255, 0.05)" : "rgba(0, 0, 0, 0.06)",
    profitBar: isDark ? "#3F3F46" : "#A1A1AA",
    tooltipBg: isDark ? "#18181B" : "#09090B",
    tooltipBorder: "#27272A",
  };
}

export function SalesProfitChart({ series }: { series: Series }) {
  const { isDark } = useTheme();
  const palette = chartPalette(isDark);

  const options: ChartOptions<"bar"> = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: { display: false },
      tooltip: {
        backgroundColor: palette.tooltipBg,
        borderColor: palette.tooltipBorder,
        borderWidth: 1,
        titleColor: "#FAFAFA",
        bodyColor: "#D4D4D8",
        padding: 10,
        cornerRadius: 8,
        callbacks: {
          label: (context) =>
            `${context.dataset.label}: ₹${Number(context.parsed.y).toLocaleString("en-IN")}`,
        },
      },
    },
    scales: {
      x: {
        ticks: { color: palette.text, font: { family: "Inter", size: 11 } },
        grid: { display: false },
      },
      y: {
        ticks: {
          color: palette.text,
          font: { family: "JetBrains Mono", size: 11 },
          callback: (value) => "₹" + Number(value) / 1000 + "k",
        },
        grid: { color: palette.grid },
      },
    },
  };

  return (
    <div className="h-64 w-full">
      <Bar
        options={options}
        data={{
          labels: series.labels,
          datasets: [
            {
              label: "Sales",
              data: series.sales,
              backgroundColor: "#FF5A1F",
              borderRadius: 6,
              barPercentage: 0.55,
            },
            {
              label: "Net Profit",
              data: series.profit,
              backgroundColor: palette.profitBar,
              borderRadius: 6,
              barPercentage: 0.55,
            },
          ],
        }}
      />
    </div>
  );
}

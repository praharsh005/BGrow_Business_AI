import type { ChartOptions, ScriptableContext } from "chart.js";
import { Line } from "react-chartjs-2";
import { useTheme } from "../../context/ThemeContext";
import type { Trajectory } from "../../lib/types";
import { chartPalette } from "./SalesProfitChart";
import { registerCharts } from "./register";

registerCharts();

export function TrajectoryChart({
  trajectory,
  isLossRisk,
}: {
  trajectory: Trajectory;
  isLossRisk: boolean;
}) {
  const { isDark } = useTheme();
  const palette = chartPalette(isDark);
  const projectedColor = isLossRisk ? "#EF4444" : "#FF5A1F";

  const pointRadius = trajectory.labels.map((_, index) => (index === 4 ? 4.5 : 0));
  const projectedRadius = trajectory.labels.map((_, index) =>
    index === trajectory.labels.length - 1 ? 4.5 : 0
  );

  const gradientFill = (context: ScriptableContext<"line">) => {
    const { ctx, chartArea } = context.chart;
    if (!chartArea) return "rgba(255, 90, 31, 0.12)";
    const gradient = ctx.createLinearGradient(0, chartArea.top, 0, chartArea.bottom);
    gradient.addColorStop(0, "rgba(255, 90, 31, 0.24)");
    gradient.addColorStop(1, "rgba(255, 90, 31, 0.0)");
    return gradient;
  };

  const options: ChartOptions<"line"> = {
    responsive: true,
    maintainAspectRatio: false,
    interaction: { mode: "index", intersect: false },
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
        filter: (item) => item.parsed.y !== null,
        callbacks: {
          label: (context) =>
            `${context.dataset.label}: ₹${Math.round(Number(context.parsed.y)).toLocaleString("en-IN")}`,
        },
      },
    },
    scales: {
      x: {
        ticks: { color: palette.text, font: { family: "JetBrains Mono", size: 10 } },
        grid: { display: false },
      },
      y: {
        beginAtZero: true,
        suggestedMax: 1_050_000,
        ticks: {
          color: palette.text,
          font: { family: "JetBrains Mono", size: 10 },
          maxTicksLimit: 5,
          callback: (value) =>
            Number(value) === 0 ? "₹0" : "₹" + (Number(value) / 100000).toFixed(1) + "L",
        },
        grid: { color: palette.grid },
      },
    },
  };

  return (
    <div className="h-44 w-full">
      <Line
        options={options}
        data={{
          labels: trajectory.labels,
          datasets: [
            {
              label: "Actual MTD",
              data: trajectory.actual,
              borderColor: "#FF5A1F",
              backgroundColor: gradientFill,
              borderWidth: 2.5,
              fill: true,
              tension: 0.32,
              pointRadius,
              pointBackgroundColor: "#FF5A1F",
              pointBorderColor: "#09090B",
              pointBorderWidth: 2,
              pointHoverRadius: 5,
            },
            {
              label: "Projected Run-Rate",
              data: trajectory.projected,
              borderColor: projectedColor,
              borderWidth: 2,
              borderDash: [5, 5],
              fill: false,
              tension: 0.2,
              pointRadius: projectedRadius,
              pointBackgroundColor: projectedColor,
              pointBorderColor: "#09090B",
              pointBorderWidth: 2,
              pointHoverRadius: 5,
            },
            {
              label: "Monthly Goal",
              data: trajectory.goal,
              borderColor: "#71717A",
              borderWidth: 1.25,
              borderDash: [3, 4],
              fill: false,
              pointRadius: 0,
              pointHoverRadius: 0,
            },
          ],
        }}
      />
    </div>
  );
}

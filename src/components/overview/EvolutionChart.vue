<script setup lang="ts">
// Carregado sob demanda (defineAsyncComponent): o ApexCharts pesa ~1 MB.
import type { ApexOptions } from 'apexcharts'
import { computed } from 'vue'
import VueApexCharts from 'vue3-apexcharts'

import { formatMonth, formatMonthShort } from '@/lib/dates'
import { formatCurrency, formatCurrencyCompact } from '@/lib/format'
import type { MonthPoint } from '@/lib/reports'

const props = defineProps<{ points: MonthPoint[] }>()

/** Cores e tons vêm das variáveis do tema, nunca escritos aqui. */
function themeColor(name: string): string {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim()
}

const series = computed(() => [
  { name: 'Receitas', data: props.points.map((point) => point.income) },
  { name: 'Despesas', data: props.points.map((point) => point.expense) },
])

const options = computed<ApexOptions>(() => {
  const muted = themeColor('--muted-foreground')
  return {
    chart: {
      type: 'bar',
      toolbar: { show: false },
      zoom: { enabled: false },
      fontFamily: 'inherit',
      parentHeightOffset: 0,
      animations: { enabled: true, speed: 300 },
    },
    colors: [themeColor('--chart-1'), themeColor('--chart-2')],
    plotOptions: {
      bar: { columnWidth: '56%', borderRadius: 4, borderRadiusApplication: 'end' },
    },
    // Fresta da cor do fundo entre as colunas vizinhas.
    stroke: { show: true, width: 2, colors: [themeColor('--card')] },
    dataLabels: { enabled: false },
    legend: {
      position: 'top',
      horizontalAlign: 'left',
      fontSize: '13px',
      labels: { colors: themeColor('--foreground') },
      markers: { size: 6, shape: 'circle' },
      itemMargin: { horizontal: 12 },
    },
    grid: {
      borderColor: themeColor('--border'),
      strokeDashArray: 0,
      xaxis: { lines: { show: false } },
      padding: { left: 4, right: 4 },
    },
    xaxis: {
      categories: props.points.map((point) => formatMonthShort(point.month)),
      axisBorder: { show: false },
      axisTicks: { show: false },
      labels: { style: { colors: muted, fontSize: '12px' } },
      tooltip: { enabled: false },
    },
    yaxis: {
      tickAmount: 4,
      labels: {
        style: { colors: muted, fontSize: '12px' },
        formatter: (value: number) => formatCurrencyCompact(value),
      },
    },
    tooltip: {
      shared: true,
      intersect: false,
      x: {
        formatter: (_value, opts) =>
          formatMonth(props.points[opts?.dataPointIndex ?? -1]?.month ?? ''),
      },
      y: { formatter: (value: number) => formatCurrency(value) },
    },
    states: { hover: { filter: { type: 'darken' } }, active: { filter: { type: 'none' } } },
  }
})
</script>

<template>
  <VueApexCharts type="bar" height="260" :options="options" :series="series" />
</template>

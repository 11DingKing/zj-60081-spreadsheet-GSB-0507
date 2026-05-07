<template>
  <div class="status-bar">
    <div class="status-info">
      <div
        v-if="selectionRange.rowCount > 0 && selectionRange.colCount > 0"
        class="status-item"
      >
        <span>求和: {{ formatNumber(sumValue) }}</span>
      </div>
      <div
        v-if="selectionRange.rowCount > 0 && selectionRange.colCount > 0 && countValue > 0"
        class="status-item"
      >
        <span>平均值: {{ formatNumber(avgValue) }}</span>
      </div>
      <div
        v-if="selectionRange.rowCount > 0 && selectionRange.colCount > 0"
        class="status-item"
      >
        <span>计数: {{ countValue }}</span>
      </div>
    </div>
    <div class="zoom-controls">
      <span v-if="canUndo">可撤销</span>
      <span v-if="canRedo">可重做</span>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue';

const props = defineProps<{
  selectionRange: {
    minRow: number;
    minCol: number;
    maxRow: number;
    maxCol: number;
    rowCount: number;
    colCount: number;
  };
  getCell: (row: number, col: number) => any;
  canUndo: boolean;
  canRedo: boolean;
}>();

const numericValues = computed(() => {
  const values: number[] = [];
  
  for (let row = props.selectionRange.minRow; row <= props.selectionRange.maxRow; row++) {
    for (let col = props.selectionRange.minCol; col <= props.selectionRange.maxCol; col++) {
      const cell = props.getCell(row, col);
      if (cell && typeof cell.rawValue === 'number') {
        values.push(cell.rawValue);
      }
    }
  }
  
  return values;
});

const sumValue = computed(() => {
  return numericValues.value.reduce((acc, val) => acc + val, 0);
});

const countValue = computed(() => {
  return numericValues.value.length;
});

const avgValue = computed(() => {
  return countValue.value > 0 ? sumValue.value / countValue.value : 0;
});

function formatNumber(value: number): string {
  if (Number.isInteger(value)) {
    return value.toString();
  }
  return value.toFixed(2);
}
</script>

<template>
  <div class="spreadsheet-container">
    <div class="corner-cell-fixed"></div>
    
    <div class="col-headers-container" :style="{ height: ROW_HEADER_HEIGHT + 'px' }">
      <div class="col-headers-scroll" ref="colHeadersScrollRef">
        <div 
          class="col-headers-wrapper" 
          :style="{ width: totalWidth + 'px', paddingLeft: 0 + 'px' }"
        >
          <div
            v-for="col in totalVisibleCols"
            :key="col"
            class="col-header-cell"
            :style="{
              position: 'absolute',
              left: getColOffset(col) + 'px',
              width: getColumnWidth(col) + 'px',
              height: ROW_HEADER_HEIGHT + 'px'
            }"
          >
            {{ colIndexToLetter(col) }}
            <div
              class="resize-handle"
              @mousedown="startColResize(col, $event)"
            ></div>
          </div>
        </div>
      </div>
    </div>
    
    <div class="row-headers-container" :style="{ width: COL_HEADER_WIDTH + 'px' }">
      <div class="row-headers-scroll" ref="rowHeadersScrollRef">
        <div 
          class="row-headers-wrapper" 
          :style="{ height: totalHeight + 'px' }"
        >
          <div
            v-for="row in visibleRowRange"
            :key="row"
            class="row-header-cell"
            :style="{
              position: 'absolute',
              top: getRowOffset(row) + 'px',
              height: getRowHeight(row) + 'px',
              width: COL_HEADER_WIDTH + 'px'
            }"
          >
            {{ row + 1 }}
            <div
              class="row-resize-handle"
              @mousedown="startRowResize(row, $event)"
            ></div>
          </div>
        </div>
      </div>
    </div>
    
    <div 
      class="table-scroll-container" 
      ref="tableScrollRef"
      @scroll="handleScroll"
    >
      <div 
        class="table-wrapper" 
        :style="{ 
          width: totalWidth + 'px', 
          height: totalHeight + 'px',
          position: 'relative',
          boxSizing: 'border-box'
        }"
      >
        <div
          v-for="row in visibleRowRange"
          :key="row"
          class="table-row"
          :style="{
            position: 'absolute',
            top: getRowOffset(row) + 'px',
            left: 0,
            height: getRowHeight(row) + 'px',
            width: totalWidth + 'px'
          }"
        >
          <div
            v-for="col in visibleColRange"
            :key="`${row}-${col}`"
            :class="[
              'spreadsheet-cell',
              { 
                selected: isSelected(row, col),
                active: isActive(row, col),
                editing: isEditingCell(row, col)
              }
            ]"
            :style="getCellStyle(row, col)"
            @click="handleCellClick(row, col, $event)"
            @dblclick="handleCellDblClick(row, col)"
            @mousedown="handleCellMouseDown(row, col, $event)"
            @mouseenter="handleCellMouseEnter(row, col)"
            @contextmenu="$emit('context-menu', $event)"
          >
            <template v-if="isEditingCell(row, col)">
              <input
                ref="cellInputRef"
                type="text"
                class="cell-input"
                :value="editingValue"
                @input="handleCellInput($event)"
                @keydown="handleCellKeydown($event, row, col)"
                @blur="handleCellBlur(row, col)"
              />
            </template>
            <template v-else>
              {{ getCellDisplayValue(row, col) }}
            </template>
            <div
              v-if="isActive(row, col)"
              class="fill-handle"
              @mousedown.stop="startFillHandle(row, col, $event)"
            ></div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, onUnmounted, nextTick, watch } from 'vue';
import type { Sheet, Selection, Border } from '@/types';
import { colIndexToLetter, getCellKey } from '@/utils/helpers';

const ROW_HEADER_HEIGHT = 30;
const COL_HEADER_WIDTH = 50;
const BUFFER_ROWS = 5;

const props = defineProps<{
  sheet: Sheet;
  selection: Selection;
  editingCell: { row: number; col: number } | null;
  getRowHeight: (row: number) => number;
  getColumnWidth: (col: number) => number;
}>();

const emit = defineEmits<{
  (e: 'select-cell', row: number, col: number, event?: MouseEvent): void;
  (e: 'extend-selection', row: number, col: number): void;
  (e: 'edit-cell', row: number, col: number): void;
  (e: 'commit-edit', row: number, col: number, value: string): void;
  (e: 'set-row-height', row: number, height: number): void;
  (e: 'set-column-width', col: number, width: number): void;
  (e: 'context-menu', event: MouseEvent): void;
  (e: 'fill-cells', startRow: number, startCol: number, endRow: number, endCol: number): void;
}>();

const tableScrollRef = ref<HTMLElement | null>(null);
const colHeadersScrollRef = ref<HTMLElement | null>(null);
const rowHeadersScrollRef = ref<HTMLElement | null>(null);
const cellInputRef = ref<HTMLInputElement | null>(null);

const scrollTop = ref(0);
const scrollLeft = ref(0);
const editingValue = ref('');
const isMouseDown = ref(false);
const isResizing = ref(false);
const resizeType = ref<'row' | 'col' | null>(null);
const resizeIndex = ref(-1);
const resizeStartPos = ref(0);
const resizeStartSize = ref(0);
const isFilling = ref(false);
const fillStartRow = ref(-1);
const fillStartCol = ref(-1);
const fillEndRow = ref(-1);
const fillEndCol = ref(-1);

const visibleStartRow = ref(0);
const visibleEndRow = ref(50);
const visibleStartCol = ref(0);
const visibleEndCol = ref(26);

const totalRowCount = computed(() => props.sheet.rowCount);
const totalColCount = computed(() => props.sheet.colCount);

const totalHeight = computed(() => {
  let height = 0;
  for (let i = 0; i < totalRowCount.value; i++) {
    height += props.getRowHeight(i);
  }
  return height;
});

const totalWidth = computed(() => {
  let width = 0;
  for (let i = 0; i < totalColCount.value; i++) {
    width += props.getColumnWidth(i);
  }
  return width;
});

const visibleRowRange = computed(() => {
  const range: number[] = [];
  for (let i = visibleStartRow.value; i <= visibleEndRow.value && i < totalRowCount.value; i++) {
    range.push(i);
  }
  return range;
});

const visibleColRange = computed(() => {
  const range: number[] = [];
  for (let i = visibleStartCol.value; i <= visibleEndCol.value && i < totalColCount.value; i++) {
    range.push(i);
  }
  return range;
});

const totalVisibleCols = computed(() => {
  const cols: number[] = [];
  for (let i = 0; i < totalColCount.value; i++) {
    cols.push(i);
  }
  return cols;
});

function getRowOffset(row: number): number {
  let offset = 0;
  for (let i = 0; i < row; i++) {
    offset += props.getRowHeight(i);
  }
  return offset;
}

function getColOffset(col: number): number {
  let offset = 0;
  for (let i = 0; i < col; i++) {
    offset += props.getColumnWidth(i);
  }
  return offset;
}

function calculateVisibleRange() {
  if (!tableScrollRef.value) {
    visibleStartRow.value = 0;
    visibleEndRow.value = Math.min(50, totalRowCount.value - 1);
    visibleStartCol.value = 0;
    visibleEndCol.value = Math.min(26, totalColCount.value - 1);
    return;
  }
  
  const container = tableScrollRef.value;
  const viewportHeight = container.clientHeight;
  const viewportWidth = container.clientWidth;
  
  const currentScrollTop = container.scrollTop;
  const currentScrollLeft = container.scrollLeft;
  
  let startRow = 0;
  let endRow = 0;
  let accumulatedHeight = 0;
  
  for (let i = 0; i < totalRowCount.value; i++) {
    const rowHeight = props.getRowHeight(i);
    
    if (accumulatedHeight + rowHeight > currentScrollTop && startRow === 0 && i > 0) {
      startRow = i - 1;
    }
    
    if (accumulatedHeight <= currentScrollTop + viewportHeight) {
      endRow = i;
    }
    
    accumulatedHeight += rowHeight;
    
    if (accumulatedHeight > currentScrollTop + viewportHeight + 500) {
      break;
    }
  }
  
  if (accumulatedHeight <= currentScrollTop && totalRowCount.value > 0) {
    startRow = totalRowCount.value - 1;
    endRow = totalRowCount.value - 1;
  }
  
  startRow = Math.max(0, startRow - BUFFER_ROWS);
  endRow = Math.min(totalRowCount.value - 1, endRow + BUFFER_ROWS);
  
  let startCol = 0;
  let endCol = 0;
  let accumulatedWidth = 0;
  
  for (let i = 0; i < totalColCount.value; i++) {
    const colWidth = props.getColumnWidth(i);
    
    if (accumulatedWidth + colWidth > currentScrollLeft && startCol === 0 && i > 0) {
      startCol = i - 1;
    }
    
    if (accumulatedWidth <= currentScrollLeft + viewportWidth) {
      endCol = i;
    }
    
    accumulatedWidth += colWidth;
    
    if (accumulatedWidth > currentScrollLeft + viewportWidth + 500) {
      break;
    }
  }
  
  if (accumulatedWidth <= currentScrollLeft && totalColCount.value > 0) {
    startCol = totalColCount.value - 1;
    endCol = totalColCount.value - 1;
  }
  
  startCol = Math.max(0, startCol - 2);
  endCol = Math.min(totalColCount.value - 1, endCol + 2);
  
  visibleStartRow.value = startRow;
  visibleEndRow.value = endRow;
  visibleStartCol.value = startCol;
  visibleEndCol.value = endCol;
  
  scrollTop.value = currentScrollTop;
  scrollLeft.value = currentScrollLeft;
}

function handleScroll(event: Event) {
  if (!tableScrollRef.value) return;
  
  const target = event.target as HTMLElement;
  if (colHeadersScrollRef.value) {
    colHeadersScrollRef.value.scrollLeft = target.scrollLeft;
  }
  if (rowHeadersScrollRef.value) {
    rowHeadersScrollRef.value.scrollTop = target.scrollTop;
  }
  
  calculateVisibleRange();
}

function isSelected(row: number, col: number): boolean {
  const sel = props.selection;
  const minRow = Math.min(sel.startRow, sel.endRow);
  const maxRow = Math.max(sel.startRow, sel.endRow);
  const minCol = Math.min(sel.startCol, sel.endCol);
  const maxCol = Math.max(sel.startCol, sel.endCol);
  
  return row >= minRow && row <= maxRow && col >= minCol && col <= maxCol;
}

function isActive(row: number, col: number): boolean {
  return row === props.selection.startRow && col === props.selection.startCol;
}

function isEditingCell(row: number, col: number): boolean {
  return props.editingCell?.row === row && props.editingCell?.col === col;
}

function getCell(row: number, col: number) {
  const merged = props.sheet.mergedCells.find(
    m => row >= m.startRow && row <= m.endRow && col >= m.startCol && col <= m.endCol
  );
  
  if (merged) {
    return props.sheet.cells.get(getCellKey(merged.startRow, merged.startCol));
  }
  
  return props.sheet.cells.get(getCellKey(row, col));
}

function getCellDisplayValue(row: number, col: number): string {
  const cell = getCell(row, col);
  return cell?.displayValue || '';
}

function formatBorderCSS(border: Border | undefined, position: string): string {
  if (!border || border.style === 'none' || border.width === 0) {
    return `${position}: none`;
  }
  
  let style = 'solid';
  switch (border.style) {
    case 'dashed':
      style = 'dashed';
      break;
    case 'dotted':
      style = 'dotted';
      break;
    case 'double':
      style = 'double';
      break;
    case 'thick':
      style = 'solid';
      break;
    case 'solid':
    default:
      style = 'solid';
  }
  
  return `${position}: ${border.width}px ${style} ${border.color}`;
}

function getCellStyle(row: number, col: number) {
  const cell = getCell(row, col);
  const style: any = {
    position: 'absolute',
    left: getColOffset(col) + 'px',
    width: props.getColumnWidth(col) + 'px',
    height: props.getRowHeight(row) + 'px',
    boxSizing: 'border-box'
  };
  
  if (cell?.style) {
    if (cell.style.fontSize) style.fontSize = cell.style.fontSize + 'px';
    if (cell.style.fontWeight) style.fontWeight = cell.style.fontWeight;
    if (cell.style.fontStyle) style.fontStyle = cell.style.fontStyle;
    if (cell.style.textDecoration) style.textDecoration = cell.style.textDecoration;
    if (cell.style.fontColor) style.color = cell.style.fontColor;
    if (cell.style.backgroundColor) style.backgroundColor = cell.style.backgroundColor;
    if (cell.style.textAlign) style.textAlign = cell.style.textAlign;
    
    if (cell.style.borderTop) {
      const borderStyle = formatBorderCSS(cell.style.borderTop, 'border-top');
      const parts = borderStyle.split(':');
      style[parts[0].trim()] = parts[1].trim();
    }
    if (cell.style.borderRight) {
      const borderStyle = formatBorderCSS(cell.style.borderRight, 'border-right');
      const parts = borderStyle.split(':');
      style[parts[0].trim()] = parts[1].trim();
    }
    if (cell.style.borderBottom) {
      const borderStyle = formatBorderCSS(cell.style.borderBottom, 'border-bottom');
      const parts = borderStyle.split(':');
      style[parts[0].trim()] = parts[1].trim();
    }
    if (cell.style.borderLeft) {
      const borderStyle = formatBorderCSS(cell.style.borderLeft, 'border-left');
      const parts = borderStyle.split(':');
      style[parts[0].trim()] = parts[1].trim();
    }
  }
  
  return style;
}

function handleCellClick(row: number, col: number, event: MouseEvent) {
  emit('select-cell', row, col, event);
}

function getActiveCellInput(): HTMLInputElement | null {
  const ref = cellInputRef.value;
  if (!ref) return null;
  if (Array.isArray(ref)) {
    return ref[0] || null;
  }
  return ref;
}

function handleCellDblClick(row: number, col: number) {
  const cell = getCell(row, col);
  editingValue.value = cell?.formula || cell?.displayValue || '';
  emit('edit-cell', row, col);
  
  nextTick(() => {
    const input = getActiveCellInput();
    input?.focus();
    input?.select();
  });
}

function handleCellMouseDown(row: number, col: number, event: MouseEvent) {
  if (event.button !== 0) return;
  
  isMouseDown.value = true;
  emit('select-cell', row, col, event);
}

function handleCellMouseEnter(row: number, col: number) {
  if (isMouseDown.value && !isFilling.value) {
    emit('extend-selection', row, col);
  }
  
  if (isFilling.value) {
    fillEndRow.value = row;
    fillEndCol.value = col;
  }
}

function handleCellInput(event: Event) {
  const target = event.target as HTMLInputElement;
  editingValue.value = target.value;
}

function handleCellKeydown(event: KeyboardEvent, row: number, col: number) {
  if (event.key === 'Enter') {
    event.preventDefault();
    emit('commit-edit', row, col, editingValue.value);
  } else if (event.key === 'Escape') {
    emit('commit-edit', row, col, editingValue.value);
  } else if (event.key === 'Tab') {
    event.preventDefault();
    emit('commit-edit', row, col, editingValue.value);
  }
}

function handleCellBlur(row: number, col: number) {
  setTimeout(() => {
    if (props.editingCell) {
      emit('commit-edit', row, col, editingValue.value);
    }
  }, 100);
}

function startColResize(col: number, event: MouseEvent) {
  event.preventDefault();
  event.stopPropagation();
  
  isResizing.value = true;
  resizeType.value = 'col';
  resizeIndex.value = col;
  resizeStartPos.value = event.clientX;
  resizeStartSize.value = props.getColumnWidth(col);
}

function startRowResize(row: number, event: MouseEvent) {
  event.preventDefault();
  event.stopPropagation();
  
  isResizing.value = true;
  resizeType.value = 'row';
  resizeIndex.value = row;
  resizeStartPos.value = event.clientY;
  resizeStartSize.value = props.getRowHeight(row);
}

function startFillHandle(row: number, col: number, event: MouseEvent) {
  event.preventDefault();
  event.stopPropagation();
  
  isFilling.value = true;
  fillStartRow.value = row;
  fillStartCol.value = col;
  fillEndRow.value = row;
  fillEndCol.value = col;
}

function handleMouseMove(event: MouseEvent) {
  if (isResizing.value && resizeType.value && resizeIndex.value >= 0) {
    const delta = resizeType.value === 'col' 
      ? event.clientX - resizeStartPos.value
      : event.clientY - resizeStartPos.value;
    
    const newSize = Math.max(resizeStartSize.value + delta, 20);
    
    if (resizeType.value === 'col') {
      emit('set-column-width', resizeIndex.value, newSize);
    } else {
      emit('set-row-height', resizeIndex.value, newSize);
    }
  }
}

function handleMouseUp() {
  if (isFilling.value) {
    if (fillStartRow.value !== fillEndRow.value || fillStartCol.value !== fillEndCol.value) {
      emit('fill-cells', fillStartRow.value, fillStartCol.value, fillEndRow.value, fillEndCol.value);
    }
  }
  
  isMouseDown.value = false;
  isResizing.value = false;
  isFilling.value = false;
  resizeType.value = null;
  resizeIndex.value = -1;
}

watch(() => props.sheet.rowCount, () => {
  calculateVisibleRange();
});

watch(() => props.sheet.colCount, () => {
  calculateVisibleRange();
});

watch(() => props.editingCell, (newEditingCell, oldEditingCell) => {
  if (newEditingCell && !oldEditingCell) {
    const cell = getCell(newEditingCell.row, newEditingCell.col);
    editingValue.value = cell?.formula || cell?.displayValue || '';
    
    nextTick(() => {
      const input = getActiveCellInput();
      input?.focus();
      input?.select();
    });
  }
});

onMounted(() => {
  window.addEventListener('mousemove', handleMouseMove);
  window.addEventListener('mouseup', handleMouseUp);
  
  nextTick(() => {
    calculateVisibleRange();
  });
});

onUnmounted(() => {
  window.removeEventListener('mousemove', handleMouseMove);
  window.removeEventListener('mouseup', handleMouseUp);
});
</script>

<style scoped>
.spreadsheet-container {
  position: relative;
  width: 100%;
  height: 100%;
  overflow: hidden;
}

.corner-cell-fixed {
  position: absolute;
  top: 0;
  left: 0;
  width: 50px;
  height: 30px;
  background-color: var(--header-bg);
  border-right: 1px solid var(--border-color);
  border-bottom: 1px solid var(--border-color);
  z-index: 10;
}

.col-headers-container {
  position: absolute;
  top: 0;
  left: 50px;
  right: 0;
  overflow: hidden;
  z-index: 5;
}

.col-headers-scroll {
  overflow: hidden;
  width: 100%;
  height: 100%;
}

.col-headers-wrapper {
  position: relative;
  height: 100%;
}

.col-header-cell {
  position: absolute;
  display: flex;
  align-items: center;
  justify-content: center;
  background-color: var(--header-bg);
  border-right: 1px solid var(--border-color);
  border-bottom: 1px solid var(--border-color);
  font-weight: 600;
  font-size: 12px;
  color: var(--text-color);
  box-sizing: border-box;
}

.row-headers-container {
  position: absolute;
  top: 30px;
  left: 0;
  bottom: 0;
  overflow: hidden;
  z-index: 5;
}

.row-headers-scroll {
  overflow: hidden;
  width: 100%;
  height: 100%;
}

.row-headers-wrapper {
  position: relative;
  width: 100%;
}

.row-header-cell {
  position: absolute;
  display: flex;
  align-items: center;
  justify-content: center;
  background-color: var(--header-bg);
  border-right: 1px solid var(--border-color);
  border-bottom: 1px solid var(--border-color);
  font-weight: 600;
  font-size: 12px;
  color: var(--text-color);
  box-sizing: border-box;
}

.table-scroll-container {
  position: absolute;
  top: 30px;
  left: 50px;
  right: 0;
  bottom: 0;
  overflow: auto;
}

.table-wrapper {
  position: relative;
  box-sizing: border-box;
}

.table-row {
  position: absolute;
  display: flex;
  box-sizing: border-box;
}

.spreadsheet-cell {
  position: absolute;
  border-right: 1px solid var(--border-color);
  border-bottom: 1px solid var(--border-color);
  padding: 0 4px;
  display: flex;
  align-items: center;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 12px;
  background-color: var(--background-color);
  box-sizing: border-box;
}

.spreadsheet-cell.selected {
  background-color: var(--selection-bg);
}

.spreadsheet-cell.active {
  outline: 2px solid var(--primary-color);
  outline-offset: -2px;
  z-index: 1;
}

.spreadsheet-cell.editing {
  padding: 0;
}

.cell-input {
  width: 100%;
  height: 100%;
  border: none;
  outline: none;
  padding: 0 4px;
  font-size: 12px;
  background-color: var(--background-color);
  color: var(--text-color);
  box-sizing: border-box;
}

.resize-handle {
  position: absolute;
  top: 0;
  right: -2px;
  width: 4px;
  height: 100%;
  cursor: col-resize;
  z-index: 2;
}

.row-resize-handle {
  position: absolute;
  bottom: -2px;
  left: 0;
  width: 100%;
  height: 4px;
  cursor: row-resize;
  z-index: 2;
}

.fill-handle {
  position: absolute;
  bottom: -1px;
  right: -1px;
  width: 6px;
  height: 6px;
  background-color: var(--primary-color);
  cursor: crosshair;
  z-index: 2;
}

.resize-handle:hover,
.row-resize-handle:hover {
  background-color: var(--primary-color);
}
</style>

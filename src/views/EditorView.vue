<template>
  <div class="editor-view">
    <aside :class="['sidebar', { collapsed: isSidebarCollapsed }]">
      <div class="sidebar-header">
        <span class="sidebar-title">文件</span>
        <button class="collapse-btn" @click="isSidebarCollapsed = !isSidebarCollapsed">
          {{ isSidebarCollapsed ? '▶' : '◀' }}
        </button>
      </div>
      
      <div class="sidebar-content">
        <div v-if="workbookStore.currentWorkbook" class="workbook-actions-sidebar">
          <input
            v-model="workbookName"
            class="sidebar-workbook-name"
            type="text"
            placeholder="工作簿名称"
            @blur="updateWorkbookName"
          />
          <button class="sidebar-btn primary" @click="saveWorkbook">
            💾 保存
          </button>
          <button class="sidebar-btn" @click="exportCSV">
            📥 导出 CSV
          </button>
          <button class="sidebar-btn" @click="goHome">
            🏠 返回首页
          </button>
        </div>
        
        <div class="workbooks-list-sidebar">
          <h3>所有工作簿</h3>
          <div
            v-for="workbook in workbookStore.workbooks"
            :key="workbook.id"
            :class="['sidebar-workbook-item', { active: workbook.id === workbookStore.currentWorkbook?.id }]"
            @click="switchWorkbook(workbook.id)"
          >
            {{ workbook.name }}
          </div>
        </div>
      </div>
    </aside>
    
    <main class="main-container">
      <Toolbar
        v-if="workbookStore.currentSheet"
        :selection-range="selectionStore.selectionRange"
        @undo="workbookStore.undo()"
        @redo="workbookStore.redo()"
        @set-style="handleSetStyle"
        @merge-cells="handleMergeCells"
        @unmerge-cells="handleUnmergeCells"
        @insert-row="handleInsertRow"
        @insert-column="handleInsertColumn"
        @delete-row="handleDeleteRow"
        @delete-column="handleDeleteColumn"
        @open-conditional-format="showConditionalFormat = true"
      />
      
      <FormulaBar
        v-if="workbookStore.currentSheet"
        :selection-label="selectionStore.selectionLabel"
        :cell-value="currentCellValue"
        :is-editing="selectionStore.editingCell !== null"
        @edit-start="handleFormulaBarEdit"
        @edit-commit="handleFormulaBarCommit"
        @edit-cancel="selectionStore.clearEditingCell()"
      />
      
      <div class="table-container">
        <div class="table-scroll" ref="tableScrollRef">
          <div class="table-wrapper">
            <SpreadsheetTable
              v-if="workbookStore.currentSheet"
              :sheet="workbookStore.currentSheet"
              :selection="selectionStore.currentSelection"
              :editing-cell="selectionStore.editingCell"
              :get-row-height="workbookStore.getRowHeight"
              :get-column-width="workbookStore.getColumnWidth"
              @select-cell="handleSelectCell"
              @extend-selection="selectionStore.extendSelection"
              @edit-cell="handleEditCell"
              @commit-edit="handleCommitEdit"
              @set-row-height="workbookStore.setRowHeight"
              @set-column-width="workbookStore.setColumnWidth"
              @context-menu="handleContextMenu"
              @fill-cells="handleFillCells"
            />
          </div>
        </div>
      </div>
      
      <SheetTabs
        v-if="workbookStore.currentWorkbook"
        :sheets="workbookStore.currentWorkbook.sheets"
        :active-sheet-id="workbookStore.currentSheetId"
        @switch-sheet="workbookStore.switchSheet"
        @add-sheet="workbookStore.createSheet"
        @rename-sheet="handleRenameSheet"
        @delete-sheet="handleDeleteSheet"
      />
      
      <StatusBar
        v-if="workbookStore.currentSheet"
        :selection-range="selectionStore.selectionRange"
        :get-cell="workbookStore.getCell"
        :can-undo="workbookStore.undoHistory.length > 0"
        :can-redo="workbookStore.redoHistory.length > 0"
      />
    </main>
    
    <ContextMenu
      v-if="contextMenu.visible"
      :x="contextMenu.x"
      :y="contextMenu.y"
      :can-undo="workbookStore.undoHistory.length > 0"
      :can-redo="workbookStore.redoHistory.length > 0"
      @close="contextMenu.visible = false"
      @undo="workbookStore.undo()"
      @redo="workbookStore.redo()"
      @cut="handleCut"
      @copy="handleCopy"
      @paste="handlePaste"
      @insert-row="handleInsertRow"
      @insert-column="handleInsertColumn"
      @delete-row="handleDeleteRow"
      @delete-column="handleDeleteColumn"
      @merge-cells="handleMergeCells"
      @unmerge-cells="handleUnmergeCells"
    />
    
    <div v-if="showConditionalFormat" class="overlay" @click="showConditionalFormat = false"></div>
    <div v-if="showConditionalFormat" class="conditional-format-dialog" @click.stop>
      <div class="dialog-header">
        <h3>条件格式</h3>
        <button class="dialog-close-btn" @click="showConditionalFormat = false">&times;</button>
      </div>
      <div class="dialog-content">
        <div class="form-group">
          <label>规则类型</label>
          <select v-model="conditionalFormat.type">
            <option value="greater_than">大于</option>
            <option value="less_than">小于</option>
            <option value="equals">等于</option>
            <option value="between">介于</option>
          </select>
        </div>
        <div class="form-group">
          <label>值</label>
          <input v-model.number="conditionalFormat.value" type="number" placeholder="输入值" />
        </div>
        <div v-if="conditionalFormat.type === 'between'" class="form-group">
          <label>结束值</label>
          <input v-model.number="conditionalFormat.value2" type="number" placeholder="输入结束值" />
        </div>
        <div class="form-group">
          <label>字体颜色</label>
          <input v-model="conditionalFormat.fontColor" type="color" value="#000000" />
        </div>
        <div class="form-group">
          <label>背景颜色</label>
          <input v-model="conditionalFormat.backgroundColor" type="color" value="#ffcccc" />
        </div>
      </div>
      <div class="dialog-footer">
        <button class="dialog-btn" @click="showConditionalFormat = false">取消</button>
        <button class="dialog-btn primary" @click="applyConditionalFormat">应用</button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, watch, onMounted, onUnmounted } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { useWorkbookStore } from '@/stores/workbookStore';
import { useSelectionStore } from '@/stores/selectionStore';
import { useClipboardStore } from '@/stores/clipboardStore';
import { useToastStore } from '@/stores/toastStore';
import { colIndexToLetter, colLetterToIndex } from '@/utils/helpers';
import Toolbar from '@/components/Toolbar.vue';
import FormulaBar from '@/components/FormulaBar.vue';
import SpreadsheetTable from '@/components/SpreadsheetTable.vue';
import SheetTabs from '@/components/SheetTabs.vue';
import StatusBar from '@/components/StatusBar.vue';
import ContextMenu from '@/components/ContextMenu.vue';
import type { CellStyle } from '@/types';

const route = useRoute();
const router = useRouter();
const workbookStore = useWorkbookStore();
const selectionStore = useSelectionStore();
const clipboardStore = useClipboardStore();
const toastStore = useToastStore();

const isSidebarCollapsed = ref(false);
const workbookName = ref('');
const tableScrollRef = ref<HTMLElement | null>(null);
const showConditionalFormat = ref(false);

type ConditionalFormatType = 'greater_than' | 'less_than' | 'equals' | 'between';

const conditionalFormat = ref<{
  type: ConditionalFormatType;
  value: number;
  value2: number;
  fontColor: string;
  backgroundColor: string;
}>({
  type: 'greater_than',
  value: 0,
  value2: 0,
  fontColor: '#000000',
  backgroundColor: '#ffcccc'
});

const contextMenu = ref({
  visible: false,
  x: 0,
  y: 0
});

const currentCellValue = computed(() => {
  if (selectionStore.editingCell) {
    const cell = workbookStore.getCell(
      selectionStore.editingCell.row,
      selectionStore.editingCell.col
    );
    if (cell?.formula) {
      return cell.formula;
    }
    return cell?.displayValue || '';
  }
  
  const range = selectionStore.selectionRange;
  if (range.rowCount === 1 && range.colCount === 1) {
    const cell = workbookStore.getCell(range.minRow, range.minCol);
    if (cell?.formula) {
      return cell.formula;
    }
    return cell?.displayValue || '';
  }
  
  return '';
});

watch(() => workbookStore.currentWorkbook, (workbook) => {
  if (workbook) {
    workbookName.value = workbook.name;
  }
}, { immediate: true });

onMounted(async () => {
  await workbookStore.loadAllWorkbooks();
  
  const workbookId = route.params.workbookId as string;
  if (workbookId) {
    await workbookStore.openWorkbook(workbookId);
  } else if (workbookStore.workbooks.length > 0) {
    await workbookStore.openWorkbook(workbookStore.workbooks[0].id);
  } else {
    const workbook = workbookStore.createNewWorkbook();
    await workbookStore.saveCurrentWorkbook();
    router.replace(`/editor/${workbook.id}`);
  }
  
  document.addEventListener('keydown', handleGlobalKeyDown);
});

onUnmounted(() => {
  workbookStore.closeCurrentWorkbook();
  document.removeEventListener('keydown', handleGlobalKeyDown);
});

function handleGlobalKeyDown(event: KeyboardEvent) {
  const isMac = navigator.platform.toUpperCase().indexOf('MAC') >= 0;
  const isCmdOrCtrl = isMac ? event.metaKey : event.ctrlKey;
  
  if (event.target && (
    (event.target as HTMLElement).tagName === 'INPUT' || 
    (event.target as HTMLElement).tagName === 'TEXTAREA'
  )) {
    if (event.key === 'Escape') {
      selectionStore.clearEditingCell();
      event.preventDefault();
    } else if (event.key === 'Enter' && !event.shiftKey) {
      if (selectionStore.editingCell) {
        const range = selectionStore.selectionRange;
        const nextRow = Math.min(range.minRow + 1, workbookStore.currentSheet?.rowCount || 100 - 1);
        selectionStore.selectCell(nextRow, range.minCol);
      }
    }
    return;
  }
  
  if (isCmdOrCtrl && event.key === 'z' && !event.shiftKey) {
    event.preventDefault();
    workbookStore.undo();
    return;
  }
  
  if (isCmdOrCtrl && (event.key === 'y' || (event.key === 'z' && event.shiftKey))) {
    event.preventDefault();
    workbookStore.redo();
    return;
  }
  
  if (isCmdOrCtrl && event.key === 'c') {
    event.preventDefault();
    handleCopy();
    return;
  }
  
  if (isCmdOrCtrl && event.key === 'v') {
    event.preventDefault();
    handlePaste();
    return;
  }
  
  if (isCmdOrCtrl && event.key === 'x') {
    event.preventDefault();
    handleCut();
    return;
  }
  
  if (event.key === 'Delete' || event.key === 'Backspace') {
    event.preventDefault();
    const range = selectionStore.selectionRange;
    for (let row = range.minRow; row <= range.maxRow; row++) {
      for (let col = range.minCol; col <= range.maxCol; col++) {
        workbookStore.setCellValue(row, col, '');
      }
    }
    return;
  }
  
  if (!selectionStore.editingCell && 
      !isCmdOrCtrl && 
      !event.altKey && 
      event.key.length === 1) {
    event.preventDefault();
    const range = selectionStore.selectionRange;
    if (range.rowCount === 1 && range.colCount === 1) {
      workbookStore.setCellValue(range.minRow, range.minCol, event.key);
      selectionStore.setEditingCell(range.minRow, range.minCol);
    }
    return;
  }
  
  if (event.key === 'ArrowUp' || event.key === 'ArrowDown' || 
      event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
    event.preventDefault();
    
    const range = selectionStore.selectionRange;
    let newRow = range.minRow;
    let newCol = range.minCol;
    
    if (event.shiftKey) {
      switch (event.key) {
        case 'ArrowUp':
          if (range.minRow > 0) {
            if (range.minRow === range.maxRow) {
              selectionStore.extendSelection(range.minRow - 1, range.minCol);
            } else {
              selectionStore.selectCell(range.maxRow, range.minCol);
              selectionStore.extendSelection(range.maxRow - 1, range.minCol);
            }
          }
          return;
        case 'ArrowDown':
          if (range.maxRow < (workbookStore.currentSheet?.rowCount || 100) - 1) {
            if (range.minRow === range.maxRow) {
              selectionStore.extendSelection(range.maxRow + 1, range.minCol);
            } else {
              selectionStore.selectCell(range.minRow, range.minCol);
              selectionStore.extendSelection(range.minRow + 1, range.minCol);
            }
          }
          return;
        case 'ArrowLeft':
          if (range.minCol > 0) {
            if (range.minCol === range.maxCol) {
              selectionStore.extendSelection(range.minRow, range.minCol - 1);
            } else {
              selectionStore.selectCell(range.minRow, range.maxCol);
              selectionStore.extendSelection(range.minRow, range.maxCol - 1);
            }
          }
          return;
        case 'ArrowRight':
          if (range.maxCol < (workbookStore.currentSheet?.colCount || 26) - 1) {
            if (range.minCol === range.maxCol) {
              selectionStore.extendSelection(range.minRow, range.maxCol + 1);
            } else {
              selectionStore.selectCell(range.minRow, range.minCol);
              selectionStore.extendSelection(range.minRow, range.minCol + 1);
            }
          }
          return;
      }
    } else {
      switch (event.key) {
        case 'ArrowUp':
          newRow = Math.max(range.minRow - 1, 0);
          break;
        case 'ArrowDown':
          newRow = Math.min(range.maxRow + 1, (workbookStore.currentSheet?.rowCount || 100) - 1);
          break;
        case 'ArrowLeft':
          newCol = Math.max(range.minCol - 1, 0);
          break;
        case 'ArrowRight':
          newCol = Math.min(range.maxCol + 1, (workbookStore.currentSheet?.colCount || 26) - 1);
          break;
      }
      
      selectionStore.selectCell(newRow, newCol);
    }
    return;
  }
  
  if (event.key === 'Enter' && !event.shiftKey && !selectionStore.editingCell) {
    event.preventDefault();
    const range = selectionStore.selectionRange;
    selectionStore.setEditingCell(range.minRow, range.minCol);
    return;
  }
  
  if (event.key === 'F2' && !selectionStore.editingCell) {
    event.preventDefault();
    const range = selectionStore.selectionRange;
    selectionStore.setEditingCell(range.minRow, range.minCol);
    return;
  }
  
  if (event.key === 'Escape') {
    event.preventDefault();
    selectionStore.clearEditingCell();
    return;
  }
}

function goHome() {
  router.push('/');
}

async function saveWorkbook() {
  try {
    await workbookStore.saveCurrentWorkbook();
    toastStore.success('工作簿已保存');
  } catch (error) {
    console.error('保存失败:', error);
    toastStore.error('保存失败，请重试');
  }
}

function updateWorkbookName() {
  if (workbookStore.currentWorkbook && workbookName.value.trim()) {
    workbookStore.renameWorkbook(workbookName.value.trim());
  }
}

async function switchWorkbook(workbookId: string) {
  await workbookStore.saveCurrentWorkbook();
  await workbookStore.openWorkbook(workbookId);
  router.replace(`/editor/${workbookId}`);
}

function exportCSV() {
  const csvContent = workbookStore.exportToCSV();
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${workbookStore.currentWorkbook?.name || 'spreadsheet'}.csv`;
  link.click();
  URL.revokeObjectURL(url);
}

function handleSelectCell(row: number, col: number, event?: MouseEvent) {
  selectionStore.selectCell(row, col, event);
  contextMenu.value.visible = false;
}

function handleEditCell(row: number, col: number) {
  selectionStore.setEditingCell(row, col);
}

function handleCommitEdit(row: number, col: number, value: string) {
  if (value.startsWith('=')) {
    workbookStore.setCellValue(row, col, '', value);
  } else {
    workbookStore.setCellValue(row, col, value);
  }
  selectionStore.clearEditingCell();
}

function handleFormulaBarEdit() {
  const range = selectionStore.selectionRange;
  selectionStore.setEditingCell(range.minRow, range.minCol);
}

function handleFormulaBarCommit(value: string) {
  if (selectionStore.editingCell) {
    handleCommitEdit(
      selectionStore.editingCell.row,
      selectionStore.editingCell.col,
      value
    );
  }
}

function handleSetStyle(style: Partial<CellStyle>) {
  const range = selectionStore.selectionRange;
  workbookStore.setRangeCellStyle(
    range.minRow,
    range.minCol,
    range.maxRow,
    range.maxCol,
    style
  );
}

function handleMergeCells() {
  const range = selectionStore.selectionRange;
  workbookStore.mergeCells(
    range.minRow,
    range.minCol,
    range.maxRow,
    range.maxCol
  );
}

function handleUnmergeCells() {
  const range = selectionStore.selectionRange;
  workbookStore.unmergeCells(
    range.minRow,
    range.minCol,
    range.maxRow,
    range.maxCol
  );
}

function handleInsertRow() {
  const range = selectionStore.selectionRange;
  workbookStore.insertRow(range.minRow);
}

function handleInsertColumn() {
  const range = selectionStore.selectionRange;
  workbookStore.insertColumn(range.minCol);
}

function handleDeleteRow() {
  const range = selectionStore.selectionRange;
  workbookStore.deleteRow(range.minRow);
}

function handleDeleteColumn() {
  const range = selectionStore.selectionRange;
  workbookStore.deleteColumn(range.minCol);
}

function handleRenameSheet(sheetId: string, newName: string) {
  workbookStore.renameSheet(sheetId, newName);
}

function handleDeleteSheet(sheetId: string) {
  workbookStore.deleteSheet(sheetId);
}

function handleContextMenu(event: MouseEvent) {
  event.preventDefault();
  contextMenu.value = {
    visible: true,
    x: event.clientX,
    y: event.clientY
  };
}

function handleCut() {
  handleCopy();
  const range = selectionStore.selectionRange;
  for (let row = range.minRow; row <= range.maxRow; row++) {
    for (let col = range.minCol; col <= range.maxCol; col++) {
      workbookStore.setCellValue(row, col, '');
    }
  }
  contextMenu.value.visible = false;
}

function handleCopy() {
  const range = selectionStore.selectionRange;
  const cells = new Map();
  
  for (let row = range.minRow; row <= range.maxRow; row++) {
    for (let col = range.minCol; col <= range.maxCol; col++) {
      const cell = workbookStore.getCell(row, col);
      if (cell) {
        cells.set(`${row},${col}`, { ...cell });
      }
    }
  }
  
  clipboardStore.copy(cells, range.minRow, range.maxRow, range.minCol, range.maxCol);
  contextMenu.value.visible = false;
}

function handlePaste() {
  const range = selectionStore.selectionRange;
  const pasteData = clipboardStore.getPasteData(range.minRow, range.minCol);
  
  for (const item of pasteData) {
    if (item.cell.formula) {
      workbookStore.setCellValue(item.row, item.col, '', item.cell.formula);
    } else {
      workbookStore.setCellValue(item.row, item.col, item.cell.displayValue);
    }
    workbookStore.setCellStyle(item.row, item.col, item.cell.style);
  }
  
  contextMenu.value.visible = false;
}

function handleFillCells(startRow: number, startCol: number, endRow: number, endCol: number) {
  const sourceRow = Math.min(selectionStore.selectionRange.minRow, selectionStore.selectionRange.maxRow);
  const sourceCol = Math.min(selectionStore.selectionRange.minCol, selectionStore.selectionRange.maxCol);
  const sourceCell = workbookStore.getCell(sourceRow, sourceCol);
  
  if (!sourceCell) return;
  
  const rowDir = endRow > startRow ? 1 : -1;
  const colDir = endCol > startCol ? 1 : -1;
  
  for (let r = startRow; rowDir > 0 ? r <= endRow : r >= endRow; r += rowDir) {
    for (let c = startCol; colDir > 0 ? c <= endCol : c >= endCol; c += colDir) {
      if (r === sourceRow && c === sourceCol) continue;
      
      const rowOffset = r - sourceRow;
      const colOffset = c - sourceCol;
      
      if (sourceCell.formula) {
        const adjustedFormula = adjustFormulaForFill(sourceCell.formula, rowOffset, colOffset);
        workbookStore.setCellValue(r, c, '', adjustedFormula);
      } else if (sourceCell.type === 'number' && typeof sourceCell.rawValue === 'number') {
        const newValue = sourceCell.rawValue + (rowOffset || colOffset);
        workbookStore.setCellValue(r, c, newValue);
      } else {
        workbookStore.setCellValue(r, c, sourceCell.displayValue);
      }
      
      workbookStore.setCellStyle(r, c, sourceCell.style);
    }
  }
}

function adjustFormulaForFill(formula: string, rowOffset: number, colOffset: number): string {
  return formula.replace(/([A-Za-z]+)(\d+)/g, (match, colLetter, rowNum) => {
    const colIndex = colLetterToIndex(colLetter) + colOffset;
    const newRowNum = parseInt(rowNum) + rowOffset;
    
    if (colIndex < 0 || newRowNum < 1) {
      return match;
    }
    
    return colIndexToLetter(colIndex) + newRowNum;
  });
}

function applyConditionalFormat() {
  const range = selectionStore.selectionRange;
  
  for (let row = range.minRow; row <= range.maxRow; row++) {
    for (let col = range.minCol; col <= range.maxCol; col++) {
      const cell = workbookStore.getOrCreateCell(row, col);
      
      let shouldApply = false;
      const cellValue = typeof cell.rawValue === 'number' ? cell.rawValue : 0;
      
      switch (conditionalFormat.value.type) {
        case 'greater_than':
          shouldApply = cellValue > conditionalFormat.value.value;
          break;
        case 'less_than':
          shouldApply = cellValue < conditionalFormat.value.value;
          break;
        case 'equals':
          shouldApply = cellValue === conditionalFormat.value.value;
          break;
        case 'between':
          shouldApply = cellValue >= conditionalFormat.value.value && cellValue <= conditionalFormat.value.value2;
          break;
      }
      
      if (shouldApply) {
        workbookStore.setCellStyle(row, col, {
          fontColor: conditionalFormat.value.fontColor,
          backgroundColor: conditionalFormat.value.backgroundColor
        });
      }
    }
  }
  
  showConditionalFormat.value = false;
}
</script>

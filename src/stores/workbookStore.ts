import { defineStore } from 'pinia';
import { ref, computed } from 'vue';
import type { Workbook, Sheet, Cell, CellStyle, MergedCell, HistoryItem } from '@/types';
import { generateId, getCellKey, parseCellKey, detectCellType, parseCellValue, formatCellValue, clone } from '@/utils/helpers';
import { evaluateFormula, getDependentCells, detectCircularReference } from '@/utils/formulaEngine';
import { saveWorkbook, getWorkbook, getAllWorkbooks, deleteWorkbook } from '@/utils/indexedDB';

const DEFAULT_ROW_COUNT = 50;
const DEFAULT_COL_COUNT = 26;
const DEFAULT_ROW_HEIGHT = 25;
const DEFAULT_COL_WIDTH = 100;
const MAX_HISTORY = 50;

export const useWorkbookStore = defineStore('workbook', () => {
  const workbooks = ref<Workbook[]>([]);
  const currentWorkbook = ref<Workbook | null>(null);
  const currentSheetId = ref<string>('');
  const undoHistory = ref<HistoryItem[]>([]);
  const redoHistory = ref<HistoryItem[]>([]);
  const dependencyMap = ref<Map<string, Set<string>>>(new Map());
  const autoSaveInterval = ref<number | null>(null);

  const currentSheet = computed(() => {
    if (!currentWorkbook.value || !currentSheetId.value) return null;
    return currentWorkbook.value.sheets.find(s => s.id === currentSheetId.value) || null;
  });

  const allSheetsMap = computed(() => {
    if (!currentWorkbook.value) return new Map<string, Sheet>();
    const map = new Map<string, Sheet>();
    currentWorkbook.value.sheets.forEach(sheet => {
      map.set(sheet.name, sheet);
    });
    return map;
  });

  async function loadAllWorkbooks() {
    workbooks.value = await getAllWorkbooks();
  }

  function createNewWorkbook(name: string = '未命名工作簿'): Workbook {
    const id = generateId();
    const sheetId = generateId();
    
    const newWorkbook: Workbook = {
      id,
      name,
      sheets: [
        {
          id: sheetId,
          name: 'Sheet1',
          cells: new Map(),
          mergedCells: [],
          rowHeights: new Map(),
          colWidths: new Map(),
          rowCount: DEFAULT_ROW_COUNT,
          colCount: DEFAULT_COL_COUNT
        }
      ],
      activeSheetId: sheetId,
      createdAt: Date.now(),
      updatedAt: Date.now()
    };
    
    workbooks.value.push(newWorkbook);
    currentWorkbook.value = newWorkbook;
    currentSheetId.value = sheetId;
    startAutoSave();
    return newWorkbook;
  }

  async function openWorkbook(workbookId: string) {
    const workbook = await getWorkbook(workbookId);
    if (workbook) {
      currentWorkbook.value = workbook;
      currentSheetId.value = workbook.activeSheetId;
      undoHistory.value = [];
      redoHistory.value = [];
      dependencyMap.value = new Map();
      startAutoSave();
    }
  }

  function closeCurrentWorkbook() {
    stopAutoSave();
    currentWorkbook.value = null;
    currentSheetId.value = '';
    undoHistory.value = [];
    redoHistory.value = [];
    dependencyMap.value = new Map();
  }

  async function saveCurrentWorkbook() {
    if (!currentWorkbook.value) return;
    currentWorkbook.value.updatedAt = Date.now();
    await saveWorkbook(currentWorkbook.value);
  }

  async function deleteWorkbookById(workbookId: string) {
    await deleteWorkbook(workbookId);
    workbooks.value = workbooks.value.filter(w => w.id !== workbookId);
    if (currentWorkbook.value?.id === workbookId) {
      closeCurrentWorkbook();
    }
  }

  function renameWorkbook(name: string) {
    if (!currentWorkbook.value) return;
    addToHistory('sheet_operation', {
      type: 'rename_workbook',
      oldName: currentWorkbook.value.name,
      newName: name
    });
    currentWorkbook.value.name = name;
  }

  function createSheet(name?: string) {
    if (!currentWorkbook.value) return;
    
    const existingNames = currentWorkbook.value.sheets.map(s => s.name);
    let newName = name || 'Sheet1';
    let counter = 1;
    while (existingNames.includes(newName)) {
      counter++;
      newName = `Sheet${counter}`;
    }
    
    const newSheet: Sheet = {
      id: generateId(),
      name: newName,
      cells: new Map(),
      mergedCells: [],
      rowHeights: new Map(),
      colWidths: new Map(),
      rowCount: DEFAULT_ROW_COUNT,
      colCount: DEFAULT_COL_COUNT
    };
    
    addToHistory('sheet_operation', {
      type: 'add_sheet',
      sheet: clone(newSheet)
    });
    
    currentWorkbook.value.sheets.push(newSheet);
    currentSheetId.value = newSheet.id;
  }

  function renameSheet(sheetId: string, newName: string) {
    if (!currentWorkbook.value) return;
    
    const sheet = currentWorkbook.value.sheets.find(s => s.id === sheetId);
    if (!sheet) return;
    
    const oldName = sheet.name;
    addToHistory('sheet_operation', {
      type: 'rename_sheet',
      sheetId,
      oldName,
      newName
    });
    
    sheet.name = newName;
  }

  function deleteSheet(sheetId: string) {
    if (!currentWorkbook.value) return;
    if (currentWorkbook.value.sheets.length <= 1) return;
    
    const sheetIndex = currentWorkbook.value.sheets.findIndex(s => s.id === sheetId);
    if (sheetIndex === -1) return;
    
    const sheet = currentWorkbook.value.sheets[sheetIndex];
    addToHistory('sheet_operation', {
      type: 'delete_sheet',
      sheet: clone(sheet),
      index: sheetIndex
    });
    
    currentWorkbook.value.sheets.splice(sheetIndex, 1);
    
    if (currentSheetId.value === sheetId) {
      const nextIndex = Math.max(0, sheetIndex - 1);
      currentSheetId.value = currentWorkbook.value.sheets[nextIndex].id;
    }
  }

  function switchSheet(sheetId: string) {
    if (!currentWorkbook.value) return;
    const sheet = currentWorkbook.value.sheets.find(s => s.id === sheetId);
    if (sheet) {
      currentSheetId.value = sheetId;
      currentWorkbook.value.activeSheetId = sheetId;
    }
  }

  function getCell(row: number, col: number): Cell | null {
    if (!currentSheet.value) return null;
    const key = getCellKey(row, col);
    
    const merged = currentSheet.value.mergedCells.find(
      m => row >= m.startRow && row <= m.endRow && col >= m.startCol && col <= m.endCol
    );
    
    if (merged) {
      return currentSheet.value.cells.get(getCellKey(merged.startRow, merged.startCol)) || null;
    }
    
    return currentSheet.value.cells.get(key) || null;
  }

  function getOrCreateCell(row: number, col: number): Cell {
    if (!currentSheet.value) {
      throw new Error('No active sheet');
    }
    
    const key = getCellKey(row, col);
    let cell = currentSheet.value.cells.get(key);
    
    if (!cell) {
      cell = {
        row,
        col,
        rawValue: null,
        displayValue: '',
        type: 'text',
        style: {}
      };
      currentSheet.value.cells.set(key, cell);
    }
    
    return cell;
  }

  function setCellValue(row: number, col: number, value: any, formula?: string) {
    if (!currentSheet.value) return;
    
    const oldCell = getCell(row, col);
    if (oldCell) {
      addToHistory('cell_value', {
        type: 'cell_value',
        row,
        col,
        oldValue: oldCell.rawValue,
        oldDisplayValue: oldCell.displayValue,
        oldType: oldCell.type,
        oldFormula: oldCell.formula
      });
    }
    
    const cell = getOrCreateCell(row, col);
    
    if (formula) {
      cell.formula = formula;
      cell.type = 'number';
      
      const result = evaluateFormula(
        formula,
        currentSheet.value,
        allSheetsMap.value,
        row,
        col,
        dependencyMap.value
      );
      
      cell.rawValue = result.value;
      cell.displayValue = formatCellValue(result.value, cell.type);
      
      const cellKey = `${currentSheet.value.name}!${getCellKey(row, col)}`;
      if (detectCircularReference(cellKey, dependencyMap.value)) {
        cell.displayValue = '#CIRCULAR!';
      }
    } else {
      cell.formula = undefined;
      cell.type = detectCellType(value);
      cell.rawValue = parseCellValue(String(value), cell.type);
      cell.displayValue = formatCellValue(cell.rawValue, cell.type);
    }
    
    recalculateDependentCells(row, col);
  }

  function recalculateDependentCells(row: number, col: number) {
    if (!currentSheet.value) return;
    
    const cellKey = `${currentSheet.value.name}!${getCellKey(row, col)}`;
    const dependents = getDependentCells(cellKey, dependencyMap.value);
    
    for (const depKey of dependents) {
      const [sheetName, coord] = depKey.split('!');
      const { row: depRow, col: depCol } = parseCellKey(coord);
      
      const sheet = allSheetsMap.value.get(sheetName);
      if (!sheet) continue;
      
      const cell = sheet.cells.get(getCellKey(depRow, depCol));
      if (!cell || !cell.formula) continue;
      
      const result = evaluateFormula(
        cell.formula,
        sheet,
        allSheetsMap.value,
        depRow,
        depCol,
        dependencyMap.value
      );
      
      cell.rawValue = result.value;
      cell.displayValue = formatCellValue(result.value, cell.type);
    }
  }

  function setCellStyle(row: number, col: number, style: Partial<CellStyle>) {
    if (!currentSheet.value) return;
    
    const cell = getOrCreateCell(row, col);
    const oldStyle = { ...cell.style };
    
    addToHistory('cell_style', {
      type: 'cell_style',
      row,
      col,
      oldStyle
    });
    
    cell.style = { ...cell.style, ...style };
  }

  function setRangeCellStyle(startRow: number, startCol: number, endRow: number, endCol: number, style: Partial<CellStyle>) {
    for (let row = startRow; row <= endRow; row++) {
      for (let col = startCol; col <= endCol; col++) {
        setCellStyle(row, col, style);
      }
    }
  }

  function mergeCells(startRow: number, startCol: number, endRow: number, endCol: number) {
    if (!currentSheet.value) return;
    if (startRow === endRow && startCol === endCol) return;
    
    const mergedCell: MergedCell = {
      startRow,
      startCol,
      endRow,
      endCol
    };
    
    addToHistory('merge', {
      type: 'merge',
      operation: 'add',
      mergedCell
    });
    
    currentSheet.value.mergedCells = currentSheet.value.mergedCells.filter(
      m => !(
        m.startRow <= endRow && m.endRow >= startRow &&
        m.startCol <= endCol && m.endCol >= startCol
      )
    );
    currentSheet.value.mergedCells.push(mergedCell);
  }

  function unmergeCells(startRow: number, startCol: number, endRow: number, endCol: number) {
    if (!currentSheet.value) return;
    
    const mergedCellsToRemove = currentSheet.value.mergedCells.filter(
      m => !(
        m.startRow > endRow || m.endRow < startRow ||
        m.startCol > endCol || m.endCol < startCol
      )
    );
    
    for (const mergedCell of mergedCellsToRemove) {
      addToHistory('merge', {
        type: 'merge',
        operation: 'remove',
        mergedCell
      });
    }
    
    currentSheet.value.mergedCells = currentSheet.value.mergedCells.filter(
      m => (
        m.startRow > endRow || m.endRow < startRow ||
        m.startCol > endCol || m.endCol < startCol
      )
    );
  }

  function insertRow(beforeRow: number) {
    if (!currentSheet.value) return;
    
    addToHistory('row_col', {
      type: 'insert_row',
      beforeRow
    });
    
    const newCells = new Map<string, Cell>();
    for (const [key, cell] of currentSheet.value.cells) {
      if (cell.row >= beforeRow) {
        const newKey = getCellKey(cell.row + 1, cell.col);
        newCells.set(newKey, { ...cell, row: cell.row + 1 });
      } else {
        newCells.set(key, cell);
      }
    }
    currentSheet.value.cells = newCells;
    
    const newMergedCells = currentSheet.value.mergedCells.map(m => {
      if (m.startRow >= beforeRow) {
        return { ...m, startRow: m.startRow + 1, endRow: m.endRow + 1 };
      } else if (m.endRow >= beforeRow) {
        return { ...m, endRow: m.endRow + 1 };
      }
      return m;
    });
    currentSheet.value.mergedCells = newMergedCells;
    
    currentSheet.value.rowCount++;
  }

  function deleteRow(row: number) {
    if (!currentSheet.value) return;
    if (currentSheet.value.rowCount <= 1) return;
    
    addToHistory('row_col', {
      type: 'delete_row',
      row
    });
    
    const newCells = new Map<string, Cell>();
    for (const [key, cell] of currentSheet.value.cells) {
      if (cell.row < row) {
        newCells.set(key, cell);
      } else if (cell.row > row) {
        const newKey = getCellKey(cell.row - 1, cell.col);
        newCells.set(newKey, { ...cell, row: cell.row - 1 });
      }
    }
    currentSheet.value.cells = newCells;
    
    currentSheet.value.mergedCells = currentSheet.value.mergedCells.filter(
      m => !(m.startRow <= row && m.endRow >= row)
    );
    currentSheet.value.mergedCells = currentSheet.value.mergedCells.map(m => {
      if (m.startRow > row) {
        return { ...m, startRow: m.startRow - 1, endRow: m.endRow - 1 };
      }
      return m;
    });
    
    currentSheet.value.rowCount--;
  }

  function insertColumn(beforeCol: number) {
    if (!currentSheet.value) return;
    
    addToHistory('row_col', {
      type: 'insert_col',
      beforeCol
    });
    
    const newCells = new Map<string, Cell>();
    for (const [key, cell] of currentSheet.value.cells) {
      if (cell.col >= beforeCol) {
        const newKey = getCellKey(cell.row, cell.col + 1);
        newCells.set(newKey, { ...cell, col: cell.col + 1 });
      } else {
        newCells.set(key, cell);
      }
    }
    currentSheet.value.cells = newCells;
    
    const newMergedCells = currentSheet.value.mergedCells.map(m => {
      if (m.startCol >= beforeCol) {
        return { ...m, startCol: m.startCol + 1, endCol: m.endCol + 1 };
      } else if (m.endCol >= beforeCol) {
        return { ...m, endCol: m.endCol + 1 };
      }
      return m;
    });
    currentSheet.value.mergedCells = newMergedCells;
    
    currentSheet.value.colCount++;
  }

  function deleteColumn(col: number) {
    if (!currentSheet.value) return;
    if (currentSheet.value.colCount <= 1) return;
    
    addToHistory('row_col', {
      type: 'delete_col',
      col
    });
    
    const newCells = new Map<string, Cell>();
    for (const [key, cell] of currentSheet.value.cells) {
      if (cell.col < col) {
        newCells.set(key, cell);
      } else if (cell.col > col) {
        const newKey = getCellKey(cell.row, cell.col - 1);
        newCells.set(newKey, { ...cell, col: cell.col - 1 });
      }
    }
    currentSheet.value.cells = newCells;
    
    currentSheet.value.mergedCells = currentSheet.value.mergedCells.filter(
      m => !(m.startCol <= col && m.endCol >= col)
    );
    currentSheet.value.mergedCells = currentSheet.value.mergedCells.map(m => {
      if (m.startCol > col) {
        return { ...m, startCol: m.startCol - 1, endCol: m.endCol - 1 };
      }
      return m;
    });
    
    currentSheet.value.colCount--;
  }

  function setRowHeight(row: number, height: number) {
    if (!currentSheet.value) return;
    currentSheet.value.rowHeights.set(row, Math.max(DEFAULT_ROW_HEIGHT, height));
  }

  function setColumnWidth(col: number, width: number) {
    if (!currentSheet.value) return;
    currentSheet.value.colWidths.set(col, Math.max(DEFAULT_COL_WIDTH, width));
  }

  function getRowHeight(row: number): number {
    if (!currentSheet.value) return DEFAULT_ROW_HEIGHT;
    return currentSheet.value.rowHeights.get(row) || DEFAULT_ROW_HEIGHT;
  }

  function getColumnWidth(col: number): number {
    if (!currentSheet.value) return DEFAULT_COL_WIDTH;
    return currentSheet.value.colWidths.get(col) || DEFAULT_COL_WIDTH;
  }

  function exportToCSV(): string {
    if (!currentSheet.value) return '';
    
    const rows: string[] = [];
    
    for (let row = 0; row < currentSheet.value.rowCount; row++) {
      const cols: string[] = [];
      for (let col = 0; col < currentSheet.value.colCount; col++) {
        const cell = getCell(row, col);
        if (cell) {
          let value = cell.displayValue;
          if (value.includes(',') || value.includes('"') || value.includes('\n')) {
            value = `"${value.replace(/"/g, '""')}"`;
          }
          cols.push(value);
        } else {
          cols.push('');
        }
      }
      rows.push(cols.join(','));
    }
    
    return rows.join('\n');
  }

  function addToHistory(type: HistoryItem['type'], data: any) {
    const historyItem: HistoryItem = {
      id: generateId(),
      type,
      data,
      timestamp: Date.now()
    };
    
    undoHistory.value.push(historyItem);
    if (undoHistory.value.length > MAX_HISTORY) {
      undoHistory.value.shift();
    }
    redoHistory.value = [];
  }

  function undo() {
    if (undoHistory.value.length === 0) return;
    
    const item = undoHistory.value.pop()!;
    redoHistory.value.push(item);
    
    executeHistoryItem(item, true);
  }

  function redo() {
    if (redoHistory.value.length === 0) return;
    
    const item = redoHistory.value.pop()!;
    undoHistory.value.push(item);
    
    executeHistoryItem(item, false);
  }

  function executeHistoryItem(item: HistoryItem, isUndo: boolean) {
    if (!currentWorkbook.value) return;
    
    const data = item.data;
    
    switch (item.type) {
      case 'cell_value':
        if (isUndo) {
          const cell = getOrCreateCell(data.row, data.col);
          cell.rawValue = data.oldValue;
          cell.displayValue = data.oldDisplayValue;
          cell.type = data.oldType;
          cell.formula = data.oldFormula;
        }
        break;
        
      case 'cell_style':
        if (isUndo) {
          const cell = getOrCreateCell(data.row, data.col);
          cell.style = data.oldStyle;
        }
        break;
        
      case 'sheet_operation':
        if (data.type === 'add_sheet' && isUndo) {
          const index = currentWorkbook.value.sheets.findIndex(s => s.id === data.sheet.id);
          if (index !== -1) {
            currentWorkbook.value.sheets.splice(index, 1);
          }
        } else if (data.type === 'delete_sheet' && isUndo) {
          currentWorkbook.value.sheets.splice(data.index, 0, data.sheet);
        } else if (data.type === 'rename_sheet') {
          const sheet = currentWorkbook.value.sheets.find(s => s.id === data.sheetId);
          if (sheet) {
            sheet.name = isUndo ? data.oldName : data.newName;
          }
        } else if (data.type === 'rename_workbook') {
          currentWorkbook.value.name = isUndo ? data.oldName : data.newName;
        }
        break;
        
      case 'merge':
        if (isUndo) {
          if (data.operation === 'add') {
            currentSheet.value?.mergedCells.pop();
          } else {
            currentSheet.value?.mergedCells.push(data.mergedCell);
          }
        } else {
          if (data.operation === 'add') {
            currentSheet.value?.mergedCells.push(data.mergedCell);
          } else {
            currentSheet.value?.mergedCells.pop();
          }
        }
        break;
        
      case 'row_col':
        if (data.type === 'insert_row' && isUndo) {
          deleteRow(data.beforeRow);
        } else if (data.type === 'delete_row' && isUndo) {
          insertRow(data.row);
        } else if (data.type === 'insert_col' && isUndo) {
          deleteColumn(data.beforeCol);
        } else if (data.type === 'delete_col' && isUndo) {
          insertColumn(data.col);
        }
        break;
    }
  }

  function startAutoSave() {
    stopAutoSave();
    autoSaveInterval.value = window.setInterval(() => {
      saveCurrentWorkbook();
    }, 30000);
  }

  function stopAutoSave() {
    if (autoSaveInterval.value) {
      clearInterval(autoSaveInterval.value);
      autoSaveInterval.value = null;
    }
  }

  return {
    workbooks,
    currentWorkbook,
    currentSheetId,
    currentSheet,
    allSheetsMap,
    undoHistory,
    redoHistory,
    
    loadAllWorkbooks,
    createNewWorkbook,
    openWorkbook,
    closeCurrentWorkbook,
    saveCurrentWorkbook,
    deleteWorkbookById,
    renameWorkbook,
    
    createSheet,
    renameSheet,
    deleteSheet,
    switchSheet,
    
    getCell,
    getOrCreateCell,
    setCellValue,
    setCellStyle,
    setRangeCellStyle,
    
    mergeCells,
    unmergeCells,
    
    insertRow,
    deleteRow,
    insertColumn,
    deleteColumn,
    
    setRowHeight,
    setColumnWidth,
    getRowHeight,
    getColumnWidth,
    
    exportToCSV,
    
    undo,
    redo
  };
});

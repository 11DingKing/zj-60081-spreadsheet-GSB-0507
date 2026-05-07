import { defineStore } from 'pinia';
import { ref, computed } from 'vue';
import type { Selection } from '@/types';
import { colIndexToLetter } from '@/utils/helpers';

export const useSelectionStore = defineStore('selection', () => {
  const currentSelection = ref<Selection>({
    startRow: 0,
    startCol: 0,
    endRow: 0,
    endCol: 0,
    isMulti: false,
    disjointSelections: []
  });
  
  const editingCell = ref<{ row: number; col: number } | null>(null);
  const formulaBarFocused = ref(false);

  const selectionRange = computed(() => {
    const sel = currentSelection.value;
    const minRow = Math.min(sel.startRow, sel.endRow);
    const maxRow = Math.max(sel.startRow, sel.endRow);
    const minCol = Math.min(sel.startCol, sel.endCol);
    const maxCol = Math.max(sel.startCol, sel.endCol);
    
    return {
      minRow,
      maxRow,
      minCol,
      maxCol,
      rowCount: maxRow - minRow + 1,
      colCount: maxCol - minCol + 1
    };
  });

  const selectionLabel = computed(() => {
    const range = selectionRange.value;
    if (range.rowCount === 1 && range.colCount === 1) {
      return `${colIndexToLetter(range.minCol)}${range.minRow + 1}`;
    }
    return `${colIndexToLetter(range.minCol)}${range.minRow + 1}:${colIndexToLetter(range.maxCol)}${range.maxRow + 1}`;
  });

  function isCellSelected(row: number, col: number): boolean {
    const sel = currentSelection.value;
    const range = selectionRange.value;
    
    if (sel.isMulti && sel.disjointSelections) {
      for (const ds of sel.disjointSelections) {
        const minR = Math.min(ds.startRow, ds.endRow);
        const maxR = Math.max(ds.startRow, ds.endRow);
        const minC = Math.min(ds.startCol, ds.endCol);
        const maxC = Math.max(ds.startCol, ds.endCol);
        
        if (row >= minR && row <= maxR && col >= minC && col <= maxC) {
          return true;
        }
      }
    }
    
    return row >= range.minRow && row <= range.maxRow && col >= range.minCol && col <= range.maxCol;
  }

  function isActiveCell(row: number, col: number): boolean {
    const sel = currentSelection.value;
    return row === sel.startRow && col === sel.startCol;
  }

  function selectCell(row: number, col: number, event?: MouseEvent) {
    if (event?.shiftKey) {
      currentSelection.value = {
        ...currentSelection.value,
        endRow: row,
        endCol: col,
        isMulti: true
      };
    } else if (event?.ctrlKey || event?.metaKey) {
      const existingRange = {
        startRow: currentSelection.value.startRow,
        startCol: currentSelection.value.startCol,
        endRow: currentSelection.value.endRow,
        endCol: currentSelection.value.endCol
      };
      
      currentSelection.value = {
        startRow: row,
        startCol: col,
        endRow: row,
        endCol: col,
        isMulti: true,
        disjointSelections: [
          ...(currentSelection.value.disjointSelections || []),
          existingRange
        ]
      };
    } else {
      currentSelection.value = {
        startRow: row,
        startCol: col,
        endRow: row,
        endCol: col,
        isMulti: false,
        disjointSelections: []
      };
    }
  }

  function extendSelection(row: number, col: number) {
    currentSelection.value = {
      ...currentSelection.value,
      endRow: row,
      endCol: col,
      isMulti: true
    };
  }

  function clearSelection() {
    currentSelection.value = {
      startRow: 0,
      startCol: 0,
      endRow: 0,
      endCol: 0,
      isMulti: false,
      disjointSelections: []
    };
  }

  function setEditingCell(row: number, col: number) {
    editingCell.value = { row, col };
  }

  function clearEditingCell() {
    editingCell.value = null;
  }

  function moveSelection(direction: 'up' | 'down' | 'left' | 'right') {
    const sel = currentSelection.value;
    let newRow = sel.startRow;
    let newCol = sel.startCol;
    
    switch (direction) {
      case 'up':
        newRow = Math.max(0, sel.startRow - 1);
        break;
      case 'down':
        newRow = sel.startRow + 1;
        break;
      case 'left':
        newCol = Math.max(0, sel.startCol - 1);
        break;
      case 'right':
        newCol = sel.startCol + 1;
        break;
    }
    
    currentSelection.value = {
      startRow: newRow,
      startCol: newCol,
      endRow: newRow,
      endCol: newCol,
      isMulti: false,
      disjointSelections: []
    };
  }

  function selectAll() {
    currentSelection.value = {
      startRow: 0,
      startCol: 0,
      endRow: 9999,
      endCol: 9999,
      isMulti: true,
      disjointSelections: []
    };
  }

  return {
    currentSelection,
    selectionRange,
    selectionLabel,
    editingCell,
    formulaBarFocused,
    
    isCellSelected,
    isActiveCell,
    selectCell,
    extendSelection,
    clearSelection,
    setEditingCell,
    clearEditingCell,
    moveSelection,
    selectAll
  };
});

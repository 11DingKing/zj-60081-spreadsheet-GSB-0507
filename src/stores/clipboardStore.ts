import { defineStore } from 'pinia';
import { ref } from 'vue';
import type { Cell } from '@/types';

interface ClipboardData {
  cells: Map<string, Cell>;
  minRow: number;
  maxRow: number;
  minCol: number;
  maxCol: number;
}

export const useClipboardStore = defineStore('clipboard', () => {
  const clipboardData = ref<ClipboardData | null>(null);

  function copy(cells: Map<string, Cell>, minRow: number, maxRow: number, minCol: number, maxCol: number) {
    clipboardData.value = {
      cells: new Map(cells),
      minRow,
      maxRow,
      minCol,
      maxCol
    };
    
    const textData = convertToText(cells, minRow, maxRow, minCol, maxCol);
    navigator.clipboard.writeText(textData).catch(() => {});
  }

  function convertToText(cells: Map<string, Cell>, minRow: number, maxRow: number, minCol: number, maxCol: number): string {
    const lines: string[] = [];
    
    for (let row = minRow; row <= maxRow; row++) {
      const cols: string[] = [];
      for (let col = minCol; col <= maxCol; col++) {
        const key = `${row},${col}`;
        const cell = cells.get(key);
        cols.push(cell?.displayValue || '');
      }
      lines.push(cols.join('\t'));
    }
    
    return lines.join('\n');
  }

  function getPasteData(targetRow: number, targetCol: number): { row: number; col: number; cell: Cell }[] {
    if (!clipboardData.value) return [];
    
    const { cells, minRow, maxRow, minCol, maxCol } = clipboardData.value;
    const result: { row: number; col: number; cell: Cell }[] = [];
    
    for (let row = minRow; row <= maxRow; row++) {
      for (let col = minCol; col <= maxCol; col++) {
        const key = `${row},${col}`;
        const cell = cells.get(key);
        if (cell) {
          const newRow = targetRow + (row - minRow);
          const newCol = targetCol + (col - minCol);
          
          let newFormula = cell.formula;
          if (newFormula) {
            newFormula = adjustFormulaForPaste(newFormula, row - minRow, col - minCol);
          }
          
          result.push({
            row: newRow,
            col: newCol,
            cell: {
              ...cell,
              row: newRow,
              col: newCol,
              formula: newFormula
            }
          });
        }
      }
    }
    
    return result;
  }

  function adjustFormulaForPaste(formula: string, rowOffset: number, colOffset: number): string {
    return formula.replace(/([A-Za-z]+)(\d+)/g, (match, colLetter, rowNum) => {
      const colIndex = colLetterToIndex(colLetter) + colOffset;
      const newRowNum = parseInt(rowNum) + rowOffset;
      
      if (colIndex < 0 || newRowNum < 1) {
        return match;
      }
      
      return colIndexToLetter(colIndex) + newRowNum;
    });
  }

  function colIndexToLetter(col: number): string {
    let result = '';
    col++;
    
    while (col > 0) {
      const remainder = (col - 1) % 26;
      result = String.fromCharCode(65 + remainder) + result;
      col = Math.floor((col - 1) / 26);
    }
    
    return result;
  }

  function colLetterToIndex(letter: string): number {
    let result = 0;
    const upperLetter = letter.toUpperCase();
    
    for (let i = 0; i < upperLetter.length; i++) {
      result = result * 26 + (upperLetter.charCodeAt(i) - 64);
    }
    
    return result - 1;
  }

  function clear() {
    clipboardData.value = null;
  }

  return {
    clipboardData,
    copy,
    getPasteData,
    clear
  };
});

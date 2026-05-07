import type { CellType } from '@/types';

export function generateId(): string {
  return Math.random().toString(36).substring(2, 15) + 
         Math.random().toString(36).substring(2, 15);
}

export function getCellKey(row: number, col: number): string {
  return `${row},${col}`;
}

export function parseCellKey(key: string): { row: number; col: number } {
  const [row, col] = key.split(',').map(Number);
  return { row, col };
}

export function colIndexToLetter(col: number): string {
  let result = '';
  col++;
  
  while (col > 0) {
    const remainder = (col - 1) % 26;
    result = String.fromCharCode(65 + remainder) + result;
    col = Math.floor((col - 1) / 26);
  }
  
  return result;
}

export function colLetterToIndex(letter: string): number {
  let result = 0;
  const upperLetter = letter.toUpperCase();
  
  for (let i = 0; i < upperLetter.length; i++) {
    result = result * 26 + (upperLetter.charCodeAt(i) - 64);
  }
  
  return result - 1;
}

export function detectCellType(value: any): CellType {
  if (value === null || value === undefined || value === '') {
    return 'text';
  }
  
  if (typeof value === 'number') {
    return 'number';
  }
  
  if (value instanceof Date) {
    return 'date';
  }
  
  const strValue = String(value).trim();
  
  if (!isNaN(Number(strValue)) && strValue !== '') {
    return 'number';
  }
  
  const datePattern = /^\d{4}[-/]\d{1,2}[-/]\d{1,2}$/;
  if (datePattern.test(strValue)) {
    return 'date';
  }
  
  const datePattern2 = /^\d{1,2}[-/]\d{1,2}[-/]\d{4}$/;
  if (datePattern2.test(strValue)) {
    return 'date';
  }
  
  return 'text';
}

export function parseCellValue(value: string, type: CellType): any {
  if (value === '' || value === null || value === undefined) {
    return null;
  }
  
  switch (type) {
    case 'number':
      const num = Number(value);
      return isNaN(num) ? value : num;
    case 'date':
      try {
        const date = new Date(value);
        return isNaN(date.getTime()) ? value : date;
      } catch {
        return value;
      }
    default:
      return value;
  }
}

export function formatCellValue(value: any, type: CellType): string {
  if (value === null || value === undefined) {
    return '';
  }
  
  switch (type) {
    case 'date':
      if (value instanceof Date) {
        return value.toLocaleDateString('zh-CN');
      }
      return String(value);
    case 'number':
      if (typeof value === 'number') {
        return String(value);
      }
      return String(value);
    default:
      return String(value);
  }
}

export function clone<T>(obj: T): T {
  return JSON.parse(JSON.stringify(obj));
}

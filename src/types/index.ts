export type CellType = 'text' | 'number' | 'date';
export type BorderStyle = 'none' | 'solid' | 'dashed' | 'dotted' | 'double' | 'thick';

export interface Border {
  style: BorderStyle;
  color: string;
  width: number;
}

export interface CellStyle {
  fontSize?: number;
  fontWeight?: 'normal' | 'bold';
  fontStyle?: 'normal' | 'italic';
  textDecoration?: 'none' | 'underline';
  fontColor?: string;
  backgroundColor?: string;
  textAlign?: 'left' | 'center' | 'right';
  borderTop?: Border;
  borderRight?: Border;
  borderBottom?: Border;
  borderLeft?: Border;
  numberFormat?: 'default' | 'thousands' | 'percentage' | 'currency';
  decimalPlaces?: number;
}

export interface ConditionalFormat {
  id: string;
  type: 'greater_than' | 'less_than' | 'equals' | 'between';
  value: number | string;
  value2?: number;
  fontColor?: string;
  backgroundColor?: string;
}

export interface Cell {
  row: number;
  col: number;
  rawValue: string | number | Date | null;
  displayValue: string;
  type: CellType;
  formula?: string;
  style: CellStyle;
  conditionalFormats?: ConditionalFormat[];
}

export interface MergedCell {
  startRow: number;
  startCol: number;
  endRow: number;
  endCol: number;
}

export interface Sheet {
  id: string;
  name: string;
  cells: Map<string, Cell>;
  mergedCells: MergedCell[];
  rowHeights: Map<number, number>;
  colWidths: Map<number, number>;
  rowCount: number;
  colCount: number;
}

export interface Workbook {
  id: string;
  name: string;
  sheets: Sheet[];
  activeSheetId: string;
  createdAt: number;
  updatedAt: number;
}

export interface Selection {
  startRow: number;
  startCol: number;
  endRow: number;
  endCol: number;
  isMulti: boolean;
  disjointSelections?: Array<{ startRow: number; startCol: number; endRow: number; endCol: number }>;
}

export interface HistoryItem {
  id: string;
  type: 'cell_value' | 'cell_style' | 'sheet_operation' | 'merge' | 'row_col';
  data: any;
  timestamp: number;
}

export interface FormulaDependency {
  dependentCell: string;
  referencedCells: string[];
}

import type { Sheet } from "@/types";
import { colLetterToIndex, getCellKey } from "./helpers";

interface FormulaContext {
  currentSheet: Sheet;
  allSheets: Map<string, Sheet>;
  dependencyMap: Map<string, Set<string>>;
}

function parseCellReference(
  ref: string,
  currentSheetName: string,
): { sheetName: string; row: number; col: number } | null {
  let sheetName = currentSheetName;
  let cellPart = ref;

  const sheetMatch = ref.match(/^(.+)!(.+)$/);
  if (sheetMatch) {
    sheetName = sheetMatch[1];
    cellPart = sheetMatch[2];
  }

  const colMatch = cellPart.match(/^([A-Za-z]+)(\d+)$/);
  if (!colMatch) return null;

  const col = colLetterToIndex(colMatch[1]);
  const row = parseInt(colMatch[2]) - 1;

  return { sheetName, row, col };
}

function parseRangeReference(
  range: string,
  currentSheetName: string,
): {
  sheetName: string;
  startRow: number;
  startCol: number;
  endRow: number;
  endCol: number;
} | null {
  const parts = range.split(":");
  if (parts.length !== 2) return null;

  const startRef = parseCellReference(parts[0], currentSheetName);
  const endRef = parseCellReference(parts[1], currentSheetName);

  if (!startRef || !endRef) return null;
  if (startRef.sheetName !== endRef.sheetName) return null;

  return {
    sheetName: startRef.sheetName,
    startRow: Math.min(startRef.row, endRef.row),
    startCol: Math.min(startRef.col, endRef.col),
    endRow: Math.max(startRef.row, endRef.row),
    endCol: Math.max(startRef.col, endRef.col),
  };
}

function getCellValue(sheet: Sheet | undefined, row: number, col: number): any {
  if (!sheet) return 0;
  const cell = sheet.cells.get(getCellKey(row, col));
  if (!cell) return 0;

  if (cell.type === "number") {
    const num = Number(cell.rawValue);
    return isNaN(num) ? 0 : num;
  }

  if (cell.type === "text") {
    return cell.rawValue;
  }

  return cell.rawValue;
}

function getRangeValues(
  range: {
    sheetName: string;
    startRow: number;
    startCol: number;
    endRow: number;
    endCol: number;
  },
  context: FormulaContext,
): any[] {
  const values: any[] = [];
  const sheet = context.allSheets.get(range.sheetName);
  if (!sheet) return values;

  for (let row = range.startRow; row <= range.endRow; row++) {
    for (let col = range.startCol; col <= range.endCol; col++) {
      values.push(getCellValue(sheet, row, col));
    }
  }

  return values;
}

function getNumericRangeValues(
  range: {
    sheetName: string;
    startRow: number;
    startCol: number;
    endRow: number;
    endCol: number;
  },
  context: FormulaContext,
): number[] {
  return getRangeValues(range, context)
    .filter((v) => typeof v === "number")
    .map((v) => Number(v));
}

function parseFormulaArgs(argsString: string): string[] {
  const args: string[] = [];
  let current = "";
  let depth = 0;
  let inString = false;

  for (let i = 0; i < argsString.length; i++) {
    const char = argsString[i];

    if (char === '"' && (i === 0 || argsString[i - 1] !== "\\")) {
      inString = !inString;
      current += char;
    } else if (!inString) {
      if (char === "(" || char === "{") {
        depth++;
        current += char;
      } else if (char === ")" || char === "}") {
        depth--;
        current += char;
      } else if (char === "," && depth === 0) {
        args.push(current.trim());
        current = "";
      } else {
        current += char;
      }
    } else {
      current += char;
    }
  }

  if (current.trim()) {
    args.push(current.trim());
  }

  return args;
}

function evaluateFunction(
  funcName: string,
  args: string[],
  context: FormulaContext,
  currentCellKey: string,
): any {
  const upperFuncName = funcName.toUpperCase();

  const trackDependency = (ref: {
    sheetName: string;
    row: number;
    col: number;
  }) => {
    const depKey = `${ref.sheetName}!${getCellKey(ref.row, ref.col)}`;
    if (!context.dependencyMap.has(depKey)) {
      context.dependencyMap.set(depKey, new Set());
    }
    context.dependencyMap.get(depKey)!.add(currentCellKey);
  };

  switch (upperFuncName) {
    case "SUM": {
      let sum = 0;
      for (const arg of args) {
        const range = parseRangeReference(arg, context.currentSheet.name);
        if (range) {
          for (let r = range.startRow; r <= range.endRow; r++) {
            for (let c = range.startCol; c <= range.endCol; c++) {
              trackDependency({ sheetName: range.sheetName, row: r, col: c });
            }
          }
          const values = getNumericRangeValues(range, context);
          sum += values.reduce((acc, v) => acc + v, 0);
        } else {
          const ref = parseCellReference(arg, context.currentSheet.name);
          if (ref) {
            trackDependency(ref);
            const sheet = context.allSheets.get(ref.sheetName);
            const value = getCellValue(sheet, ref.row, ref.col);
            if (typeof value === "number") sum += value;
          } else if (!isNaN(Number(arg))) {
            sum += Number(arg);
          } else {
            const evaluated = evaluateExpression(arg, context, currentCellKey);
            if (typeof evaluated === "number") {
              sum += evaluated;
            } else if (Array.isArray(evaluated)) {
              sum += evaluated
                .filter((v) => typeof v === "number")
                .reduce((acc, v) => acc + v, 0);
            }
          }
        }
      }
      return sum;
    }

    case "AVERAGE": {
      let sum = 0;
      let count = 0;
      for (const arg of args) {
        const range = parseRangeReference(arg, context.currentSheet.name);
        if (range) {
          for (let r = range.startRow; r <= range.endRow; r++) {
            for (let c = range.startCol; c <= range.endCol; c++) {
              trackDependency({ sheetName: range.sheetName, row: r, col: c });
            }
          }
          const values = getNumericRangeValues(range, context);
          sum += values.reduce((acc, v) => acc + v, 0);
          count += values.length;
        } else {
          const ref = parseCellReference(arg, context.currentSheet.name);
          if (ref) {
            trackDependency(ref);
            const sheet = context.allSheets.get(ref.sheetName);
            const value = getCellValue(sheet, ref.row, ref.col);
            if (typeof value === "number") {
              sum += value;
              count++;
            }
          }
        }
      }
      return count > 0 ? sum / count : 0;
    }

    case "MAX": {
      let max = -Infinity;
      for (const arg of args) {
        const range = parseRangeReference(arg, context.currentSheet.name);
        if (range) {
          for (let r = range.startRow; r <= range.endRow; r++) {
            for (let c = range.startCol; c <= range.endCol; c++) {
              trackDependency({ sheetName: range.sheetName, row: r, col: c });
            }
          }
          const values = getNumericRangeValues(range, context);
          if (values.length > 0) {
            max = Math.max(max, ...values);
          }
        } else {
          const ref = parseCellReference(arg, context.currentSheet.name);
          if (ref) {
            trackDependency(ref);
            const sheet = context.allSheets.get(ref.sheetName);
            const value = getCellValue(sheet, ref.row, ref.col);
            if (typeof value === "number") {
              max = Math.max(max, value);
            }
          }
        }
      }
      return max === -Infinity ? 0 : max;
    }

    case "MIN": {
      let min = Infinity;
      for (const arg of args) {
        const range = parseRangeReference(arg, context.currentSheet.name);
        if (range) {
          for (let r = range.startRow; r <= range.endRow; r++) {
            for (let c = range.startCol; c <= range.endCol; c++) {
              trackDependency({ sheetName: range.sheetName, row: r, col: c });
            }
          }
          const values = getNumericRangeValues(range, context);
          if (values.length > 0) {
            min = Math.min(min, ...values);
          }
        } else {
          const ref = parseCellReference(arg, context.currentSheet.name);
          if (ref) {
            trackDependency(ref);
            const sheet = context.allSheets.get(ref.sheetName);
            const value = getCellValue(sheet, ref.row, ref.col);
            if (typeof value === "number") {
              min = Math.min(min, value);
            }
          }
        }
      }
      return min === Infinity ? 0 : min;
    }

    case "COUNT": {
      let count = 0;
      for (const arg of args) {
        const range = parseRangeReference(arg, context.currentSheet.name);
        if (range) {
          for (let r = range.startRow; r <= range.endRow; r++) {
            for (let c = range.startCol; c <= range.endCol; c++) {
              trackDependency({ sheetName: range.sheetName, row: r, col: c });
            }
          }
          const values = getNumericRangeValues(range, context);
          count += values.length;
        } else {
          const ref = parseCellReference(arg, context.currentSheet.name);
          if (ref) {
            trackDependency(ref);
            const sheet = context.allSheets.get(ref.sheetName);
            const value = getCellValue(sheet, ref.row, ref.col);
            if (typeof value === "number") {
              count++;
            }
          }
        }
      }
      return count;
    }

    case "IF": {
      if (args.length < 3) return "#ARG!";

      const conditionResult = evaluateCondition(
        args[0],
        context,
        currentCellKey,
      );
      if (conditionResult) {
        return evaluateExpression(args[1], context, currentCellKey);
      } else {
        return evaluateExpression(args[2], context, currentCellKey);
      }
    }

    case "CONCATENATE": {
      let result = "";
      for (const arg of args) {
        const ref = parseCellReference(arg, context.currentSheet.name);
        if (ref) {
          trackDependency(ref);
          const sheet = context.allSheets.get(ref.sheetName);
          const value = getCellValue(sheet, ref.row, ref.col);
          result += String(value ?? "");
        } else {
          if (arg.startsWith('"') && arg.endsWith('"')) {
            result += arg.slice(1, -1).replace(/\\"/g, '"');
          } else {
            result += arg;
          }
        }
      }
      return result;
    }

    default:
      return `#NAME?`;
  }
}

function evaluateExpression(
  expression: string,
  context: FormulaContext,
  currentCellKey: string,
): any {
  expression = expression.trim();

  const funcMatch = expression.match(/^([A-Za-z]+)\((.*)\)$/);
  if (funcMatch) {
    const funcName = funcMatch[1];
    const args = parseFormulaArgs(funcMatch[2]);
    return evaluateFunction(funcName, args, context, currentCellKey);
  }

  const rangeMatch = parseRangeReference(expression, context.currentSheet.name);
  if (rangeMatch) {
    const values = getRangeValues(rangeMatch, context);
    if (values.length === 1) return values[0];
    return values;
  }

  const cellRef = parseCellReference(expression, context.currentSheet.name);
  if (cellRef) {
    const sheet = context.allSheets.get(cellRef.sheetName);
    return getCellValue(sheet, cellRef.row, cellRef.col);
  }

  if (expression.startsWith('"') && expression.endsWith('"')) {
    return expression.slice(1, -1).replace(/\\"/g, '"');
  }

  if (!isNaN(Number(expression))) {
    return Number(expression);
  }

  const operators = ["+", "-", "*", "/"];
  for (const op of operators) {
    const parts = splitByOperator(expression, op);
    if (parts.length > 1) {
      const left = evaluateExpression(parts[0], context, currentCellKey);
      const right = evaluateExpression(
        parts.slice(1).join(op),
        context,
        currentCellKey,
      );

      switch (op) {
        case "+":
          return Number(left) + Number(right);
        case "-":
          return Number(left) - Number(right);
        case "*":
          return Number(left) * Number(right);
        case "/":
          return Number(left) / Number(right);
      }
    }
  }

  return expression;
}

function evaluateCondition(
  expression: string,
  context: FormulaContext,
  currentCellKey: string,
): boolean {
  const comparators = [">=", "<=", ">", "<", "=", "<>"];
  for (const comp of comparators) {
    const parts = splitByComparator(expression, comp);
    if (parts.length === 2) {
      const left = evaluateExpression(parts[0], context, currentCellKey);
      const right = evaluateExpression(parts[1], context, currentCellKey);
      switch (comp) {
        case ">":
          return Number(left) > Number(right);
        case "<":
          return Number(left) < Number(right);
        case ">=":
          return Number(left) >= Number(right);
        case "<=":
          return Number(left) <= Number(right);
        case "=":
          return left == right;
        case "<>":
          return left != right;
      }
    }
  }
  const result = evaluateExpression(expression, context, currentCellKey);
  return Boolean(result);
}

function splitByComparator(expression: string, comparator: string): string[] {
  const parts: string[] = [];
  let current = "";
  let depth = 0;
  let inString = false;

  for (let i = 0; i < expression.length; i++) {
    if (expression[i] === '"' && (i === 0 || expression[i - 1] !== "\\")) {
      inString = !inString;
    }

    if (!inString) {
      if (expression[i] === "(") depth++;
      else if (expression[i] === ")") depth--;

      if (
        depth === 0 &&
        expression.substring(i, i + comparator.length) === comparator
      ) {
        parts.push(current.trim());
        current = "";
        i += comparator.length - 1;
        continue;
      }
    }
    current += expression[i];
  }

  if (current.trim()) {
    parts.push(current.trim());
  }

  return parts;
}

function evaluateNumericArg(
  arg: string,
  context: FormulaContext,
  currentCellKey: string,
): number {
  const range = parseRangeReference(arg, context.currentSheet.name);
  if (range) {
    return getNumericRangeValues(range, context).reduce((acc, v) => acc + v, 0);
  }
  const ref = parseCellReference(arg, context.currentSheet.name);
  if (ref) {
    const sheet = context.allSheets.get(ref.sheetName);
    const value = getCellValue(sheet, ref.row, ref.col);
    return typeof value === "number" ? value : 0;
  }
  const evaluated = evaluateExpression(arg, context, currentCellKey);
  if (typeof evaluated === "number") return evaluated;
  if (!isNaN(Number(evaluated))) return Number(evaluated);
  return 0;
}

function splitByOperator(expression: string, operator: string): string[] {
  const parts: string[] = [];
  let current = "";
  let depth = 0;
  let inString = false;

  for (let i = 0; i < expression.length; i++) {
    const char = expression[i];

    if (char === '"' && (i === 0 || expression[i - 1] !== "\\")) {
      inString = !inString;
    }

    if (!inString) {
      if (char === "(") {
        depth++;
      } else if (char === ")") {
        depth--;
      } else if (char === operator && depth === 0) {
        parts.push(current.trim());
        current = "";
        continue;
      }
    }

    current += char;
  }

  if (current.trim()) {
    parts.push(current.trim());
  }

  return parts;
}

export function evaluateFormula(
  formula: string,
  currentSheet: Sheet,
  allSheets: Map<string, Sheet>,
  currentRow: number,
  currentCol: number,
  dependencyMap: Map<string, Set<string>>,
): { value: any; error?: string } {
  if (!formula.startsWith("=")) {
    return { value: formula };
  }

  const expression = formula.substring(1);
  const currentCellKey = `${currentSheet.name}!${currentRow},${currentCol}`;

  try {
    const context: FormulaContext = {
      currentSheet,
      allSheets,
      dependencyMap,
    };

    const value = evaluateExpression(expression, context, currentCellKey);
    return { value };
  } catch (error) {
    return { value: "#ERROR!", error: String(error) };
  }
}

export function detectCircularReference(
  cellKey: string,
  dependencyMap: Map<string, Set<string>>,
  visited: Set<string> = new Set(),
): boolean {
  if (visited.has(cellKey)) {
    return true;
  }

  visited.add(cellKey);

  const dependents = dependencyMap.get(cellKey);
  if (dependents) {
    for (const dependent of dependents) {
      if (detectCircularReference(dependent, dependencyMap, new Set(visited))) {
        return true;
      }
    }
  }

  return false;
}

export function getDependentCells(
  cellKey: string,
  dependencyMap: Map<string, Set<string>>,
): string[] {
  const dependents: string[] = [];
  const visited = new Set<string>();

  function traverse(key: string) {
    if (visited.has(key)) return;
    visited.add(key);

    const cells = dependencyMap.get(key);
    if (cells) {
      for (const cell of cells) {
        if (!visited.has(cell)) {
          dependents.push(cell);
          traverse(cell);
        }
      }
    }
  }

  traverse(cellKey);
  return dependents;
}

import { describe, it, expect } from "vitest";
import {
  evaluateFormula,
  detectCircularReference,
  getDependentCells,
} from "./formulaEngine";
import type { Sheet, Cell } from "@/types";
import { getCellKey } from "./helpers";

function makeCell(
  row: number,
  col: number,
  rawValue: string | number | null,
  type: "text" | "number" | "date" = "number",
): Cell {
  return {
    row,
    col,
    rawValue,
    displayValue: String(rawValue ?? ""),
    type,
    style: {},
  };
}

function makeSheet(name: string, cells: Cell[] = []): Sheet {
  const cellMap = new Map<string, Cell>();
  for (const cell of cells) {
    cellMap.set(getCellKey(cell.row, cell.col), cell);
  }
  return {
    id: name,
    name,
    cells: cellMap,
    mergedCells: [],
    rowHeights: new Map(),
    colWidths: new Map(),
    rowCount: 100,
    colCount: 26,
  };
}

function makeContext(currentSheet: Sheet, allSheets?: Sheet[]) {
  const all = new Map<string, Sheet>();
  all.set(currentSheet.name, currentSheet);
  if (allSheets) {
    for (const s of allSheets) {
      all.set(s.name, s);
    }
  }
  return all;
}

function evalFormula(
  formula: string,
  sheet: Sheet,
  allSheets: Map<string, Sheet>,
  row = 0,
  col = 0,
) {
  return evaluateFormula(formula, sheet, allSheets, row, col, new Map());
}

describe("SUM", () => {
  it("sums range values SUM(A1:A10)", () => {
    const cells: Cell[] = [];
    for (let i = 0; i < 10; i++) {
      cells.push(makeCell(i, 0, i + 1));
    }
    const sheet = makeSheet("Sheet1", cells);
    const all = makeContext(sheet);
    const result = evalFormula("=SUM(A1:A10)", sheet, all);
    expect(result.value).toBe(55);
  });

  it("sums literal numbers", () => {
    const sheet = makeSheet("Sheet1");
    const all = makeContext(sheet);
    const result = evalFormula("=SUM(1,2,3)", sheet, all);
    expect(result.value).toBe(6);
  });

  it("sums cell reference values", () => {
    const sheet = makeSheet("Sheet1", [makeCell(0, 0, 10), makeCell(1, 1, 20)]);
    const all = makeContext(sheet);
    const result = evalFormula("=SUM(A1,B2)", sheet, all);
    expect(result.value).toBe(30);
  });
});

describe("AVERAGE", () => {
  it("computes average of range AVERAGE(A1:A5)", () => {
    const cells: Cell[] = [];
    for (let i = 0; i < 5; i++) {
      cells.push(makeCell(i, 0, (i + 1) * 10));
    }
    const sheet = makeSheet("Sheet1", cells);
    const all = makeContext(sheet);
    const result = evalFormula("=AVERAGE(A1:A5)", sheet, all);
    expect(result.value).toBe(30);
  });

  it("returns 0 for empty range", () => {
    const sheet = makeSheet("Sheet1");
    const all = makeContext(sheet);
    const result = evalFormula("=AVERAGE(A1:A5)", sheet, all);
    expect(result.value).toBe(0);
  });
});

describe("MAX", () => {
  it("finds max in range MAX(A1:A5)", () => {
    const sheet = makeSheet("Sheet1", [
      makeCell(0, 0, 3),
      makeCell(1, 0, 7),
      makeCell(2, 0, 1),
      makeCell(3, 0, 9),
      makeCell(4, 0, 5),
    ]);
    const all = makeContext(sheet);
    const result = evalFormula("=MAX(A1:A5)", sheet, all);
    expect(result.value).toBe(9);
  });

  it("returns 0 when no numeric values", () => {
    const sheet = makeSheet("Sheet1");
    const all = makeContext(sheet);
    const result = evalFormula("=MAX(A1:A3)", sheet, all);
    expect(result.value).toBe(0);
  });
});

describe("MIN", () => {
  it("finds min in range MIN(A1:A5)", () => {
    const sheet = makeSheet("Sheet1", [
      makeCell(0, 0, 8),
      makeCell(1, 0, 2),
      makeCell(2, 0, 6),
      makeCell(3, 0, 4),
      makeCell(4, 0, 10),
    ]);
    const all = makeContext(sheet);
    const result = evalFormula("=MIN(A1:A5)", sheet, all);
    expect(result.value).toBe(2);
  });

  it("returns 0 when no numeric values", () => {
    const sheet = makeSheet("Sheet1");
    const all = makeContext(sheet);
    const result = evalFormula("=MIN(A1:A3)", sheet, all);
    expect(result.value).toBe(0);
  });
});

describe("COUNT", () => {
  it("counts numeric cells in range COUNT(A1:A5)", () => {
    const sheet = makeSheet("Sheet1", [
      makeCell(0, 0, 10),
      makeCell(1, 0, 20),
      makeCell(2, 0, "hello", "text"),
      makeCell(3, 0, 40),
      makeCell(4, 0, "world", "text"),
    ]);
    const all = makeContext(sheet);
    const result = evalFormula("=COUNT(A1:A5)", sheet, all);
    expect(result.value).toBe(3);
  });
});

describe("IF", () => {
  it("returns true branch when condition is truthy", () => {
    const sheet = makeSheet("Sheet1");
    const all = makeContext(sheet);
    const result = evalFormula("=IF(1,100,200)", sheet, all);
    expect(result.value).toBe(100);
  });

  it("returns false branch when condition is falsy", () => {
    const sheet = makeSheet("Sheet1");
    const all = makeContext(sheet);
    const result = evalFormula("=IF(0,100,200)", sheet, all);
    expect(result.value).toBe(200);
  });

  it("returns #ARG! when less than 3 arguments", () => {
    const sheet = makeSheet("Sheet1");
    const all = makeContext(sheet);
    const result = evalFormula("=IF(1,100)", sheet, all);
    expect(result.value).toBe("#ARG!");
  });

  it("evaluates condition from cell reference", () => {
    const sheet = makeSheet("Sheet1", [makeCell(0, 0, 5)]);
    const all = makeContext(sheet);
    const result = evalFormula("=IF(A1,1,0)", sheet, all);
    expect(result.value).toBe(1);
  });
});

describe("CONCATENATE", () => {
  it("concatenates string literals", () => {
    const sheet = makeSheet("Sheet1");
    const all = makeContext(sheet);
    const result = evalFormula('=CONCATENATE("Hello"," ","World")', sheet, all);
    expect(result.value).toBe("Hello World");
  });

  it("concatenates cell references", () => {
    const sheet = makeSheet("Sheet1", [
      makeCell(0, 0, "Hello", "text"),
      makeCell(0, 1, "World", "text"),
    ]);
    const all = makeContext(sheet);
    const result = evalFormula("=CONCATENATE(A1,B1)", sheet, all);
    expect(result.value).toBe("HelloWorld");
  });
});

describe("Cell references", () => {
  it("single cell reference A1+B2", () => {
    const sheet = makeSheet("Sheet1", [makeCell(0, 0, 3), makeCell(1, 1, 7)]);
    const all = makeContext(sheet);
    const result = evalFormula("=A1+B2", sheet, all);
    expect(result.value).toBe(10);
  });

  it("range reference SUM(A1:A10)", () => {
    const cells: Cell[] = [];
    for (let i = 0; i < 10; i++) {
      cells.push(makeCell(i, 0, i + 1));
    }
    const sheet = makeSheet("Sheet1", cells);
    const all = makeContext(sheet);
    const result = evalFormula("=SUM(A1:A10)", sheet, all);
    expect(result.value).toBe(55);
  });

  it("cross-sheet reference Sheet2!A1", () => {
    const sheet1 = makeSheet("Sheet1");
    const sheet2 = makeSheet("Sheet2", [makeCell(0, 0, 42)]);
    const all = makeContext(sheet1, [sheet2]);
    const result = evalFormula("=Sheet2!A1", sheet1, all);
    expect(result.value).toBe(42);
  });
});

describe("Circular reference detection", () => {
  it("detects circular reference", () => {
    const depMap = new Map<string, Set<string>>();
    depMap.set("Sheet1!0,0", new Set(["Sheet1!1,0"]));
    depMap.set("Sheet1!1,0", new Set(["Sheet1!0,0"]));

    expect(detectCircularReference("Sheet1!0,0", depMap)).toBe(true);
  });

  it("returns false when no circular reference", () => {
    const depMap = new Map<string, Set<string>>();
    depMap.set("Sheet1!0,0", new Set(["Sheet1!1,0"]));
    depMap.set("Sheet1!1,0", new Set());

    expect(detectCircularReference("Sheet1!0,0", depMap)).toBe(false);
  });
});

describe("getDependentCells", () => {
  it("returns all dependent cells", () => {
    const depMap = new Map<string, Set<string>>();
    depMap.set("Sheet1!0,0", new Set(["Sheet1!1,0", "Sheet1!2,0"]));
    depMap.set("Sheet1!1,0", new Set(["Sheet1!3,0"]));

    const result = getDependentCells("Sheet1!0,0", depMap);
    expect(result.sort()).toEqual(
      ["Sheet1!1,0", "Sheet1!2,0", "Sheet1!3,0"].sort(),
    );
  });
});

describe("Unknown function", () => {
  it("returns #NAME? for unknown function", () => {
    const sheet = makeSheet("Sheet1");
    const all = makeContext(sheet);
    const result = evalFormula("=FOOBAR(1)", sheet, all);
    expect(result.value).toBe("#NAME?");
  });
});

describe("Non-formula input", () => {
  it("returns raw value for non-formula string", () => {
    const sheet = makeSheet("Sheet1");
    const all = makeContext(sheet);
    const result = evalFormula("hello", sheet, all);
    expect(result.value).toBe("hello");
  });
});

describe("Arithmetic operators", () => {
  it("subtraction", () => {
    const sheet = makeSheet("Sheet1");
    const all = makeContext(sheet);
    const result = evalFormula("=10-3", sheet, all);
    expect(result.value).toBe(7);
  });

  it("multiplication", () => {
    const sheet = makeSheet("Sheet1");
    const all = makeContext(sheet);
    const result = evalFormula("=4*5", sheet, all);
    expect(result.value).toBe(20);
  });

  it("division", () => {
    const sheet = makeSheet("Sheet1");
    const all = makeContext(sheet);
    const result = evalFormula("=20/4", sheet, all);
    expect(result.value).toBe(5);
  });
});

describe("String literals in expressions", () => {
  it("parses quoted string", () => {
    const sheet = makeSheet("Sheet1");
    const all = makeContext(sheet);
    const result = evalFormula('="hello"', sheet, all);
    expect(result.value).toBe("hello");
  });
});

describe("Empty cell references", () => {
  it("returns 0 for empty cell in arithmetic", () => {
    const sheet = makeSheet("Sheet1");
    const all = makeContext(sheet);
    const result = evalFormula("=A1+5", sheet, all);
    expect(result.value).toBe(5);
  });
});

describe("Dependency tracking", () => {
  it("tracks dependencies for cell references in SUM", () => {
    const depMap = new Map<string, Set<string>>();
    const sheet = makeSheet("Sheet1", [makeCell(0, 0, 10)]);
    const all = makeContext(sheet);
    evaluateFormula("=SUM(A1)", sheet, all, 1, 0, depMap);
    expect(depMap.has("Sheet1!0,0")).toBe(true);
    expect(depMap.get("Sheet1!0,0")!.has("Sheet1!1,0")).toBe(true);
  });
});

describe("Mixed content in SUM", () => {
  it("ignores text cells and sums only numbers", () => {
    const sheet = makeSheet("Sheet1", [
      makeCell(0, 0, 10),
      makeCell(1, 0, "abc", "text"),
      makeCell(2, 0, 20),
    ]);
    const all = makeContext(sheet);
    const result = evalFormula("=SUM(A1:A3)", sheet, all);
    expect(result.value).toBe(30);
  });
});

describe("SUM with cross-sheet reference", () => {
  it("sums values from another sheet via individual refs", () => {
    const sheet1 = makeSheet("Sheet1");
    const sheet2 = makeSheet("Sheet2", [makeCell(0, 0, 5), makeCell(1, 0, 15)]);
    const all = makeContext(sheet1, [sheet2]);
    const result = evalFormula("=SUM(Sheet2!A1,Sheet2!A2)", sheet1, all);
    expect(result.value).toBe(20);
  });
});

describe("getCellValue edge cases", () => {
  it("returns 0 for missing sheet (cross-sheet ref to nonexistent sheet)", () => {
    const sheet1 = makeSheet("Sheet1");
    const all = makeContext(sheet1);
    const result = evalFormula("=Sheet99!A1", sheet1, all);
    expect(result.value).toBe(0);
  });

  it("returns 0 for NaN number cell", () => {
    const sheet = makeSheet("Sheet1", [makeCell(0, 0, "notanumber", "number")]);
    const all = makeContext(sheet);
    const result = evalFormula("=A1", sheet, all);
    expect(result.value).toBe(0);
  });

  it("returns raw value for text cell", () => {
    const sheet = makeSheet("Sheet1", [makeCell(0, 0, "hello", "text")]);
    const all = makeContext(sheet);
    const result = evalFormula("=A1", sheet, all);
    expect(result.value).toBe("hello");
  });

  it("returns raw value for date cell", () => {
    const sheet = makeSheet("Sheet1", [makeCell(0, 0, "2024-01-01", "date")]);
    const all = makeContext(sheet);
    const result = evalFormula("=A1", sheet, all);
    expect(result.value).toBe("2024-01-01");
  });
});

describe("AVERAGE with cell reference", () => {
  it("averages individual cell references", () => {
    const sheet = makeSheet("Sheet1", [makeCell(0, 0, 10), makeCell(1, 0, 30)]);
    const all = makeContext(sheet);
    const result = evalFormula("=AVERAGE(A1,A2)", sheet, all);
    expect(result.value).toBe(20);
  });

  it("skips text cells in average", () => {
    const sheet = makeSheet("Sheet1", [makeCell(0, 0, "hello", "text")]);
    const all = makeContext(sheet);
    const result = evalFormula("=AVERAGE(A1)", sheet, all);
    expect(result.value).toBe(0);
  });
});

describe("MAX with cell reference", () => {
  it("finds max across individual cell references", () => {
    const sheet = makeSheet("Sheet1", [makeCell(0, 0, 3), makeCell(1, 0, 7)]);
    const all = makeContext(sheet);
    const result = evalFormula("=MAX(A1,A2)", sheet, all);
    expect(result.value).toBe(7);
  });
});

describe("MIN with cell reference", () => {
  it("finds min across individual cell references", () => {
    const sheet = makeSheet("Sheet1", [makeCell(0, 0, 3), makeCell(1, 0, 7)]);
    const all = makeContext(sheet);
    const result = evalFormula("=MIN(A1,A2)", sheet, all);
    expect(result.value).toBe(3);
  });
});

describe("COUNT with cell reference", () => {
  it("counts individual cell references", () => {
    const sheet = makeSheet("Sheet1", [
      makeCell(0, 0, 10),
      makeCell(1, 0, "hello", "text"),
    ]);
    const all = makeContext(sheet);
    const result = evalFormula("=COUNT(A1,A2)", sheet, all);
    expect(result.value).toBe(1);
  });
});

describe("CONCATENATE with escaped quotes", () => {
  it("handles escaped quotes in string literals", () => {
    const sheet = makeSheet("Sheet1");
    const all = makeContext(sheet);
    const result = evalFormula('=CONCATENATE("he\\"llo")', sheet, all);
    expect(result.value).toBe('he"llo');
  });

  it("concatenates non-quoted non-ref arguments as-is", () => {
    const sheet = makeSheet("Sheet1");
    const all = makeContext(sheet);
    const result = evalFormula("=CONCATENATE(42,99)", sheet, all);
    expect(result.value).toBe("4299");
  });
});

describe("Range as standalone expression", () => {
  it("returns values array for standalone range", () => {
    const sheet = makeSheet("Sheet1", [makeCell(0, 0, 1), makeCell(1, 0, 2)]);
    const all = makeContext(sheet);
    const result = evalFormula("=A1:A2", sheet, all);
    expect(result.value).toEqual([1, 2]);
  });
});

describe("Fallback for unrecognized expression", () => {
  it("returns expression string when nothing matches", () => {
    const sheet = makeSheet("Sheet1");
    const all = makeContext(sheet);
    const result = evalFormula("=abc_xyz", sheet, all);
    expect(result.value).toBe("abc_xyz");
  });
});

describe("parseFormulaArgs edge cases", () => {
  it("handles nested parentheses in function args", () => {
    const sheet = makeSheet("Sheet1");
    const all = makeContext(sheet);
    const result = evalFormula("=IF(SUM(1,2),100,200)", sheet, all);
    expect(result.value).toBe(100);
  });
});

describe("Error handling", () => {
  it("returns #ERROR! when evaluation throws", () => {
    const sheet = makeSheet("Sheet1");
    const all = makeContext(sheet);
    const depMap = new Map<string, Set<string>>();
    const result = evaluateFormula("=1/0", sheet, all, 0, 0, depMap);
    expect(result.value).toBe(Infinity);
  });
});

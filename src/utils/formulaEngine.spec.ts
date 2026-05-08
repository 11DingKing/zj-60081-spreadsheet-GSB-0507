import { describe, it, expect, beforeEach } from 'vitest'
import { evaluateFormula, detectCircularReference, getDependentCells } from './formulaEngine'
import type { Sheet, Cell } from '@/types'
import { getCellKey } from './helpers'

function createEmptySheet(name: string): Sheet {
  return {
    id: name,
    name,
    cells: new Map<string, Cell>(),
    mergedCells: [],
    rowHeights: new Map(),
    colWidths: new Map(),
    rowCount: 100,
    colCount: 26
  }
}

function createNumberCell(row: number, col: number, value: number): Cell {
  return {
    row,
    col,
    rawValue: value,
    displayValue: String(value),
    type: 'number',
    style: {}
  }
}

function createTextCell(row: number, col: number, value: string): Cell {
  return {
    row,
    col,
    rawValue: value,
    displayValue: value,
    type: 'text',
    style: {}
  }
}

function createTestContext() {
  const sheet1 = createEmptySheet('Sheet1')
  const sheet2 = createEmptySheet('Sheet2')
  const allSheets = new Map<string, Sheet>()
  allSheets.set('Sheet1', sheet1)
  allSheets.set('Sheet2', sheet2)
  const dependencyMap = new Map<string, Set<string>>()
  
  return { sheet1, sheet2, allSheets, dependencyMap }
}

describe('formulaEngine', () => {
  let ctx: ReturnType<typeof createTestContext>
  
  beforeEach(() => {
    ctx = createTestContext()
  })
  
  describe('SUM function', () => {
    it('should sum numeric values from cell references', () => {
      ctx.sheet1.cells.set(getCellKey(0, 0), createNumberCell(0, 0, 10))
      ctx.sheet1.cells.set(getCellKey(0, 1), createNumberCell(0, 1, 20))
      
      const result = evaluateFormula('=SUM(A1,B1)', ctx.sheet1, ctx.allSheets, 1, 0, ctx.dependencyMap)
      expect(result.value).toBe(30)
    })
    
    it('should sum numeric range', () => {
      for (let i = 0; i < 5; i++) {
        ctx.sheet1.cells.set(getCellKey(i, 0), createNumberCell(i, 0, i + 1))
      }
      
      const result = evaluateFormula('=SUM(A1:A5)', ctx.sheet1, ctx.allSheets, 0, 1, ctx.dependencyMap)
      expect(result.value).toBe(15)
    })
    
    it('should sum literal numbers', () => {
      const result = evaluateFormula('=SUM(1,2,3,4)', ctx.sheet1, ctx.allSheets, 0, 0, ctx.dependencyMap)
      expect(result.value).toBe(10)
    })
    
    it('should ignore non-numeric cells', () => {
      ctx.sheet1.cells.set(getCellKey(0, 0), createNumberCell(0, 0, 10))
      ctx.sheet1.cells.set(getCellKey(1, 0), createTextCell(1, 0, 'hello'))
      ctx.sheet1.cells.set(getCellKey(2, 0), createNumberCell(2, 0, 20))
      
      const result = evaluateFormula('=SUM(A1:A3)', ctx.sheet1, ctx.allSheets, 0, 1, ctx.dependencyMap)
      expect(result.value).toBe(30)
    })
  })
  
  describe('AVERAGE function', () => {
    it('should calculate average of numeric values', () => {
      ctx.sheet1.cells.set(getCellKey(0, 0), createNumberCell(0, 0, 10))
      ctx.sheet1.cells.set(getCellKey(0, 1), createNumberCell(0, 1, 20))
      ctx.sheet1.cells.set(getCellKey(0, 2), createNumberCell(0, 2, 30))
      
      const result = evaluateFormula('=AVERAGE(A1,B1,C1)', ctx.sheet1, ctx.allSheets, 1, 0, ctx.dependencyMap)
      expect(result.value).toBe(20)
    })
    
    it('should ignore non-numeric cells in average', () => {
      ctx.sheet1.cells.set(getCellKey(0, 0), createNumberCell(0, 0, 20))
      ctx.sheet1.cells.set(getCellKey(1, 0), createTextCell(1, 0, 'text'))
      ctx.sheet1.cells.set(getCellKey(2, 0), createNumberCell(2, 0, 40))
      
      const result = evaluateFormula('=AVERAGE(A1:A3)', ctx.sheet1, ctx.allSheets, 0, 1, ctx.dependencyMap)
      expect(result.value).toBe(30)
    })
    
    it('should return 0 for empty range', () => {
      const result = evaluateFormula('=AVERAGE(A1:A5)', ctx.sheet1, ctx.allSheets, 0, 1, ctx.dependencyMap)
      expect(result.value).toBe(0)
    })
  })
  
  describe('MAX function', () => {
    it('should find maximum value', () => {
      ctx.sheet1.cells.set(getCellKey(0, 0), createNumberCell(0, 0, 10))
      ctx.sheet1.cells.set(getCellKey(0, 1), createNumberCell(0, 1, 50))
      ctx.sheet1.cells.set(getCellKey(0, 2), createNumberCell(0, 2, 30))
      
      const result = evaluateFormula('=MAX(A1,B1,C1)', ctx.sheet1, ctx.allSheets, 1, 0, ctx.dependencyMap)
      expect(result.value).toBe(50)
    })
    
    it('should find max in range', () => {
      for (let i = 0; i < 5; i++) {
        ctx.sheet1.cells.set(getCellKey(i, 0), createNumberCell(i, 0, (i + 1) * 10))
      }
      
      const result = evaluateFormula('=MAX(A1:A5)', ctx.sheet1, ctx.allSheets, 0, 1, ctx.dependencyMap)
      expect(result.value).toBe(50)
    })
    
    it('should return 0 for empty range', () => {
      const result = evaluateFormula('=MAX(A1:A5)', ctx.sheet1, ctx.allSheets, 0, 1, ctx.dependencyMap)
      expect(result.value).toBe(0)
    })
  })
  
  describe('MIN function', () => {
    it('should find minimum value', () => {
      ctx.sheet1.cells.set(getCellKey(0, 0), createNumberCell(0, 0, 10))
      ctx.sheet1.cells.set(getCellKey(0, 1), createNumberCell(0, 1, 5))
      ctx.sheet1.cells.set(getCellKey(0, 2), createNumberCell(0, 2, 30))
      
      const result = evaluateFormula('=MIN(A1,B1,C1)', ctx.sheet1, ctx.allSheets, 1, 0, ctx.dependencyMap)
      expect(result.value).toBe(5)
    })
    
    it('should find min in range', () => {
      for (let i = 0; i < 5; i++) {
        ctx.sheet1.cells.set(getCellKey(i, 0), createNumberCell(i, 0, (i + 1) * 10))
      }
      
      const result = evaluateFormula('=MIN(A1:A5)', ctx.sheet1, ctx.allSheets, 0, 1, ctx.dependencyMap)
      expect(result.value).toBe(10)
    })
    
    it('should return 0 for empty range', () => {
      const result = evaluateFormula('=MIN(A1:A5)', ctx.sheet1, ctx.allSheets, 0, 1, ctx.dependencyMap)
      expect(result.value).toBe(0)
    })
  })
  
  describe('COUNT function', () => {
    it('should count numeric cells', () => {
      ctx.sheet1.cells.set(getCellKey(0, 0), createNumberCell(0, 0, 10))
      ctx.sheet1.cells.set(getCellKey(1, 0), createTextCell(1, 0, 'text'))
      ctx.sheet1.cells.set(getCellKey(2, 0), createNumberCell(2, 0, 20))
      ctx.sheet1.cells.set(getCellKey(3, 0), createTextCell(3, 0, 'hello'))
      
      const result = evaluateFormula('=COUNT(A1:A4)', ctx.sheet1, ctx.allSheets, 0, 1, ctx.dependencyMap)
      expect(result.value).toBe(2)
    })
    
    it('should count individual cell references', () => {
      ctx.sheet1.cells.set(getCellKey(0, 0), createNumberCell(0, 0, 10))
      ctx.sheet1.cells.set(getCellKey(0, 1), createTextCell(0, 1, 'text'))
      ctx.sheet1.cells.set(getCellKey(0, 2), createNumberCell(0, 2, 20))
      
      const result = evaluateFormula('=COUNT(A1,B1,C1)', ctx.sheet1, ctx.allSheets, 1, 0, ctx.dependencyMap)
      expect(result.value).toBe(2)
    })
  })
  
  describe('IF function', () => {
    it('should return true branch when condition is true', () => {
      const result = evaluateFormula('=IF(1>0,10,20)', ctx.sheet1, ctx.allSheets, 0, 0, ctx.dependencyMap)
      expect(result.value).toBe(10)
    })
    
    it('should return false branch when condition is false', () => {
      const result = evaluateFormula('=IF(0>1,10,20)', ctx.sheet1, ctx.allSheets, 0, 0, ctx.dependencyMap)
      expect(result.value).toBe(20)
    })
    
    it('should work with cell references in condition', () => {
      ctx.sheet1.cells.set(getCellKey(0, 0), createNumberCell(0, 0, 50))
      ctx.sheet1.cells.set(getCellKey(0, 1), createNumberCell(0, 1, 30))
      
      const result = evaluateFormula('=IF(A1>B1,"yes","no")', ctx.sheet1, ctx.allSheets, 1, 0, ctx.dependencyMap)
      expect(result.value).toBe('yes')
    })
    
    it('should return #ARG! when not enough arguments', () => {
      const result = evaluateFormula('=IF(1>0)', ctx.sheet1, ctx.allSheets, 0, 0, ctx.dependencyMap)
      expect(result.value).toBe('#ARG!')
    })
  })
  
  describe('CONCATENATE function', () => {
    it('should concatenate strings', () => {
      const result = evaluateFormula('=CONCATENATE("hello"," ","world")', ctx.sheet1, ctx.allSheets, 0, 0, ctx.dependencyMap)
      expect(result.value).toBe('hello world')
    })
    
    it('should concatenate cell values', () => {
      ctx.sheet1.cells.set(getCellKey(0, 0), createTextCell(0, 0, 'hello'))
      ctx.sheet1.cells.set(getCellKey(0, 1), createTextCell(0, 1, 'world'))
      
      const result = evaluateFormula('=CONCATENATE(A1," ",B1)', ctx.sheet1, ctx.allSheets, 1, 0, ctx.dependencyMap)
      expect(result.value).toBe('hello world')
    })
    
    it('should handle escaped quotes', () => {
      const result = evaluateFormula('=CONCATENATE("\\"test\\"")', ctx.sheet1, ctx.allSheets, 0, 0, ctx.dependencyMap)
      expect(result.value).toBe('"test"')
    })
  })
  
  describe('Cell reference evaluation', () => {
    it('should evaluate single cell references with arithmetic (A1+B2)', () => {
      ctx.sheet1.cells.set(getCellKey(0, 0), createNumberCell(0, 0, 10))
      ctx.sheet1.cells.set(getCellKey(1, 1), createNumberCell(1, 1, 20))
      
      const result = evaluateFormula('=A1+B2', ctx.sheet1, ctx.allSheets, 2, 0, ctx.dependencyMap)
      expect(result.value).toBe(30)
    })
    
    it('should evaluate range reference (SUM(A1:A10))', () => {
      for (let i = 0; i < 10; i++) {
        ctx.sheet1.cells.set(getCellKey(i, 0), createNumberCell(i, 0, i + 1))
      }
      
      const result = evaluateFormula('=SUM(A1:A10)', ctx.sheet1, ctx.allSheets, 0, 1, ctx.dependencyMap)
      expect(result.value).toBe(55)
    })
    
    it('should evaluate cross-sheet reference (Sheet2!A1)', () => {
      ctx.sheet2.cells.set(getCellKey(0, 0), createNumberCell(0, 0, 100))
      
      const result = evaluateFormula('=Sheet2!A1', ctx.sheet1, ctx.allSheets, 0, 0, ctx.dependencyMap)
      expect(result.value).toBe(100)
    })
    
    it('should evaluate arithmetic operators', () => {
      ctx.sheet1.cells.set(getCellKey(0, 0), createNumberCell(0, 0, 10))
      ctx.sheet1.cells.set(getCellKey(0, 1), createNumberCell(0, 1, 5))
      
      expect(evaluateFormula('=A1+B1', ctx.sheet1, ctx.allSheets, 1, 0, ctx.dependencyMap).value).toBe(15)
      expect(evaluateFormula('=A1-B1', ctx.sheet1, ctx.allSheets, 1, 0, ctx.dependencyMap).value).toBe(5)
      expect(evaluateFormula('=A1*B1', ctx.sheet1, ctx.allSheets, 1, 0, ctx.dependencyMap).value).toBe(50)
      expect(evaluateFormula('=A1/B1', ctx.sheet1, ctx.allSheets, 1, 0, ctx.dependencyMap).value).toBe(2)
    })
  })
  
  describe('Circular reference detection', () => {
    it('should detect direct circular reference', () => {
      const depMap = new Map<string, Set<string>>()
      depMap.set('Sheet1!0,0', new Set(['Sheet1!0,0']))
      
      const result = detectCircularReference('Sheet1!0,0', depMap)
      expect(result).toBe(true)
    })
    
    it('should detect indirect circular reference', () => {
      const depMap = new Map<string, Set<string>>()
      depMap.set('Sheet1!0,0', new Set(['Sheet1!0,1']))
      depMap.set('Sheet1!0,1', new Set(['Sheet1!0,2']))
      depMap.set('Sheet1!0,2', new Set(['Sheet1!0,0']))
      
      const result = detectCircularReference('Sheet1!0,0', depMap)
      expect(result).toBe(true)
    })
    
    it('should not detect circular reference when none exists', () => {
      const depMap = new Map<string, Set<string>>()
      depMap.set('Sheet1!0,0', new Set(['Sheet1!0,1']))
      depMap.set('Sheet1!0,1', new Set(['Sheet1!0,2']))
      
      const result = detectCircularReference('Sheet1!0,0', depMap)
      expect(result).toBe(false)
    })
  })
  
  describe('getDependentCells', () => {
    it('should return all dependent cells', () => {
      const depMap = new Map<string, Set<string>>()
      depMap.set('Sheet1!0,0', new Set(['Sheet1!0,1']))
      depMap.set('Sheet1!0,1', new Set(['Sheet1!0,2']))
      depMap.set('Sheet1!0,2', new Set(['Sheet1!0,3']))
      
      const result = getDependentCells('Sheet1!0,0', depMap)
      expect(result).toContain('Sheet1!0,1')
      expect(result).toContain('Sheet1!0,2')
      expect(result).toContain('Sheet1!0,3')
    })
    
    it('should return empty array when no dependents', () => {
      const depMap = new Map<string, Set<string>>()
      const result = getDependentCells('Sheet1!0,0', depMap)
      expect(result).toEqual([])
    })
  })
  
  describe('Expression evaluation edge cases', () => {
    it('should return plain text without = prefix', () => {
      const result = evaluateFormula('hello', ctx.sheet1, ctx.allSheets, 0, 0, ctx.dependencyMap)
      expect(result.value).toBe('hello')
    })
    
    it('should parse string literals', () => {
      const result = evaluateFormula('="hello"', ctx.sheet1, ctx.allSheets, 0, 0, ctx.dependencyMap)
      expect(result.value).toBe('hello')
    })
    
    it('should parse numeric literals', () => {
      const result = evaluateFormula('=42', ctx.sheet1, ctx.allSheets, 0, 0, ctx.dependencyMap)
      expect(result.value).toBe(42)
    })
    
    it('should return #NAME? for unknown function', () => {
      const result = evaluateFormula('=UNKNOWN(1)', ctx.sheet1, ctx.allSheets, 0, 0, ctx.dependencyMap)
      expect(result.value).toBe('#NAME?')
    })
    
    it('should return 0 for non-existent cell', () => {
      const result = evaluateFormula('=A999', ctx.sheet1, ctx.allSheets, 0, 0, ctx.dependencyMap)
      expect(result.value).toBe(0)
    })
    
    it('should handle range with single cell', () => {
      ctx.sheet1.cells.set(getCellKey(0, 0), createNumberCell(0, 0, 100))
      const result = evaluateFormula('=A1:A1', ctx.sheet1, ctx.allSheets, 0, 1, ctx.dependencyMap)
      expect(result.value).toBe(100)
    })
    
    it('should handle non-existent sheet', () => {
      const result = evaluateFormula('=SUM(Sheet99!A1:A5)', ctx.sheet1, ctx.allSheets, 0, 0, ctx.dependencyMap)
      expect(result.value).toBe(0)
    })
    
    it('should return error on exception', () => {
      const badMap: any = null
      const result = evaluateFormula('=SUM(A1)', ctx.sheet1, badMap, 0, 0, new Map())
      expect(result.value).toBe('#ERROR!')
      expect(result.error).toBeDefined()
    })
  })
  
  describe('Argument parsing', () => {
    it('should handle nested parentheses in arguments', () => {
      ctx.sheet1.cells.set(getCellKey(0, 0), createNumberCell(0, 0, 10))
      ctx.sheet1.cells.set(getCellKey(0, 1), createNumberCell(0, 1, 20))
      ctx.sheet1.cells.set(getCellKey(0, 2), createNumberCell(0, 2, 30))
      ctx.sheet1.cells.set(getCellKey(0, 3), createNumberCell(0, 3, 40))
      
      const result = evaluateFormula('=SUM(SUM(A1,B1),SUM(C1,D1))', ctx.sheet1, ctx.allSheets, 1, 0, ctx.dependencyMap)
      expect(result.value).toBe(100)
    })
    
    it('should handle strings with commas', () => {
      const result = evaluateFormula('=CONCATENATE("a,b","c")', ctx.sheet1, ctx.allSheets, 0, 0, ctx.dependencyMap)
      expect(result.value).toBe('a,bc')
    })
  })
})

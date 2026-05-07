import { openDB, IDBPDatabase } from 'idb';
import type { Workbook } from '@/types';

const DB_NAME = 'spreadsheet_db';
const DB_VERSION = 1;
const WORKBOOKS_STORE = 'workbooks';

let db: IDBPDatabase | null = null;

async function initDB(): Promise<IDBPDatabase> {
  if (db) return db;
  
  db = await openDB(DB_NAME, DB_VERSION, {
    upgrade(db) {
      if (!db.objectStoreNames.contains(WORKBOOKS_STORE)) {
        const store = db.createObjectStore(WORKBOOKS_STORE, { keyPath: 'id' });
        store.createIndex('name', 'name');
        store.createIndex('updatedAt', 'updatedAt');
      }
    }
  });
  
  return db;
}

export async function saveWorkbook(workbook: Workbook): Promise<void> {
  const database = await initDB();
  const serialized = serializeWorkbook(workbook);
  await database.put(WORKBOOKS_STORE, serialized);
  
  localStorage.setItem(`workbook_${workbook.id}_cache`, JSON.stringify({
    id: workbook.id,
    name: workbook.name,
    updatedAt: workbook.updatedAt
  }));
}

export async function getWorkbook(id: string): Promise<Workbook | null> {
  const database = await initDB();
  const result = await database.get(WORKBOOKS_STORE, id);
  return result ? deserializeWorkbook(result) : null;
}

export async function getAllWorkbooks(): Promise<Workbook[]> {
  const database = await initDB();
  const result = await database.getAll(WORKBOOKS_STORE);
  return result ? result.map(deserializeWorkbook) : [];
}

export async function deleteWorkbook(id: string): Promise<void> {
  const database = await initDB();
  await database.delete(WORKBOOKS_STORE, id);
  localStorage.removeItem(`workbook_${id}_cache`);
}

export function serializeWorkbook(workbook: Workbook): any {
  const serialized = {
    ...workbook,
    sheets: workbook.sheets.map(sheet => ({
      ...sheet,
      cells: Array.from(sheet.cells.entries()).map(([key, cell]) => [
        key,
        {
          ...cell,
          rawValue: cell.rawValue instanceof Date ? cell.rawValue.toISOString() : cell.rawValue
        }
      ]),
      rowHeights: Array.from(sheet.rowHeights.entries()),
      colWidths: Array.from(sheet.colWidths.entries())
    }))
  };
  
  return JSON.parse(JSON.stringify(serialized));
}

export function deserializeWorkbook(data: any): Workbook {
  const sheets = data.sheets.map((sheet: any) => {
    const cellsArray = sheet.cells.map(([key, cell]: [string, any]) => {
      if (cell && cell.type === 'date' && typeof cell.rawValue === 'string') {
        try {
          const date = new Date(cell.rawValue);
          if (!isNaN(date.getTime())) {
            return [key, { ...cell, rawValue: date }];
          }
        } catch (e) {
        }
      }
      return [key, cell];
    });
    
    return {
      ...sheet,
      cells: new Map(cellsArray),
      rowHeights: new Map(sheet.rowHeights),
      colWidths: new Map(sheet.colWidths)
    };
  });
  
  return {
    ...data,
    sheets
  };
}

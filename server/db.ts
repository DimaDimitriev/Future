import { promises as fs } from 'node:fs';
import path from 'node:path';
import type { DbSchema } from '../shared/types.js';

const DATA_DIR = process.env.DATA_DIR ? path.resolve(process.env.DATA_DIR) : path.resolve(process.cwd(), 'data');
const DB_FILE = path.join(DATA_DIR, 'db.json');

/** Вернуть из mutate, если ничего не изменилось: файл перезаписываться не будет. */
export const NO_CHANGE = Symbol('no-change');

const emptyDb = (): DbSchema => ({ forms: [], versions: [], responses: [], events: [] });

class JsonDb {
  private data: DbSchema = emptyDb();
  private queue: Promise<unknown> = Promise.resolve();

  async init() {
    await fs.mkdir(DATA_DIR, { recursive: true });
    try {
      const raw = await fs.readFile(DB_FILE, 'utf8');
      this.data = { ...emptyDb(), ...JSON.parse(raw) };
    } catch (e: any) {
      if (e.code !== 'ENOENT') throw e;
      await this.persist();
    }
  }

  /** Чтение: возвращает текущее состояние (не мутировать!). */
  read(): Readonly<DbSchema> {
    return this.data;
  }

  /** Запись: мутации выполняются строго по очереди, затем атомарно сохраняются. */
  mutate<T>(fn: (db: DbSchema) => T): Promise<T> {
    const run = this.queue.then(async () => {
      const result = fn(this.data);
      if (result !== NO_CHANGE) await this.persist();
      return result;
    });
    this.queue = run.catch(() => undefined);
    return run;
  }

  private async persist() {
    const tmp = DB_FILE + '.tmp';
    await fs.writeFile(tmp, JSON.stringify(this.data, null, 2), 'utf8');
    await fs.rename(tmp, DB_FILE); // атомарная замена
  }
}

export const db = new JsonDb();

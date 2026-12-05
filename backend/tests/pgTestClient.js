import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PGlite } from '@electric-sql/pglite';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const MIGRATIONS_DIR = path.resolve(__dirname, '../../supabase/migrations');

const JSONB_COLUMNS = new Set([
  'automation_state',
  'interests',
  'existing_habits',
  'limitations',
  'notifications',
  'tasks',
  'weekly_targets',
  'agents_selected',
  'tools_used',
  'result',
  'payload',
  'metadata',
]);

const TEXT_ARRAY_COLUMNS = new Set(['keywords']);

function serializeParam(col, val) {
  if (val === undefined) return null;
  if (val === null) return null;
  if (JSONB_COLUMNS.has(col)) {
    return typeof val === 'string' ? val : JSON.stringify(val);
  }
  if (TEXT_ARRAY_COLUMNS.has(col)) {
    return Array.isArray(val) ? val : [];
  }
  if (val instanceof Date) {
    return val.toISOString();
  }
  return val;
}

class QueryBuilder {
  constructor(pg, table) {
    this.pg = pg;
    this.table = table;
    this.op = 'select';
    this.selectCols = '*';
    this.payload = null;
    this.upsertConflict = null;
    this.filters = [];
    this.orders = [];
    this.limitVal = null;
    this.returnRows = false;
    this.expectSingle = null; // 'single' | 'maybeSingle'
  }

  select(cols = '*') {
    if (this.op === 'select') {
      this.selectCols = cols;
    }
    this.returnRows = true;
    return this;
  }

  insert(rows) {
    this.op = 'insert';
    this.payload = Array.isArray(rows) ? rows : [rows];
    return this;
  }

  update(patch) {
    this.op = 'update';
    this.payload = patch;
    return this;
  }

  upsert(row, { onConflict } = {}) {
    this.op = 'upsert';
    this.payload = row;
    this.upsertConflict = onConflict || 'id';
    return this;
  }

  delete() {
    this.op = 'delete';
    return this;
  }

  eq(col, val) {
    this.filters.push({ type: 'eq', col, val });
    return this;
  }

  in(col, vals) {
    this.filters.push({ type: 'in', col, val: vals });
    return this;
  }

  is(col, val) {
    this.filters.push({ type: 'is', col, val });
    return this;
  }

  lt(col, val) {
    this.filters.push({ type: 'lt', col, val });
    return this;
  }

  lte(col, val) {
    this.filters.push({ type: 'lte', col, val });
    return this;
  }

  gte(col, val) {
    this.filters.push({ type: 'gte', col, val });
    return this;
  }

  ilike(col, val) {
    this.filters.push({ type: 'ilike', col, val });
    return this;
  }

  order(col, { ascending = true } = {}) {
    this.orders.push({ col, ascending });
    return this;
  }

  limit(n) {
    this.limitVal = n;
    return this;
  }

  single() {
    this.expectSingle = 'single';
    return this;
  }

  maybeSingle() {
    this.expectSingle = 'maybeSingle';
    return this;
  }

  buildWhere(params) {
    if (this.filters.length === 0) return '';
    const clauses = [];
    for (const f of this.filters) {
      if (f.type === 'is' && f.val === null) {
        clauses.push(`"${f.col}" IS NULL`);
      } else if (f.type === 'in') {
        if (!Array.isArray(f.val) || f.val.length === 0) {
          clauses.push('FALSE');
        } else {
          const placeholders = f.val.map((v) => {
            params.push(v);
            return `$${params.length}`;
          });
          clauses.push(`"${f.col}" IN (${placeholders.join(', ')})`);
        }
      } else {
        params.push(f.val instanceof Date ? f.val.toISOString() : f.val);
        const idx = `$${params.length}`;
        const opMap = {
          eq: '=',
          lt: '<',
          lte: '<=',
          gte: '>=',
          ilike: 'ILIKE',
        };
        clauses.push(`"${f.col}" ${opMap[f.type]} ${idx}`);
      }
    }
    return `WHERE ${clauses.join(' AND ')}`;
  }

  async execute() {
    try {
      const params = [];
      let sql = '';

      if (this.op === 'select') {
        const cols = this.selectCols === '*'
          ? '*'
          : this.selectCols.split(',').map((c) => `"${c.trim()}"`).join(', ');
        const where = this.buildWhere(params);
        const orderSql = this.orders.length
          ? `ORDER BY ${this.orders.map((o) => `"${o.col}" ${o.ascending ? 'ASC' : 'DESC'}`).join(', ')}`
          : '';
        const limitSql = this.limitVal ? `LIMIT ${Number(this.limitVal)}` : '';
        sql = `SELECT ${cols} FROM public."${this.table}" ${where} ${orderSql} ${limitSql}`;
      } else if (this.op === 'insert') {
        const rows = this.payload;
        if (rows.length === 0) return { data: [], error: null };
        const cols = [...new Set(rows.flatMap((r) => Object.keys(r)))];
        const valueTuples = rows.map((row) => {
          const ph = cols.map((col) => {
            params.push(serializeParam(col, row[col]));
            const p = `$${params.length}`;
            if (JSONB_COLUMNS.has(col)) return `${p}::jsonb`;
            if (TEXT_ARRAY_COLUMNS.has(col)) return `${p}::text[]`;
            return p;
          });
          return `(${ph.join(', ')})`;
        });
        sql = `INSERT INTO public."${this.table}" (${cols.map((c) => `"${c}"`).join(', ')}) VALUES ${valueTuples.join(', ')}${this.returnRows ? ' RETURNING *' : ''}`;
      } else if (this.op === 'upsert') {
        const row = this.payload;
        const cols = Object.keys(row);
        const ph = cols.map((col) => {
          params.push(serializeParam(col, row[col]));
          const p = `$${params.length}`;
          if (JSONB_COLUMNS.has(col)) return `${p}::jsonb`;
          if (TEXT_ARRAY_COLUMNS.has(col)) return `${p}::text[]`;
          return p;
        });
        const conflictCol = this.upsertConflict;
        const updateCols = cols.filter((c) => c !== conflictCol);
        const updateSet = updateCols.map((c) => `"${c}" = EXCLUDED."${c}"`).join(', ');
        sql = `INSERT INTO public."${this.table}" (${cols.map((c) => `"${c}"`).join(', ')}) VALUES (${ph.join(', ')}) ON CONFLICT ("${conflictCol}") DO UPDATE SET ${updateSet}${this.returnRows ? ' RETURNING *' : ''}`;
      } else if (this.op === 'update') {
        const entries = Object.entries(this.payload);
        if (entries.length === 0) return { data: this.expectSingle ? null : [], error: null };
        const setClauses = entries.map(([col, val]) => {
          params.push(serializeParam(col, val));
          const p = `$${params.length}`;
          if (JSONB_COLUMNS.has(col)) return `"${col}" = ${p}::jsonb`;
          if (TEXT_ARRAY_COLUMNS.has(col)) return `"${col}" = ${p}::text[]`;
          return `"${col}" = ${p}`;
        });
        const where = this.buildWhere(params);
        sql = `UPDATE public."${this.table}" SET ${setClauses.join(', ')} ${where}${this.returnRows ? ' RETURNING *' : ''}`;
      } else if (this.op === 'delete') {
        const where = this.buildWhere(params);
        sql = `DELETE FROM public."${this.table}" ${where}${this.returnRows ? ' RETURNING *' : ''}`;
      }

      const res = await this.pg.query(sql, params);
      const rows = res.rows || [];

      if (this.expectSingle === 'single') {
        if (rows.length !== 1) {
          return { data: null, error: { message: `Expected 1 row, got ${rows.length}`, code: 'PGRST116' } };
        }
        return { data: rows[0], error: null };
      }
      if (this.expectSingle === 'maybeSingle') {
        return { data: rows[0] || null, error: null };
      }
      return { data: rows, error: null };
    } catch (err) {
      return {
        data: null,
        error: {
          message: err.message,
          code: err.code || 'PG_ERROR',
        },
      };
    }
  }

  then(resolve, reject) {
    return this.execute().then(resolve, reject);
  }
}

export async function createPgTestHarness() {
  const pg = new PGlite();

  const migrationFiles = [
    '001_initial_schema.sql',
    '002_rls_policies.sql',
    '003_transactions_rpc.sql',
  ];

  await pg.exec(`
    DO $$
    BEGIN
      IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN CREATE ROLE anon NOLOGIN; END IF;
      IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN CREATE ROLE authenticated NOLOGIN; END IF;
      IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN CREATE ROLE service_role NOLOGIN; END IF;
    END $$;
  `);

  for (const file of migrationFiles) {
    const sql = fs.readFileSync(path.join(MIGRATIONS_DIR, file), 'utf8');
    await pg.exec(sql);
  }

  // Create non-superuser role `authenticated` to genuinely test RLS enforcement
  await pg.exec(`
    DO $$
    BEGIN
      IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
        CREATE ROLE authenticated NOLOGIN;
      END IF;
    END $$;
    GRANT USAGE ON SCHEMA public TO authenticated;
    GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO authenticated;
  `);

  const client = {
    from(table) {
      return new QueryBuilder(pg, table);
    },
    async rpc(fnName, args = {}) {
      try {
        if (fnName === 'save_versioned_plan') {
          const res = await pg.query(
            `SELECT * FROM public.save_versioned_plan(
              $1::uuid, $2::uuid, $3::text, $4::text,
              $5::timestamptz, $6::timestamptz, $7::jsonb, $8::jsonb, $9::text
            )`,
            [
              args.p_user_id,
              args.p_goal_id,
              args.p_title,
              args.p_summary,
              args.p_start_date,
              args.p_end_date,
              JSON.stringify(args.p_tasks || []),
              JSON.stringify(args.p_weekly_targets || []),
              args.p_adaptation_reason || '',
            ]
          );
          return { data: res.rows[0], error: null };
        }
        if (fnName === 'resolve_approval_atomic') {
          const res = await pg.query(
            `SELECT public.resolve_approval_atomic($1::uuid, $2::uuid, $3::text) AS payload`,
            [args.p_user_id, args.p_approval_id, args.p_decision]
          );
          return { data: res.rows[0]?.payload || null, error: null };
        }
        return { data: null, error: { message: `Unknown RPC: ${fnName}` } };
      } catch (err) {
        return { data: null, error: { message: err.message, code: err.code || 'PG_RPC_ERROR' } };
      }
    },
  };

  return { pg, client };
}

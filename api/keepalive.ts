import type { IncomingMessage, ServerResponse } from 'node:http';
import { createClient } from '@supabase/supabase-js';
import { getServerConfig, sendJson } from './_shared.js';

export default async function handler(
  req: IncomingMessage,
  res: ServerResponse
) {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    return sendJson(res, 405, { error: 'Método não permitido.' });
  }

  // Proteção opcional caso CRON_SECRET esteja definido nas variáveis da Vercel
  const cronSecret = (process.env.CRON_SECRET || '').trim();
  if (cronSecret) {
    const authHeader = req.headers.authorization || '';
    if (authHeader !== `Bearer ${cronSecret}`) {
      return sendJson(res, 401, { error: 'Não autorizado.' });
    }
  }

  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');

  const startedAt = Date.now();
  const { supabaseUrl, serviceRoleKey } = getServerConfig();
  const anonKey = (
    process.env.SUPABASE_ANON_KEY ||
    process.env.VITE_SUPABASE_ANON_KEY ||
    ''
  ).trim();
  const keyToUse = serviceRoleKey || anonKey;

  if (!supabaseUrl || !keyToUse) {
    return sendJson(res, 500, {
      ok: false,
      error:
        'Variáveis SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY (ou VITE_SUPABASE_ANON_KEY) não configuradas.',
      timestamp: new Date().toISOString(),
    });
  }

  try {
    const client = createClient(supabaseUrl, keyToUse, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
    });

    // Consulta real leve ao PostgreSQL para registrar atividade e impedir pausa por inatividade (7 dias)
    const { error } = await client
      .from('settings')
      .select('id', { head: true, count: 'exact' })
      .limit(1);

    if (error) {
      return sendJson(res, 500, {
        ok: false,
        error: error.message,
        timestamp: new Date().toISOString(),
        latencyMs: Date.now() - startedAt,
      });
    }

    if (req.method === 'HEAD') {
      res.statusCode = 200;
      res.end();
      return;
    }

    return sendJson(res, 200, {
      ok: true,
      service: 'supabase-keepalive',
      mode: serviceRoleKey ? 'service_role' : 'anon',
      timestamp: new Date().toISOString(),
      latencyMs: Date.now() - startedAt,
    });
  } catch (err) {
    return sendJson(res, 500, {
      ok: false,
      error: err instanceof Error ? err.message : 'Erro desconhecido no keepalive.',
      timestamp: new Date().toISOString(),
      latencyMs: Date.now() - startedAt,
    });
  }
}

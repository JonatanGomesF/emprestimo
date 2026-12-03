import React from 'react';
import { Database, Play, Sparkles, Terminal } from 'lucide-react';
import { SUPABASE_ENV_INFO } from '../lib/supabase';

interface SetupBannerProps {
  mode: 'missing_env' | 'empty_db' | 'db_error';
  errorMessage?: string | null;
  onSeedDemo: () => void;
  onEnableLocalPreview?: () => void;
  seeding: boolean;
}

export const SetupBanner: React.FC<SetupBannerProps> = ({
  mode,
  errorMessage,
  onSeedDemo,
  onEnableLocalPreview,
  seeding,
}) => {
  if (mode === 'empty_db') {
    return (
      <div className="rounded-3xl app-surface p-4 border-sky-500/30 space-y-3">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-sky-500/15 text-sky-400">
            <Sparkles className="h-5 w-5" />
          </div>
          <div className="min-w-0 flex-1">
            <h3 className="text-sm font-bold text-[var(--text-primary)]">
              Banco Supabase conectado e vazio
            </h3>
            <p className="mt-0.5 text-xs text-[var(--text-secondary)] leading-relaxed">
              Popule suas tabelas com clientes, contratos nas 3 modalidades, parcelas e
              pagamentos realistas em português para testar todas as telas agora.
            </p>
          </div>
        </div>
        <button
          type="button"
          disabled={seeding}
          onClick={onSeedDemo}
          className="flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-sky-500 to-emerald-500 px-4 py-2.5 text-xs font-bold text-white shadow-md shadow-sky-500/20 hover:opacity-95 transition disabled:opacity-60"
        >
          <Database className="h-4 w-4" />
          {seeding ? 'Populando Supabase...' : 'Popular Dados Iniciais no Supabase'}
        </button>
      </div>
    );
  }

  return (
    <div className="rounded-3xl app-surface p-4 space-y-3 border-amber-500/30">
      <div className="flex items-start gap-3">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-amber-500/15 text-amber-400">
          <Terminal className="h-5 w-5" />
        </div>
        <div className="min-w-0 flex-1">
          <h3 className="text-sm font-bold text-[var(--text-primary)]">
            {mode === 'missing_env'
              ? 'Ativar Login e Banco Supabase (Variáveis de Ambiente)'
              : 'Erro ao conectar nas tabelas do Supabase'}
          </h3>
          <p className="mt-1 text-xs text-[var(--text-secondary)] leading-relaxed">
            {mode === 'missing_env'
              ? 'Na Vercel (Settings → Environment Variables) ou no arquivo .env local, defina VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY e faça Redeploy. Sem essas variáveis, o app inicia em Prévia Local e pula a tela de Login.'
              : errorMessage || 'Verifique se o script schema.sql foi executado no SQL Editor.'}
          </p>
          <div className="mt-2 rounded-xl app-elevated px-3 py-2 text-[11px] font-mono text-[var(--text-secondary)] break-all">
            URL: {SUPABASE_ENV_INFO.urlPreview} • Key:{' '}
            {SUPABASE_ENV_INFO.hasKey ? 'Configurada' : 'Ausente'}
          </div>
        </div>
      </div>

      {onEnableLocalPreview && (
        <button
          type="button"
          onClick={onEnableLocalPreview}
          className="flex w-full items-center justify-center gap-2 rounded-2xl bg-sky-500 px-4 py-2.5 text-xs font-bold text-white hover:bg-sky-600 transition"
        >
          <Play className="h-4 w-4" />
          Abrir Prévia Interativa Local (enquanto configura o .env)
        </button>
      )}
    </div>
  );
};

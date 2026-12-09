import React from 'react';
import {
  BarChart3,
  Bell,
  FileText,
  LayoutDashboard,
  LogOut,
  MessageCircle,
  Moon,
  Search,
  Shield,
  Sun,
  Users,
  Wallet,
} from 'lucide-react';
import type { ThemeMode } from '../types/database';

export type AppTab =
  | 'painel'
  | 'clientes'
  | 'contratos'
  | 'cobrancas'
  | 'relatorios'
  | 'admin';

interface TopNavbarProps {
  theme: ThemeMode;
  onToggleTheme: () => void;
  onOpenSearch: () => void;
  onOpenNotifications: () => void;
  alertCount: number;
  dataSource: 'supabase' | 'local_preview';
  syncing: boolean;
  userEmail?: string | null;
  onSignOut?: () => void;
  onOpenAuth?: () => void;
}

export const TopNavbar: React.FC<TopNavbarProps> = ({
  theme,
  onToggleTheme,
  onOpenSearch,
  onOpenNotifications,
  alertCount,
  dataSource,
  syncing,
  userEmail,
  onSignOut,
  onOpenAuth,
}) => {
  return (
    <header className="sticky top-0 z-30 app-nav-blur border-b border-[var(--border-subtle)] safe-top">
      <div className="mx-auto flex h-14 w-full max-w-2xl items-center justify-between gap-2 px-3 sm:px-4">
        <div className="flex min-w-0 items-center gap-2.5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-sky-500 to-emerald-500 text-white shadow-md shadow-sky-500/20">
            <Wallet className="h-4.5 w-4.5" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="truncate text-base font-extrabold tracking-tight text-[var(--text-primary)]">
                CredFlow
              </span>
              <span
                title={
                  dataSource === 'supabase'
                    ? 'Conectado ao Supabase'
                    : 'Modo Demonstração Local'
                }
                className={`inline-block h-2 w-2 shrink-0 rounded-full ${
                  syncing
                    ? 'animate-pulse bg-sky-400'
                    : dataSource === 'supabase'
                    ? 'bg-emerald-400'
                    : 'bg-amber-400'
                }`}
              />
            </div>
            <p className="truncate text-[10px] font-medium text-[var(--text-muted)]">
              {userEmail ||
                (onOpenAuth
                  ? 'Navegação aberta'
                  : dataSource === 'supabase'
                  ? 'Nuvem Supabase'
                  : 'Prévia Local')}
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={onOpenSearch}
            aria-label="Busca rápida"
            className="flex h-9 w-9 items-center justify-center rounded-xl app-pill text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition active:scale-95"
          >
            <Search className="h-4.5 w-4.5" />
          </button>

          <button
            type="button"
            onClick={onOpenNotifications}
            aria-label="Central de notificações"
            className="relative flex h-9 w-9 items-center justify-center rounded-xl app-pill text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition active:scale-95"
          >
            <Bell className="h-4.5 w-4.5" />
            {alertCount > 0 && (
              <span className="absolute -top-0.5 -right-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-bold text-white shadow">
                {alertCount > 99 ? '99+' : alertCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={theme === 'dark' ? 'Ativar tema claro' : 'Ativar tema escuro'}
            title={theme === 'dark' ? 'Mudar para Tema Claro' : 'Mudar para Tema Dark'}
            className="flex h-9 w-9 items-center justify-center rounded-xl app-pill text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition active:scale-95"
          >
            {theme === 'dark' ? (
              <Sun className="h-4.5 w-4.5 text-amber-400" />
            ) : (
              <Moon className="h-4.5 w-4.5 text-indigo-600" />
            )}
          </button>

          {onSignOut ? (
            <button
              type="button"
              onClick={onSignOut}
              aria-label="Sair da sessão"
              title="Sair da sessão"
              className="flex h-9 w-9 items-center justify-center rounded-xl app-pill text-[var(--text-secondary)] hover:text-rose-400 transition active:scale-95"
            >
              <LogOut className="h-4.5 w-4.5" />
            </button>
          ) : (
            onOpenAuth && (
              <button
                type="button"
                onClick={onOpenAuth}
                className="rounded-xl bg-sky-500 px-2.5 py-1.5 text-[11px] font-bold text-white shadow-sm shadow-sky-500/20 hover:bg-sky-600 transition active:scale-95"
              >
                Entrar
              </button>
            )
          )}
        </div>
      </div>
    </header>
  );
};

interface BottomNavBarProps {
  activeTab: AppTab;
  onChangeTab: (tab: AppTab) => void;
  lateCollectionsCount: number;
  isAdmin?: boolean;
}

const BASE_NAV_ITEMS: Array<{
  id: AppTab;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'painel', label: 'Painel', icon: LayoutDashboard },
  { id: 'clientes', label: 'Clientes', icon: Users },
  { id: 'contratos', label: 'Contratos', icon: FileText },
  { id: 'cobrancas', label: 'Cobranças', icon: MessageCircle },
  { id: 'relatorios', label: 'Relatórios', icon: BarChart3 },
];

export const BottomNavBar: React.FC<BottomNavBarProps> = ({
  activeTab,
  onChangeTab,
  lateCollectionsCount,
  isAdmin = false,
}) => {
  const navItems = isAdmin
    ? [...BASE_NAV_ITEMS, { id: 'admin' as AppTab, label: 'Admin', icon: Shield }]
    : BASE_NAV_ITEMS;

  return (
    <nav
      aria-label="Navegação principal"
      className="fixed bottom-0 left-0 right-0 z-30 app-nav-blur border-t border-[var(--border-subtle)] safe-bottom"
    >
      <div
        className={`mx-auto grid w-full max-w-2xl px-1 pt-1.5 pb-1 ${
          isAdmin ? 'grid-cols-6' : 'grid-cols-5'
        }`}
      >
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onChangeTab(item.id)}
              className={`relative flex min-w-0 flex-col items-center justify-center gap-0.5 rounded-2xl py-1.5 px-1 transition ${
                active
                  ? item.id === 'admin'
                    ? 'text-amber-400'
                    : 'text-sky-400'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-secondary)]'
              }`}
            >
              <div
                className={`relative flex h-7 w-10 items-center justify-center rounded-xl transition ${
                  active
                    ? item.id === 'admin'
                      ? 'bg-amber-500/15'
                      : 'bg-sky-500/15'
                    : ''
                }`}
              >
                <Icon className="h-4.5 w-4.5" />
                {item.id === 'cobrancas' && lateCollectionsCount > 0 && (
                  <span className="absolute -top-0.5 right-1.5 h-2 w-2 rounded-full bg-rose-500 ring-2 ring-[var(--bg-surface)]" />
                )}
              </div>
              <span className="w-full truncate text-center text-[10px] font-semibold leading-tight">
                {item.label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
};

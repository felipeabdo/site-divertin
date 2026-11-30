'use client';

import Link from 'next/link';
import Image from 'next/image';
import NavBar from '@/components/NavBar';
import { FormEvent, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/components/auth/SiteExperienceProvider';
import { useSiteTheme } from '@/components/auth/SiteExperienceProvider';
import type { PublicUser, ScrollbarMode, SiteSettings, SiteTheme, UserRole } from '@/lib/auth';

type Feedback = { tone: 'success' | 'error'; message: string } | null;

async function apiRequest<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, { ...init, credentials: 'same-origin', headers: { 'Content-Type': 'application/json', ...(init?.headers || {}) } });
  const data = await response.json().catch(() => ({})) as T & { error?: string };
  if (!response.ok) throw new Error(data.error || 'Não foi possível concluir a operação.');
  return data;
}

export default function SettingsPage() {
  const router = useRouter();
  const { user, loading, refreshUser, logout } = useAuth();
  const { settings, updateSettings } = useSiteTheme();
  const [nameDraft, setNameDraft] = useState<string | null>(null);
  const name = nameDraft ?? user?.name ?? '';
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [profileBusy, setProfileBusy] = useState(false);
  const [themeDraft, setThemeDraft] = useState<SiteTheme | null>(null);
  const theme: SiteTheme = themeDraft ?? settings.theme;
  const [themeBusy, setThemeBusy] = useState(false);
  const [scrollbarBusy, setScrollbarBusy] = useState(false);
  const [users, setUsers] = useState<PublicUser[]>([]);
  const [usersBusy, setUsersBusy] = useState(false);
  const [newName, setNewName] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newUserPassword, setNewUserPassword] = useState('');
  const [newRole, setNewRole] = useState<UserRole>('user');
  const [createBusy, setCreateBusy] = useState(false);
  const [feedback, setFeedback] = useState<Feedback>(null);

  const isAdmin = user?.role === 'admin';
  const otherActiveAdmins = useMemo(() => users.filter((item) => item.role === 'admin' && item.active && item.id !== user?.id).length, [users, user?.id]);

  useEffect(() => {
    if (!loading && !user) router.replace('/login');
  }, [loading, user, router]);
  useEffect(() => {
    if (isAdmin) void loadUsers();
  }, [isAdmin]);

  async function loadUsers() {
    setUsersBusy(true);
    try {
      const data = await apiRequest<{ users: PublicUser[] }>('/api/admin/users');
      setUsers(data.users);
    } catch (error) {
      setFeedback({ tone: 'error', message: error instanceof Error ? error.message : 'Não foi possível carregar os usuários.' });
    } finally {
      setUsersBusy(false);
    }
  }

  async function saveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFeedback(null);
    setProfileBusy(true);
    try {
      await apiRequest('/api/auth/profile', { method: 'PATCH', body: JSON.stringify({ name, ...(newPassword ? { currentPassword, newPassword } : {}) }) });
      await refreshUser();
      setCurrentPassword('');
      setNewPassword('');
      setFeedback({ tone: 'success', message: 'Seu cadastro foi atualizado.' });
    } catch (error) {
      setFeedback({ tone: 'error', message: error instanceof Error ? error.message : 'Não foi possível salvar seu cadastro.' });
    } finally {
      setProfileBusy(false);
    }
  }

  async function saveTheme(nextTheme: SiteTheme) {
    const previousSettings = settings;
    const optimisticSettings = { ...settings, theme: nextTheme };
    updateSettings(optimisticSettings);
    if (typeof document !== 'undefined') document.documentElement.dataset.siteTheme = nextTheme;
    setThemeBusy(true);
    setFeedback(null);
    try {
      const data = await apiRequest<{ settings: SiteSettings }>(
        '/api/site-settings',
        { method: 'PUT', body: JSON.stringify({ theme: nextTheme }) },
      );
      updateSettings(data.settings);
      setThemeDraft(null);
      const themeLabel = nextTheme === 'natal' ? 'de Natal' : nextTheme === 'carnaval' ? 'de Carnaval' : nextTheme === 'pascoa' ? 'de Páscoa' : null;
      setFeedback({ tone: 'success', message: themeLabel ? `Tema ${themeLabel} aplicado ao site para todos os visitantes.` : 'Tema padrão restaurado.' });
    } catch (error) {
      updateSettings(previousSettings);
      if (typeof document !== 'undefined') document.documentElement.dataset.siteTheme = previousSettings.theme;
      setThemeDraft(null);
      setFeedback({ tone: 'error', message: error instanceof Error ? error.message : 'Não foi possível aplicar o tema.' });
    } finally {
      setThemeBusy(false);
    }
  }

  function chooseTheme(nextTheme: SiteTheme) {
    setThemeDraft(nextTheme);
    void saveTheme(nextTheme);
  }

  async function saveScrollbar(nextMode: ScrollbarMode) {
    const previousSettings = settings;
    updateSettings({ ...settings, scrollbar: nextMode });
    setScrollbarBusy(true);
    setFeedback(null);
    try {
      const data = await apiRequest<{ settings: SiteSettings }>(
        '/api/site-settings',
        { method: 'PUT', body: JSON.stringify({ scrollbar: nextMode }) },
      );
      updateSettings(data.settings);
      setFeedback({
        tone: 'success',
        message: nextMode === 'colorida'
          ? 'Barra de rolagem colorida ativada para todos os visitantes e páginas.'
          : 'Barra de rolagem padrão restaurada para todos os visitantes.',
      });
    } catch (error) {
      updateSettings(previousSettings);
      setFeedback({ tone: 'error', message: error instanceof Error ? error.message : 'Não foi possível salvar a barra de rolagem.' });
    } finally {
      setScrollbarBusy(false);
    }
  }

  async function createAccount(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setCreateBusy(true);
    setFeedback(null);
    try {
      await apiRequest('/api/admin/users', { method: 'POST', body: JSON.stringify({ name: newName, email: newEmail, password: newUserPassword, role: newRole }) });
      setNewName(''); setNewEmail(''); setNewUserPassword(''); setNewRole('user');
      await loadUsers();
      setFeedback({ tone: 'success', message: 'Usuário cadastrado com sucesso.' });
    } catch (error) {
      setFeedback({ tone: 'error', message: error instanceof Error ? error.message : 'Não foi possível cadastrar o usuário.' });
    } finally {
      setCreateBusy(false);
    }
  }

  async function updateAccount(target: PublicUser, patch: { role?: UserRole; active?: boolean }) {
    setFeedback(null);
    try {
      await apiRequest(`/api/admin/users/${target.id}`, { method: 'PATCH', body: JSON.stringify(patch) });
      await loadUsers();
      setFeedback({ tone: 'success', message: `Cadastro de ${target.name} atualizado.` });
    } catch (error) {
      setFeedback({ tone: 'error', message: error instanceof Error ? error.message : 'Não foi possível atualizar a conta.' });
    }
  }

  async function handleLogout() {
    await logout();
    router.replace('/');
  }

  if (loading || !user) {
    return (
      <main className="divertin-settings-loading" aria-busy="true" aria-label="Carregando configurações">
        <div className="divertin-settings-skeleton" aria-hidden="true">
          <div className="divertin-skeleton-header"><span /><i /><span /></div>
          <div className="divertin-skeleton-intro"><span /><b /><span /></div>
          <div className="divertin-skeleton-card">
            <div className="divertin-skeleton-heading"><i /><div><b /><span /></div></div>
            <span /><span /><span className="short" /><hr /><b className="button" />
          </div>
          <div className="divertin-skeleton-card secondary">
            <div className="divertin-skeleton-heading"><i /><div><b /><span /></div></div>
            <span /><span className="short" />
          </div>
        </div>
      </main>
    );
  }

  return (
    <>
      <NavBar mobileOnly onMobileLogout={handleLogout} />
      <main className="divertin-settings-page">
        <header className="divertin-settings-header">
          <Link href="/" className="divertin-settings-back">Voltar ao site</Link>
          <Link href="/" className="divertin-settings-brand-link" aria-label="Voltar à página inicial da Divertin">
            <Image src="/logo-divertin-horizontal.webp" alt="Divertin Terapia Infantil" width={889} height={286} priority className="divertin-settings-brand-logo" />
          </Link>
          <button type="button" onClick={handleLogout} className="divertin-settings-logout">Sair da conta</button>
        </header>

      <div className="divertin-settings-container">
        <div className="divertin-settings-intro">
          <span className="divertin-auth-kicker">Painel {isAdmin ? 'administrativo' : 'pessoal'}</span>
          <h1>Olá, {user.name.split(' ')[0]}!</h1>
          <p>{isAdmin ? 'Gerencie seu acesso e personalize a experiência da Clínica Divertin.' : 'Aqui você pode atualizar seus dados de acesso e preferências.'}</p>
        </div>

        {feedback && <div className={`divertin-settings-feedback divertin-settings-feedback--${feedback.tone}`} role="status">{feedback.message}</div>}

        <section className="divertin-settings-card">
          <div className="divertin-settings-section-heading"><span className="divertin-settings-icon">☺</span><div><h2>Minha conta</h2><p>Seus dados e segurança de acesso.</p></div></div>
          <form onSubmit={saveProfile} className="divertin-settings-form">
            <label htmlFor="profile-name">Nome de exibição</label>
            <input id="profile-name" required minLength={2} maxLength={80} value={name} onChange={(event) => setNameDraft(event.target.value)} />
            <label htmlFor="profile-email">E-mail</label>
            <input id="profile-email" value={user.email} readOnly disabled />
            <div className="divertin-settings-divider" />
            <h3>Alterar senha</h3>
            <p className="divertin-settings-help">Deixe os campos em branco para manter sua senha atual. A nova senha precisa ter pelo menos 10 caracteres.</p>
            <label htmlFor="current-password">Senha atual</label>
            <input id="current-password" type="password" autoComplete="current-password" value={currentPassword} onChange={(event) => setCurrentPassword(event.target.value)} />
            <label htmlFor="new-password">Nova senha</label>
            <input id="new-password" type="password" autoComplete="new-password" minLength={10} value={newPassword} onChange={(event) => setNewPassword(event.target.value)} />
            <button type="submit" disabled={profileBusy} className="divertin-settings-primary">{profileBusy ? 'Salvando...' : 'Salvar meus dados'}</button>
          </form>
        </section>

        {isAdmin && (
          <>
            <section className="divertin-settings-card">
              <div className="divertin-settings-section-heading"><span className="divertin-settings-icon">✦</span><div><h2>Temas do site</h2><p>Escolha a decoração visual que será exibida para todos os visitantes.</p></div></div>
              <div className="divertin-theme-options">
                <label className={`divertin-theme-option ${theme === 'padrao' ? 'is-selected' : ''}`}>
                  <input type="radio" name="site-theme" value="padrao" checked={theme === 'padrao'} disabled={themeBusy || scrollbarBusy} onChange={() => chooseTheme('padrao')} />
                  <span className="divertin-theme-preview divertin-theme-preview--default"><i /><i /><i /></span>
                  <span className="divertin-theme-option-copy"><strong>Tema padrão</strong><small>Visual original da Divertin</small></span>
                  {theme === 'padrao' && <span className="divertin-theme-selected">Selecionado</span>}
                </label>
                <label className={`divertin-theme-option ${theme === 'natal' ? 'is-selected' : ''}`}>
                  <input type="radio" name="site-theme" value="natal" checked={theme === 'natal'} disabled={themeBusy || scrollbarBusy} onChange={() => chooseTheme('natal')} />
                  <span className="divertin-theme-preview divertin-theme-preview--christmas"><i>✦</i><i>❄</i><i>✧</i></span>
                  <span className="divertin-theme-option-copy"><strong>Natal</strong><small>Verde pinheiro, vermelho e dourado, com neve delicada</small></span>
                  {theme === 'natal' && <span className="divertin-theme-selected">Selecionado</span>}
                </label>
                <label className={`divertin-theme-option ${theme === 'carnaval' ? 'is-selected' : ''}`}>
                  <input type="radio" name="site-theme" value="carnaval" checked={theme === 'carnaval'} disabled={themeBusy || scrollbarBusy} onChange={() => chooseTheme('carnaval')} />
                  <span className="divertin-theme-preview divertin-theme-preview--carnival"><i>🎭</i><i>🎊</i><i>🎺</i></span>
                  <span className="divertin-theme-option-copy"><strong>Carnaval</strong><small>Fotografias reais, referências à bateria e confetes acionados nas seções</small></span>
                  {theme === 'carnaval' && <span className="divertin-theme-selected">Selecionado</span>}
                </label>
                <label className={`divertin-theme-option ${theme === 'pascoa' ? 'is-selected' : ''}`}>
                  <input type="radio" name="site-theme" value="pascoa" checked={theme === 'pascoa'} disabled={themeBusy || scrollbarBusy} onChange={() => chooseTheme('pascoa')} />
                  <span className="divertin-theme-preview divertin-theme-preview--easter"><i>🐰</i><i>🥚</i><i>🍫</i></span>
                  <span className="divertin-theme-option-copy"><strong>Páscoa</strong><small>Fotografias reais, símbolos de renovação e caça aos ovos pelas seções</small></span>
                  {theme === 'pascoa' && <span className="divertin-theme-selected">Selecionado</span>}
                </label>
              </div>
              <div className="divertin-theme-coming">Ao selecionar uma opção, o tema é salvo e aplicado automaticamente para todos os visitantes.</div>
            </section>

            <section className="divertin-settings-card">
              <div className="divertin-settings-section-heading"><span className="divertin-settings-icon">↕</span><div><h2>Barra de rolagem</h2><p>Escolha como a rolagem será exibida em todo o site.</p></div></div>
              <div className="divertin-theme-options">
                <label className={`divertin-theme-option ${settings.scrollbar === 'padrao' ? 'is-selected' : ''}`}>
                  <input type="radio" name="site-scrollbar" value="padrao" checked={settings.scrollbar === 'padrao'} disabled={scrollbarBusy || themeBusy} onChange={() => void saveScrollbar('padrao')} />
                  <span className="divertin-scrollbar-preview divertin-scrollbar-preview--native" aria-hidden="true"><i /></span>
                  <span className="divertin-theme-option-copy"><strong>Barra padrão</strong><small>Sem personalização, seguindo a aparência do navegador.</small></span>
                  {settings.scrollbar === 'padrao' && <span className="divertin-theme-selected">Selecionada</span>}
                </label>
                <label className={`divertin-theme-option ${settings.scrollbar === 'colorida' ? 'is-selected' : ''}`}>
                  <input type="radio" name="site-scrollbar" value="colorida" checked={settings.scrollbar === 'colorida'} disabled={scrollbarBusy || themeBusy} onChange={() => void saveScrollbar('colorida')} />
                  <span className="divertin-scrollbar-preview divertin-scrollbar-preview--colorida" aria-hidden="true"><i /><b /><b /><b /></span>
                  <span className="divertin-theme-option-copy"><strong>Colorida e animada</strong><small>A alça usa uma cor sólida da paleta e muda suavemente ao passar de uma seção para outra.</small></span>
                  {settings.scrollbar === 'colorida' && <span className="divertin-theme-selected">Selecionada</span>}
                </label>
              </div>
              <div className="divertin-theme-coming">A escolha é aplicada globalmente, em todas as páginas e para todos os visitantes. Em cada seção, a barra mantém uma única cor.</div>
            </section>

            <section className="divertin-settings-card">
              <div className="divertin-settings-section-heading"><span className="divertin-settings-icon">♧</span><div><h2>Usuários e administradores</h2><p>Cadastre contas, conceda acesso administrativo ou suspenda acessos.</p></div></div>
              <form onSubmit={createAccount} className="divertin-settings-form divertin-admin-create-form">
                <h3>Novo cadastro</h3>
                <label htmlFor="new-user-name">Nome</label>
                <input id="new-user-name" required minLength={2} maxLength={80} value={newName} onChange={(event) => setNewName(event.target.value)} placeholder="Nome da pessoa" />
                <label htmlFor="new-user-email">E-mail</label>
                <input id="new-user-email" type="email" required value={newEmail} onChange={(event) => setNewEmail(event.target.value)} placeholder="pessoa@email.com" />
                <label htmlFor="new-user-password">Senha inicial</label>
                <input id="new-user-password" type="password" required minLength={10} autoComplete="new-password" value={newUserPassword} onChange={(event) => setNewUserPassword(event.target.value)} placeholder="Mínimo de 10 caracteres" />
                <label htmlFor="new-user-role">Tipo de acesso</label>
                <select id="new-user-role" value={newRole} onChange={(event) => setNewRole(event.target.value as UserRole)}><option value="user">Usuário padrão</option><option value="admin">Administrador</option></select>
                <button type="submit" disabled={createBusy} className="divertin-settings-primary">{createBusy ? 'Cadastrando...' : `Cadastrar ${newRole === 'admin' ? 'administrador' : 'usuário'}`}</button>
              </form>

              <div className="divertin-user-list-heading"><h3>Contas cadastradas</h3><button type="button" onClick={() => void loadUsers()} disabled={usersBusy}>Atualizar lista</button></div>
              {usersBusy ? <p className="divertin-settings-help">Carregando usuários...</p> : (
                <div className="divertin-user-list">
                  {users.map((item) => (
                    <article key={item.id} className={`divertin-user-row ${!item.active ? 'is-inactive' : ''}`}>
                      <div className="divertin-user-avatar">{item.name.trim().charAt(0).toUpperCase()}</div>
                      <div className="divertin-user-info"><strong>{item.name}{item.id === user.id ? ' (você)' : ''}</strong><span>{item.email}</span><small>{item.role === 'admin' ? 'Administrador' : 'Usuário padrão'} · {item.active ? 'Ativo' : 'Acesso suspenso'}</small></div>
                      <div className="divertin-user-actions">
                        <select aria-label={`Perfil de ${item.name}`} value={item.role} disabled={item.id === user.id} onChange={(event) => void updateAccount(item, { role: event.target.value as UserRole })}>
                          <option value="user">Usuário</option><option value="admin">ADM</option>
                        </select>
                        <button type="button" disabled={item.id === user.id || (item.role === 'admin' && item.active && otherActiveAdmins === 0)} onClick={() => void updateAccount(item, { active: !item.active })}>{item.active ? 'Suspender' : 'Reativar'}</button>
                      </div>
                    </article>
                  ))}
                  {users.length === 0 && <p className="divertin-settings-help">Nenhuma conta cadastrada.</p>}
                </div>
              )}
            </section>
          </>
        )}

        <p className="divertin-settings-footer">Clínica Divertin · {isAdmin ? 'Painel administrativo' : 'Área do usuário'}</p>
      </div>
      </main>
    </>
  );
}

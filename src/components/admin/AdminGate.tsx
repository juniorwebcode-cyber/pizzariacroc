import React, { useEffect, useState } from 'react';
import { signInWithEmailAndPassword, signInWithPopup, signOut } from 'firebase/auth';
import { ArrowLeft, KeyRound, Lock, LogOut, ShieldAlert } from 'lucide-react';
import { auth, googleProvider } from '@/src/lib/firebase';

interface AdminGateProps {
  userEmail: string | null;
  isAuthenticated: boolean;
  isAdmin: boolean;
  authLoading: boolean;
  onServerLogin: (token: string, email: string) => void;
  onBackHome: () => void;
}

export const AdminGate: React.FC<AdminGateProps> = ({
  userEmail,
  isAuthenticated,
  isAdmin,
  authLoading,
  onServerLogin,
  onBackHome,
}) => {
  const [email, setEmail] = useState('admin@x.com');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [needsSetup, setNeedsSetup] = useState(false);
  const [serverAvailable, setServerAvailable] = useState(true);
  const [statusLoading, setStatusLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    fetch('/api/admin/status')
      .then(async (res) => {
        const ct = res.headers.get('content-type') || '';
        if (!res.ok || !ct.includes('application/json')) {
          throw new Error('status unavailable');
        }
        return (await res.json()) as { configured: boolean; email: string };
      })
      .then((data) => {
        if (!active) return;
        setServerAvailable(true);
        setNeedsSetup(!data.configured);
        if (data.email) setEmail(data.email);
      })
      .catch(() => {
        if (!active) return;
        setServerAvailable(false);
        setNeedsSetup(false);
      })
      .finally(() => {
        if (active) setStatusLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleGoogleLogin = async () => {
    setErrorMsg(null);
    setBusy(true);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Falha ao autenticar com Google.';
      setErrorMsg(msg);
    } finally {
      setBusy(false);
    }
  };

  const handleInitialSetup = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (password.length < 6) {
      setErrorMsg('A senha deve ter pelo menos 6 caracteres.');
      return;
    }
    if (password !== confirmPassword) {
      setErrorMsg('As senhas digitadas não coincidem.');
      return;
    }

    setBusy(true);
    try {
      const res = await fetch('/api/admin/setup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim(), password }),
      });
      const ct = res.headers.get('content-type') || '';
      if (!ct.includes('application/json')) {
        await signInWithEmailAndPassword(auth, email.trim(), password);
        return;
      }
      const data = (await res.json()) as { token?: string; email?: string; error?: string };
      if (!res.ok || !data.token) {
        setErrorMsg(data.error || 'Não foi possível concluir a configuração inicial.');
        return;
      }
      onServerLogin(data.token, data.email || email.trim());
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Falha de comunicação com o servidor.');
    } finally {
      setBusy(false);
    }
  };

  const handleEmailLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setBusy(true);

    try {
      if (serverAvailable) {
        const res = await fetch('/api/admin/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: email.trim(), password }),
        });
        const ct = res.headers.get('content-type') || '';
        if (ct.includes('application/json')) {
          const data = (await res.json()) as {
            token?: string;
            email?: string;
            error?: string;
            needsSetup?: boolean;
          };

          if (data.needsSetup) {
            setNeedsSetup(true);
            setErrorMsg(null);
            return;
          }

          if (res.ok && data.token) {
            signInWithEmailAndPassword(auth, email.trim(), password).catch(() => {});
            onServerLogin(data.token, data.email || email.trim());
            return;
          }

          if (res.status === 401 || res.status === 400) {
            setErrorMsg(data.error || 'E-mail ou senha incorretos.');
            return;
          }
        }
      }

      // Firebase Auth (used on Vercel / static hosting)
      await signInWithEmailAndPassword(auth, email.trim(), password);
    } catch (err) {
      const code = (err as { code?: string })?.code || '';
      if (code === 'auth/operation-not-allowed') {
        setErrorMsg(
          'Ative o provedor E-mail/Senha em Authentication > Sign-in method no Console do Firebase ou clique em "Entrar com Google".'
        );
      } else if (
        code === 'auth/invalid-credential' ||
        code === 'auth/user-not-found' ||
        code === 'auth/wrong-password'
      ) {
        setErrorMsg('E-mail ou senha incorretos.');
      } else {
        setErrorMsg(err instanceof Error ? err.message : 'Erro ao fazer login.');
      }
    } finally {
      setBusy(false);
    }
  };

  if (authLoading || statusLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#12100E] text-[#F5F2EE]">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-[#FF6B00] border-t-transparent" />
      </div>
    );
  }

  if (isAuthenticated && !isAdmin) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#12100E] px-4 text-[#F5F2EE]">
        <div className="w-full max-w-md rounded-xl border border-[#2E2824] bg-[#1A1715] p-6 text-center">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-lg bg-[#DC2626]/15 text-[#DC2626]">
            <ShieldAlert className="h-6 w-6" />
          </div>
          <h2 className="font-display text-lg font-bold text-white">
            Acesso não autorizado
          </h2>
          <p className="mt-2 text-sm text-[#A89F97]">
            A conta <strong className="text-white">{userEmail}</strong> não possui permissão de administrador neste projeto.
          </p>
          <div className="mt-6 flex flex-col gap-2 sm:flex-row">
            <button
              type="button"
              onClick={() => signOut(auth)}
              className="inline-flex flex-1 items-center justify-center gap-2 rounded-lg bg-[#FF6B00] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#e86100]"
            >
              <LogOut className="h-4 w-4" />
              Trocar conta
            </button>
            <button
              type="button"
              onClick={onBackHome}
              className="inline-flex flex-1 items-center justify-center gap-2 rounded-lg border border-[#342D28] bg-[#241F1C] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#2F2824]"
            >
              <ArrowLeft className="h-4 w-4" />
              Voltar ao site
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#12100E] px-4 py-10 text-[#F5F2EE]">
      <div className="w-full max-w-md rounded-xl border border-[#2E2824] bg-[#1A1715] p-6 shadow-2xl sm:p-8">
        <button
          type="button"
          onClick={onBackHome}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[#A89F97] hover:text-white"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Voltar para o cardápio
        </button>

        <div className="mt-5 flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#FF6B00]/15 text-[#FF6B00]">
            <Lock className="h-5 w-5" />
          </div>
          <div>
            <h1 className="font-display text-xl font-bold text-white">
              Painel Admin & PDV — PIZZAS CROC
            </h1>
            <p className="text-xs text-[#A89F97]">
              {needsSetup
                ? 'Primeiro acesso: defina a senha administrativa'
                : 'Acesso restrito à gestão e vendas de balcão'}
            </p>
          </div>
        </div>

        {needsSetup ? (
          <form onSubmit={handleInitialSetup} className="mt-6 space-y-3.5">
            <div>
              <label className="block text-xs font-semibold text-[#D4CBC4]">
                E-mail Administrativo
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#2E2824] bg-[#14110F] px-3 py-2.5 text-sm text-white focus:border-[#FF6B00] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#D4CBC4]">
                Definir Senha de Acesso (mín. 6 caracteres)
              </label>
              <input
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Digite sua senha administrativa"
                className="mt-1 w-full rounded-lg border border-[#2E2824] bg-[#14110F] px-3 py-2.5 text-sm text-white focus:border-[#FF6B00] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#D4CBC4]">
                Confirmar Senha
              </label>
              <input
                type="password"
                required
                minLength={6}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Repita a senha"
                className="mt-1 w-full rounded-lg border border-[#2E2824] bg-[#14110F] px-3 py-2.5 text-sm text-white focus:border-[#FF6B00] focus:outline-none"
              />
            </div>
            <button
              type="submit"
              disabled={busy}
              className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#FF6B00] px-4 py-2.5 text-sm font-bold text-white transition-colors hover:bg-[#e86100] disabled:opacity-60"
            >
              <KeyRound className="h-4 w-4" />
              {busy ? 'Salvando e entrando...' : 'Configurar Acesso e Entrar'}
            </button>
          </form>
        ) : (
          <form onSubmit={handleEmailLogin} className="mt-6 space-y-3.5">
            <div>
              <label className="block text-xs font-semibold text-[#D4CBC4]">
                E-mail Administrativo
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#2E2824] bg-[#14110F] px-3 py-2.5 text-sm text-white focus:border-[#FF6B00] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#D4CBC4]">
                Senha
              </label>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="mt-1 w-full rounded-lg border border-[#2E2824] bg-[#14110F] px-3 py-2.5 text-sm text-white focus:border-[#FF6B00] focus:outline-none"
              />
            </div>
            <button
              type="submit"
              disabled={busy}
              className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#FF6B00] px-4 py-2.5 text-sm font-bold text-white transition-colors hover:bg-[#e86100] disabled:opacity-60"
            >
              <KeyRound className="h-4 w-4" />
              {busy ? 'Entrando...' : 'Entrar no Painel'}
            </button>
          </form>
        )}

        <div className="my-5 flex items-center gap-3">
          <div className="h-px flex-1 bg-[#2E2824]" />
          <span className="text-[11px] font-medium text-[#7A7068]">
            ou sincronização Google
          </span>
          <div className="h-px flex-1 bg-[#2E2824]" />
        </div>

        <button
          type="button"
          disabled={busy}
          onClick={handleGoogleLogin}
          className="flex w-full items-center justify-center gap-2.5 rounded-lg bg-white px-4 py-2.5 text-sm font-bold text-[#14110F] transition-colors hover:bg-[#EAE5E0] disabled:opacity-60"
        >
          <svg className="h-4 w-4" viewBox="0 0 24 24">
            <path
              fill="#4285F4"
              d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
            />
            <path
              fill="#34A853"
              d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
            />
            <path
              fill="#FBBC05"
              d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
            />
            <path
              fill="#EA4335"
              d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
            />
          </svg>
          Entrar com Google
        </button>

        {errorMsg && (
          <div className="mt-4 rounded-lg border border-[#DC2626]/40 bg-[#DC2626]/10 p-3 text-xs text-red-200">
            {errorMsg}
          </div>
        )}
      </div>
    </div>
  );
};

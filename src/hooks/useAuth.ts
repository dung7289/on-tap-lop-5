import { useCallback, useEffect, useState } from 'react';
import type { User } from '@supabase/supabase-js';
import {
  clearRuntimeSupabaseConfig,
  getSupabaseClient,
  getSupabaseConfigInfo,
  normalizeLoginIdentifier,
  saveRuntimeSupabaseConfig,
} from '../lib/supabase';

function translateAuthError(message: string): string {
  const m = message.toLowerCase();
  if (m.includes('invalid login credentials')) {
    return 'Sai tên đăng nhập / email hoặc mật khẩu. Bé kiểm tra lại nhé!';
  }
  if (m.includes('user already registered') || m.includes('already exists')) {
    return 'Tên đăng nhập / email này đã được đăng ký. Hãy chuyển sang mục Đăng nhập nhé!';
  }
  if (m.includes('password should be at least')) {
    return 'Mật khẩu cần có ít nhất 6 ký tự.';
  }
  if (m.includes('email not confirmed')) {
    return 'Tài khoản chưa xác nhận email. Trong Supabase -> Authentication -> Providers -> Email, hãy tắt "Confirm email" để học sinh đăng nhập ngay nhé!';
  }
  if (m.includes('invalid email') || m.includes('unable to validate email')) {
    return 'Tên đăng nhập chỉ nên gồm chữ cái không dấu, số, dấu chấm hoặc gạch dưới (ví dụ: bean2016).';
  }
  if (m.includes('rate limit')) {
    return 'Bạn thao tác hơi nhanh, hãy chờ một chút rồi thử lại nhé!';
  }
  if (m.includes('failed to fetch') || m.includes('network')) {
    return 'Không kết nối được tới máy chủ Supabase. Kiểm tra lại mạng hoặc Project URL nhé!';
  }
  return message;
}

export function useAuth() {
  const [configVersion, setConfigVersion] = useState(0);
  const configInfo = getSupabaseConfigInfo();
  const configured = configInfo.source !== 'none';

  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState<boolean>(configured);
  const [authError, setAuthError] = useState<string | null>(null);

  useEffect(() => {
    const client = getSupabaseClient();
    if (!client) {
      setUser(null);
      setLoading(false);
      return;
    }

    let mounted = true;
    setLoading(true);

    client.auth
      .getSession()
      .then(({ data, error }) => {
        if (!mounted) return;
        if (error) {
          setUser(null);
          setAuthError(translateAuthError(error.message));
        } else {
          setUser(data.session?.user ?? null);
        }
        setLoading(false);
      })
      .catch(() => {
        if (!mounted) return;
        setUser(null);
        setLoading(false);
      });

    const { data: sub } = client.auth.onAuthStateChange((_event, session) => {
      if (!mounted) return;
      setUser(session?.user ?? null);
      setLoading(false);
    });

    return () => {
      mounted = false;
      sub.subscription.unsubscribe();
    };
  }, [configVersion]);

  const signIn = useCallback(async (identifier: string, password: string) => {
    const client = getSupabaseClient();
    if (!client) {
      const err = 'Chưa cấu hình kết nối Supabase.';
      setAuthError(err);
      return { ok: false, error: err };
    }
    const email = normalizeLoginIdentifier(identifier);
    if (!email) {
      const err = 'Vui lòng nhập tên đăng nhập hoặc email.';
      setAuthError(err);
      return { ok: false, error: err };
    }
    if (!password) {
      const err = 'Vui lòng nhập mật khẩu.';
      setAuthError(err);
      return { ok: false, error: err };
    }
    setAuthError(null);
    const { data, error } = await client.auth.signInWithPassword({ email, password });
    if (error) {
      const msg = translateAuthError(error.message);
      setAuthError(msg);
      return { ok: false, error: msg };
    }
    setUser(data.user ?? null);
    return { ok: true };
  }, []);

  const signUp = useCallback(
    async (identifier: string, password: string, studentName: string, avatar: string) => {
      const client = getSupabaseClient();
      if (!client) {
        const err = 'Chưa cấu hình kết nối Supabase.';
        setAuthError(err);
        return { ok: false, error: err };
      }
      const email = normalizeLoginIdentifier(identifier);
      if (!email) {
        const err = 'Vui lòng nhập tên đăng nhập hợp lệ (ví dụ: minhanh2016) hoặc email.';
        setAuthError(err);
        return { ok: false, error: err };
      }
      if (password.length < 6) {
        const err = 'Mật khẩu cần có ít nhất 6 ký tự.';
        setAuthError(err);
        return { ok: false, error: err };
      }
      const cleanName = studentName.trim() || identifier.trim() || 'Bé Lớp 5';
      setAuthError(null);
      const { data, error } = await client.auth.signUp({
        email,
        password,
        options: {
          data: {
            student_name: cleanName,
            avatar: avatar || '🦊',
            username: identifier.trim().toLowerCase(),
          },
        },
      });
      if (error) {
        const msg = translateAuthError(error.message);
        setAuthError(msg);
        return { ok: false, error: msg };
      }
      if (!data.session) {
        return {
          ok: true,
          needsConfirm: true,
          message:
            'Đã tạo tài khoản! Nếu bạn dùng email thật, hãy mở hộp thư để xác nhận; hoặc tắt "Confirm email" trong Supabase Auth để đăng nhập ngay bằng tên đăng nhập.',
        };
      }
      setUser(data.user ?? null);
      return { ok: true };
    },
    []
  );

  const signOut = useCallback(async () => {
    const client = getSupabaseClient();
    setAuthError(null);
    if (client) {
      await client.auth.signOut().catch(() => {});
    }
    setUser(null);
  }, []);

  const saveConfig = useCallback((url: string, anonKey: string) => {
    const res = saveRuntimeSupabaseConfig(url, anonKey);
    if (!res.ok) {
      setAuthError(res.error || 'Cấu hình chưa hợp lệ.');
      return res;
    }
    setAuthError(null);
    setConfigVersion((v) => v + 1);
    return res;
  }, []);

  const clearConfig = useCallback(() => {
    clearRuntimeSupabaseConfig();
    setUser(null);
    setAuthError(null);
    setConfigVersion((v) => v + 1);
  }, []);

  const clearAuthError = useCallback(() => setAuthError(null), []);

  return {
    user,
    loading,
    configured,
    configSource: configInfo.source,
    configUrl: configInfo.url,
    authError,
    clearAuthError,
    signIn,
    signUp,
    signOut,
    saveConfig,
    clearConfig,
  };
}

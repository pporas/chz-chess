import { useCallback, useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import Avatar from '../components/Avatar';
import { api } from '../utils/api';
import type { AdminOverview, AdminUser, AdminUserPage } from '../types';
import './AdminPage.css';

type Action = 'toggle' | 'reset' | 'delete';

const ACTION_CONFIRM: Record<Action, string> = {
  toggle: '정말 변경할까요?',
  reset: '전적을 지울까요?',
  delete: '정말 삭제할까요?',
};

const formatDate = (value: string | null | undefined) =>
  value ? new Date(value).toLocaleDateString('ko-KR', { year: '2-digit', month: '2-digit', day: '2-digit' }) : '-';

export default function AdminPage() {
  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [data, setData] = useState<AdminUserPage | null>(null);
  const [query, setQuery] = useState('');
  const [debounced, setDebounced] = useState('');
  const [page, setPage] = useState(0);
  const [loading, setLoading] = useState(true);
  const [confirm, setConfirm] = useState<{ id: number; action: Action } | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);

  // 검색어는 입력이 멈춘 뒤에만 요청
  useEffect(() => {
    const t = window.setTimeout(() => {
      setDebounced(query.trim());
      setPage(0);
    }, 300);
    return () => window.clearTimeout(t);
  }, [query]);

  const loadOverview = useCallback(() => {
    api.admin.overview().then(setOverview).catch(() => undefined);
  }, []);

  const loadUsers = useCallback(() => {
    setLoading(true);
    api.admin
      .users(debounced, page)
      .then(setData)
      .catch((e) => toast.error(e instanceof Error ? e.message : '사용자 목록을 불러오지 못했어요.'))
      .finally(() => setLoading(false));
  }, [debounced, page]);

  useEffect(loadOverview, [loadOverview]);
  useEffect(loadUsers, [loadUsers]);

  // 확인 버튼은 3초 뒤 원래대로
  useEffect(() => {
    if (!confirm) return;
    const t = window.setTimeout(() => setConfirm(null), 3000);
    return () => window.clearTimeout(t);
  }, [confirm]);

  const replaceUser = (updated: AdminUser) =>
    setData((prev) => prev && { ...prev, items: prev.items.map((u) => (u.id === updated.id ? updated : u)) });

  const run = async (user: AdminUser, action: Action) => {
    if (confirm?.id !== user.id || confirm.action !== action) {
      setConfirm({ id: user.id, action });
      return;
    }
    setConfirm(null);
    setBusyId(user.id);
    try {
      if (action === 'toggle') {
        replaceUser(await api.admin.setActive(user.id, !user.active));
        toast.success(user.active ? `${user.nickname} 계정을 정지했어요.` : `${user.nickname} 계정 정지를 풀었어요.`);
      } else if (action === 'reset') {
        replaceUser(await api.admin.resetRecords(user.id));
        toast.success(`${user.nickname}의 전적을 초기화했어요.`);
      } else {
        await api.admin.remove(user.id);
        toast.success(`${user.nickname} 계정을 삭제했어요.`);
        loadUsers();
      }
      loadOverview();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : '처리하지 못했어요.');
    } finally {
      setBusyId(null);
    }
  };

  const actionButton = (user: AdminUser, action: Action, label: string, danger = false) => {
    const confirming = confirm?.id === user.id && confirm.action === action;
    return (
      <button
        className={`btn btn-sm ${confirming ? 'btn-danger' : danger ? 'btn-ghost is-danger' : 'btn-ghost'}`}
        disabled={busyId === user.id}
        onClick={() => run(user, action)}
      >
        {confirming ? ACTION_CONFIRM[action] : label}
      </button>
    );
  };

  const stats = [
    { label: '전체 사용자', value: overview?.users },
    { label: '이용 가능', value: overview?.activeUsers },
    { label: '전체 대국', value: overview?.games },
    { label: '오늘 대국', value: overview?.gamesToday },
  ];

  return (
    <div className="admin">
      <header className="admin-head">
        <h1>사용자 관리</h1>
        <p className="muted">계정 정지, 전적 초기화, 삭제를 할 수 있어요. 위험한 작업은 버튼을 한 번 더 눌러 확인해요.</p>
      </header>

      <section className="admin-stats">
        {stats.map((s) => (
          <div key={s.label} className="card admin-stat">
            <span className="muted">{s.label}</span>
            <strong>{s.value ?? '-'}</strong>
          </div>
        ))}
      </section>

      <section className="card admin-table-card">
        <div className="admin-toolbar">
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="닉네임 검색"
            aria-label="닉네임 검색"
          />
          <span className="muted">{data ? `${data.totalElements}명` : ''}</span>
        </div>

        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead>
              <tr>
                <th>사용자</th>
                <th>유형</th>
                <th>전적 (승/무/패)</th>
                <th>가입</th>
                <th>최근 활동</th>
                <th>상태</th>
                <th aria-label="관리" />
              </tr>
            </thead>
            <tbody>
              {data?.items.map((user) => (
                <tr key={user.id} className={user.active ? '' : 'is-suspended'}>
                  <td>
                    <div className="admin-user">
                      <Avatar src={user.profileImageUrl} name={user.nickname} />
                      <div>
                        <strong>{user.nickname}</strong>
                        <span className="muted admin-user-id">#{user.id} · {user.chzzkUserId}</span>
                      </div>
                    </div>
                  </td>
                  <td>
                    <span className={`type-pill is-${user.type.toLowerCase()}`}>{user.type === 'CHZZK' ? '치지직' : '테스트'}</span>
                  </td>
                  <td className="admin-record">
                    {user.wins} / {user.draws} / {user.losses}
                  </td>
                  <td>{formatDate(user.createdAt)}</td>
                  <td>{formatDate(user.lastLoginAt)}</td>
                  <td>
                    <span className={`state-pill ${user.active ? 'is-on' : 'is-off'}`}>{user.active ? '이용 중' : '정지'}</span>
                  </td>
                  <td>
                    <div className="admin-actions">
                      {actionButton(user, 'toggle', user.active ? '정지' : '정지 해제')}
                      {actionButton(user, 'reset', '전적 초기화')}
                      {actionButton(user, 'delete', '삭제', true)}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {!loading && data?.items.length === 0 && (
            <p className="muted admin-empty">{debounced ? '검색 결과가 없어요.' : '아직 가입한 사용자가 없어요.'}</p>
          )}
          {loading && !data && <p className="muted admin-empty">불러오는 중…</p>}
        </div>

        {data && data.totalPages > 1 && (
          <div className="admin-pager">
            <button className="btn btn-ghost btn-sm" disabled={page === 0} onClick={() => setPage((p) => p - 1)}>
              이전
            </button>
            <span>
              {page + 1} / {data.totalPages}
            </span>
            <button
              className="btn btn-ghost btn-sm"
              disabled={page + 1 >= data.totalPages}
              onClick={() => setPage((p) => p + 1)}
            >
              다음
            </button>
          </div>
        )}
      </section>
    </div>
  );
}

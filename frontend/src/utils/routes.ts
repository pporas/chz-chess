import type { User } from '../types';

export const isAdmin = (user: User | null | undefined) => user?.role === 'ADMIN';

/** 로그인 후 첫 화면: 관리자는 관리자 페이지, 그 외는 홈 */
export const homePathFor = (user: User | null | undefined) => (isAdmin(user) ? '/admin' : '/');

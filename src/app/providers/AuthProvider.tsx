/* eslint-disable react-refresh/only-export-components */
import {
  createContext,
  useCallback,
  useContext,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { parseValidUserRole, type User, type UserRole } from '../../domain/models';
import { DEMO_USERS } from '../../services/demo/fixtures';
import { setDevRole } from '../../services/api/dev-identity';
import { useServiceContext } from './ServiceProvider';

export interface AuthContextValue {
  readonly currentUser: User;
  readonly isAuthenticated: boolean;
  readonly demoUsers: readonly User[];
  readonly switchDemoRole: (role: UserRole) => Promise<User>;
  readonly signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function resolveUserForRole(role: UserRole): User {
  return DEMO_USERS.find((u) => u.role === role) ?? DEMO_USERS[0]!;
}

export function AuthProvider({
  children,
}: {
  readonly children: ReactNode;
  readonly initialRole?: UserRole;
}) {
  const { services, isDemoMode, getActiveDemoRole, subscribeDemoRole } = useServiceContext();
  const queryClient = useQueryClient();

  const activeRole = useSyncExternalStore(
    subscribeDemoRole,
    getActiveDemoRole,
    getActiveDemoRole,
  );
  const { data: connectedUser } = useQuery({
    queryKey: ['current-user'],
    queryFn: () => services.auth.getCurrentUser(),
    enabled: !isDemoMode,
    staleTime: Infinity,
  });

  // Connected mode: the API decides who we are, and its user id must match the visit's clinician.
  // A role switch there also tells the API to act as that role's seeded user (X-Dev-User).
  const [viewRole, setViewRole] = useState<UserRole | null>(null);
  const account = (!isDemoMode && connectedUser) || resolveUserForRole(activeRole ?? 'clinician');
  const currentUser =
    viewRole && viewRole !== account.role ? resolveUserForRole(viewRole) : account;
  const isAuthenticated = isDemoMode ? activeRole !== null : true;

  const switchDemoRole = useCallback(
    async (role: UserRole): Promise<User> => {
      const validated = parseValidUserRole(role) ?? 'clinician';
      if (!isDemoMode) {
        setDevRole(validated);
        setViewRole(validated);
        void queryClient.invalidateQueries();
        return resolveUserForRole(validated);
      }
      const updated = await services.auth.switchRole(validated);
      void queryClient.invalidateQueries();
      return updated;
    },
    [isDemoMode, queryClient, services.auth],
  );

  const signOut = useCallback(async (): Promise<void> => {
    await services.auth.signOut();
    queryClient.clear();
  }, [queryClient, services.auth]);

  return (
    <AuthContext.Provider
      value={{
        currentUser,
        isAuthenticated,
        demoUsers: DEMO_USERS,
        switchDemoRole,
        signOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside an AuthProvider.');
  }
  return ctx;
}

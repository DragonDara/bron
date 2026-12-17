import React, { useState, useEffect } from 'react';
import { Card, Spinner } from '@ury/ui';
import { getLoggedUser, getUserRoles } from '@ury/core';
import { __ } from '../i18n';

interface RoleGuardProps {
  children: React.ReactNode;
  allowedRoles?: string[];
}

const DEFAULT_ALLOWED_ROLES = ['URY Manager'];

export const RoleGuard: React.FC<RoleGuardProps> = ({
  children,
  allowedRoles = DEFAULT_ALLOWED_ROLES,
}) => {
  const [hasRole, setHasRole] = useState<boolean | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  useEffect(() => {
    const checkUserRole = async () => {
      try {
        const userId = await getLoggedUser();
        if (userId) {
          const roles = await getUserRoles(userId);
          const userRoles: unknown[] = roles.roles || [];
          const hasAllowedRole = userRoles.some((role) => {
            if (typeof role === 'string') return allowedRoles.includes(role);
            if (!role || typeof role !== 'object' || !('name' in role)) return false;
            return typeof role.name === 'string' && allowedRoles.includes(role.name);
          });
          setHasRole(hasAllowedRole);
        } else {
          setHasRole(false);
        }
      } catch (e) {
        console.error('Failed to check user role', e);
        setHasRole(false);
      } finally {
        setIsLoading(false);
      }
    };

    checkUserRole();
  }, [allowedRoles]);

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <Spinner />
      </div>
    );
  }

  if (!hasRole) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-muted p-4">
        <Card className="w-full max-w-md">
          <div className="p-6 text-center">
            <h2 className="text-lg font-semibold text-foreground mb-2">{__('Access Denied')}</h2>
            <p className="text-muted-foreground">
              {allowedRoles.length === 1 && allowedRoles[0] === 'URY Manager'
                ? __('You need the URY Manager role to access this section.')
                : allowedRoles.length === 1
                  ? `You need the ${allowedRoles[0]} role to access this section.`
                  : `You need one of these roles to access this section: ${allowedRoles.join(', ')}.`}
            </p>
          </div>
        </Card>
      </div>
    );
  }

  return <>{children}</>;
};

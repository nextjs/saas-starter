'use client';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { Lock, Trash2, Loader2, type LucideIcon } from 'lucide-react';
import { useActionState, useEffect, useState, type ComponentProps } from 'react';
import { updatePassword, deleteAccount } from '@/app/(login)/actions';
import { useTranslations } from 'next-intl';
import { hasValidPasswordLength, PASSWORD_MAX_INPUT_LENGTH } from '@/lib/auth/password-policy';
import { PasswordGuidance } from '@/src/components/password-guidance';
import { PasswordInput } from '@/src/components/password-input';

type PasswordState = {
  error?: string;
  success?: string;
};

type DeleteState = {
  error?: string;
  success?: string;
};

function PasswordField({
  id,
  name,
  label,
  value,
  onChange,
}: {
  id: string;
  name: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <div>
      <Label htmlFor={id} className="mb-2">
        {label}
      </Label>
      <PasswordInput
        id={id}
        name={name}
        fieldLabel={label}
        autoComplete="new-password"
        required
        maxLength={PASSWORD_MAX_INPUT_LENGTH}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        aria-describedby="change-password-rules"
      />
    </div>
  );
}

function PendingButton({
  isPending,
  pendingLabel,
  label,
  icon: Icon,
  ...buttonProps
}: {
  isPending: boolean;
  pendingLabel: string;
  label: string;
  icon: LucideIcon;
} & ComponentProps<typeof Button>) {
  return (
    <Button type="submit" {...buttonProps}>
      {isPending ? (
        <>
          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
          {pendingLabel}
        </>
      ) : (
        <>
          <Icon className="mr-2 h-4 w-4" />
          {label}
        </>
      )}
    </Button>
  );
}

function PasswordFormFields({
  newPassword,
  confirmation,
  onNewPasswordChange,
  onConfirmationChange,
}: {
  newPassword: string;
  confirmation: string;
  onNewPasswordChange: (value: string) => void;
  onConfirmationChange: (value: string) => void;
}) {
  const t = useTranslations('Security');
  return (
    <>
      <div>
        <Label htmlFor="current-password" className="mb-2">
          {t('currentPassword')}
        </Label>
        <Input
          id="current-password"
          name="currentPassword"
          type="password"
          autoComplete="current-password"
          required
          minLength={8}
          maxLength={PASSWORD_MAX_INPUT_LENGTH}
        />
      </div>
      <PasswordField
        id="new-password"
        name="newPassword"
        label={t('newPassword')}
        value={newPassword}
        onChange={onNewPasswordChange}
      />
      <PasswordField
        id="confirm-password"
        name="confirmPassword"
        label={t('confirmNewPassword')}
        value={confirmation}
        onChange={onConfirmationChange}
      />
      <PasswordGuidance id="change-password-rules" password={newPassword} confirmation={confirmation} />
    </>
  );
}

function ChangePasswordCard() {
  const t = useTranslations('Security');
  const [newPassword, setNewPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [passwordState, passwordAction, isPasswordPending] = useActionState<
    PasswordState,
    FormData
  >(updatePassword, {});

  useEffect(() => {
    if (passwordState.success) {
      setNewPassword('');
      setConfirmation('');
    }
  }, [passwordState]);

  return (
    <Card className="mb-8">
      <CardHeader>
        <CardTitle>{t('password')}</CardTitle>
      </CardHeader>
      <CardContent>
        <form className="space-y-4" action={passwordAction}>
          <PasswordFormFields
            newPassword={newPassword}
            confirmation={confirmation}
            onNewPasswordChange={setNewPassword}
            onConfirmationChange={setConfirmation}
          />
          {passwordState.error && (
            <p role="alert" className="text-red-500 text-sm">{passwordState.error}</p>
          )}
          {passwordState.success && (
            <p className="text-green-500 text-sm">{passwordState.success}</p>
          )}
          <PendingButton
            className="bg-orange-500 hover:bg-orange-600 text-white"
            disabled={isPasswordPending || !hasValidPasswordLength(newPassword) || newPassword !== confirmation}
            isPending={isPasswordPending}
            pendingLabel={t('updating')}
            label={t('updatePassword')}
            icon={Lock}
          />
        </form>
      </CardContent>
    </Card>
  );
}

function DeleteAccountCard() {
  const t = useTranslations('Security');
  const [deleteState, deleteAction, isDeletePending] = useActionState<
    DeleteState,
    FormData
  >(deleteAccount, {});

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t('deleteAccount')}</CardTitle>
      </CardHeader>
      <CardContent>
        <p className="text-sm text-gray-500 dark:text-muted-foreground mb-4">
          {t('deleteWarning')}
        </p>
        <form action={deleteAction} className="space-y-4">
          <div>
            <Label htmlFor="delete-password" className="mb-2">
              {t('confirmPassword')}
            </Label>
            <Input
              id="delete-password"
              name="password"
              type="password"
              required
              minLength={8}
              maxLength={PASSWORD_MAX_INPUT_LENGTH}
            />
          </div>
          {deleteState.error && (
            <p className="text-red-500 text-sm">{deleteState.error}</p>
          )}
          <PendingButton
            variant="destructive"
            className="bg-red-600 hover:bg-red-700"
            disabled={isDeletePending}
            isPending={isDeletePending}
            pendingLabel={t('deleting')}
            label={t('deleteAccount')}
            icon={Trash2}
          />
        </form>
      </CardContent>
    </Card>
  );
}

export default function SecurityPage() {
  const t = useTranslations('Security');

  return (
    <section className="flex-1 p-4 lg:p-8">
      <h1 className="text-lg lg:text-2xl font-medium bold text-gray-900 dark:text-foreground mb-6">
        {t('title')}
      </h1>
      <ChangePasswordCard />
      <DeleteAccountCard />
    </section>
  );
}

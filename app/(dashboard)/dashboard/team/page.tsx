'use client';

import { Button } from '@/components/ui/button';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardFooter
} from '@/components/ui/card';
import { customerPortalAction } from '@/lib/payments/actions';
import { useActionState, type ReactNode } from 'react';
import type { TeamDataWithMembers, PublicUser } from '@/lib/db/schema';
import { removeTeamMember, inviteTeamMember } from '@/app/(login)/actions';
import useSWR from 'swr';
import { Suspense } from 'react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Loader2, PlusCircle } from 'lucide-react';
import { useTranslations } from 'next-intl';

type ActionState = {
  error?: string;
  success?: string;
};

const fetcher = (url: string) => fetch(url).then((res) => res.json());

function SubscriptionSkeleton() {
  const t = useTranslations('Team');
  return (
    <Card className="mb-8 h-[140px]">
      <CardHeader>
        <CardTitle>{t('subscription')}</CardTitle>
      </CardHeader>
    </Card>
  );
}

function ManageSubscription() {
  const t = useTranslations('Team');
  const { data: teamData } = useSWR<TeamDataWithMembers>('/api/team', fetcher);

  return (
    <Card className="mb-8">
      <CardHeader>
        <CardTitle>{t('subscription')}</CardTitle>
      </CardHeader>
      <CardContent>
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center">
            <div className="mb-4 sm:mb-0">
              <p className="font-medium">
                {t('currentPlan', { plan: teamData?.planName || t('free') })}
              </p>
              <p className="text-sm text-muted-foreground">
                {teamData?.subscriptionStatus === 'active'
                  ? t('billedMonthly')
                  : teamData?.subscriptionStatus === 'trialing'
                  ? t('trialPeriod')
                  : t('noSubscription')}
              </p>
            </div>
            <form action={customerPortalAction}>
              <Button type="submit" variant="outline">
                {t('manageSubscription')}
              </Button>
            </form>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

function TeamMembersSkeleton() {
  const t = useTranslations('Team');
  return (
    <Card className="mb-8 h-[140px]">
      <CardHeader>
        <CardTitle>{t('members')}</CardTitle>
      </CardHeader>
      <CardContent>
        <div className="animate-pulse space-y-4 mt-1">
          <div className="flex items-center space-x-4">
            <div className="size-8 rounded-full bg-gray-200 dark:bg-muted"></div>
            <div className="space-y-2">
              <div className="h-4 w-32 bg-gray-200 dark:bg-muted rounded"></div>
              <div className="h-3 w-14 bg-gray-200 dark:bg-muted rounded"></div>
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

type TeamMember = TeamDataWithMembers['teamMembers'][number];

function getUserDisplayName(user: PublicUser, unknownLabel: string) {
  return user.name || user.email || unknownLabel;
}

function MembersCard({ children }: { children: ReactNode }) {
  const t = useTranslations('Team');
  return (
    <Card className="mb-8">
      <CardHeader>
        <CardTitle>{t('members')}</CardTitle>
      </CardHeader>
      <CardContent>{children}</CardContent>
    </Card>
  );
}

function MemberRow({
  member,
  canRemove,
  removeAction,
  isRemovePending
}: {
  member: TeamMember;
  canRemove: boolean;
  removeAction: (formData: FormData) => void;
  isRemovePending: boolean;
}) {
  const t = useTranslations('Team');
  const displayName = getUserDisplayName(member.user, t('unknownUser'));

  return (
    <li className="flex items-center justify-between">
      <div className="flex items-center space-x-4">
        <Avatar>
          {/* 
            This app doesn't save profile images, but here
            is how you'd show them:

            <AvatarImage
              src={member.user.image || ''}
              alt={displayName}
            />
          */}
          <AvatarFallback>
            {displayName
              .split(' ')
              .map((n) => n[0])
              .join('')}
          </AvatarFallback>
        </Avatar>
        <div>
          <p className="font-medium">{displayName}</p>
        </div>
      </div>
      {canRemove ? (
        <form action={removeAction}>
          <input type="hidden" name="memberId" value={member.id} />
          <Button
            type="submit"
            variant="outline"
            size="sm"
            disabled={isRemovePending}
          >
            {isRemovePending ? t('removing') : t('remove')}
          </Button>
        </form>
      ) : null}
    </li>
  );
}

function TeamMembers() {
  const t = useTranslations('Team');
  const { data: teamData, mutate: refreshTeam } = useSWR<TeamDataWithMembers>('/api/team', fetcher);
  const { data: user } = useSWR<PublicUser>('/api/user', fetcher);
  const isLeader = teamData?.isLeader;
  const [removeState, removeAction, isRemovePending] = useActionState<
    ActionState,
    FormData
  >(async (state, formData) => {
    const result = await removeTeamMember(state, formData);
    if ('success' in result && result.success) await refreshTeam();
    return result;
  }, {});

  if (!teamData?.teamMembers?.length) {
    return (
      <MembersCard>
        <p className="text-muted-foreground">{t('noMembers')}</p>
      </MembersCard>
    );
  }

  return (
    <MembersCard>
      <ul className="space-y-4">
        {teamData.teamMembers.map((member) => (
          <MemberRow
            key={member.id}
            member={member}
            canRemove={!!isLeader && member.peopleRolesId !== user?.id}
            removeAction={removeAction}
            isRemovePending={isRemovePending}
          />
        ))}
      </ul>
      {removeState?.error && (
        <p className="text-red-500 mt-4">{removeState.error}</p>
      )}
      {removeState?.success && (
        <p className="text-green-500 mt-4">{removeState.success}</p>
      )}
    </MembersCard>
  );
}

function InviteTeamMemberSkeleton() {
  const t = useTranslations('Team');
  return (
    <Card className="h-[260px]">
      <CardHeader>
        <CardTitle>{t('invite')}</CardTitle>
      </CardHeader>
    </Card>
  );
}

function InviteEmailField({ disabled }: { disabled: boolean }) {
  const t = useTranslations('Team');
  return (
    <div>
      <Label htmlFor="email" className="mb-2">
        {t('email')}
      </Label>
      <Input
        id="email"
        name="email"
        type="email"
        placeholder={t('emailPlaceholder')}
        required
        disabled={disabled}
      />
    </div>
  );
}

function InviteSubmitButton({ isPending, disabled }: { isPending: boolean; disabled: boolean }) {
  const t = useTranslations('Team');
  return (
    <Button
      type="submit"
      className="bg-orange-500 hover:bg-orange-600 text-white"
      disabled={isPending || disabled}
    >
      {isPending ? (
        <>
          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
          {t('inviting')}
        </>
      ) : (
        <>
          <PlusCircle className="mr-2 h-4 w-4" />
          {t('inviteMember')}
        </>
      )}
    </Button>
  );
}

function InviteTeamMember() {
  const t = useTranslations('Team');
  const { data: teamData } = useSWR<TeamDataWithMembers>('/api/team', fetcher);
  const isLeader = teamData?.isLeader;
  const [inviteState, inviteAction, isInvitePending] = useActionState<
    ActionState,
    FormData
  >(inviteTeamMember, {});

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t('invite')}</CardTitle>
      </CardHeader>
      <CardContent>
        <form action={inviteAction} className="space-y-4">
          <InviteEmailField disabled={!isLeader} />
          {inviteState?.error && (
            <p className="text-red-500">{inviteState.error}</p>
          )}
          {inviteState?.success && (
            <p className="text-green-500">{inviteState.success}</p>
          )}
          <InviteSubmitButton isPending={isInvitePending} disabled={!isLeader} />
        </form>
      </CardContent>
      {!isLeader && (
        <CardFooter>
          <p className="text-sm text-muted-foreground">
            {t('ownerRequired')}
          </p>
        </CardFooter>
      )}
    </Card>
  );
}

export default function TeamPage() {
  const t = useTranslations('Team');
  return (
    <section className="flex-1 p-4 lg:p-8">
      <h1 className="text-lg lg:text-2xl font-medium mb-6">{t('title')}</h1>
      <Suspense fallback={<SubscriptionSkeleton />}>
        <ManageSubscription />
      </Suspense>
      <Suspense fallback={<TeamMembersSkeleton />}>
        <TeamMembers />
      </Suspense>
      <Suspense fallback={<InviteTeamMemberSkeleton />}>
        <InviteTeamMember />
      </Suspense>
    </section>
  );
}

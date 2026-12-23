import { eq } from 'drizzle-orm';
import { db } from '@/lib/db/drizzle';
import { teams, teamMembers } from '@/lib/db/schema';
import { setSession } from '@/lib/auth/session';
import { NextRequest, NextResponse } from 'next/server';
import { stripe } from '@/lib/payments/stripe';
import Stripe from 'stripe';
import { getUser } from '@/lib/db/queries';

async function retrieveCheckoutDetails(sessionId: string) {
  const session = await stripe.checkout.sessions.retrieve(sessionId, {
    expand: ['customer', 'subscription'],
  });

  if (!session.customer || typeof session.customer === 'string') {
    throw new Error('Invalid customer data from Stripe.');
  }

  const subscriptionId =
    typeof session.subscription === 'string'
      ? session.subscription
      : session.subscription?.id;

  if (!subscriptionId) {
    throw new Error('No subscription found for this session.');
  }

  const subscription = await stripe.subscriptions.retrieve(subscriptionId, {
    expand: ['items.data.price.product'],
  });

  const plan = subscription.items.data[0]?.price;

  if (!plan) {
    throw new Error('No plan found for this subscription.');
  }

  const product = plan.product as Stripe.Product;

  if (!product.id) {
    throw new Error('No product ID found for this subscription.');
  }

  return {
    session,
    customerId: session.customer.id,
    subscriptionId,
    productId: product.id,
    planName: product.name,
    subscriptionStatus: subscription.status,
  };
}

async function saveTeamSubscription(
  userId: number,
  details: Awaited<ReturnType<typeof retrieveCheckoutDetails>>
) {
  const userTeam = await db
    .select({
      teamId: teamMembers.teamId,
    })
    .from(teamMembers)
    .where(eq(teamMembers.peopleRolesId, userId))
    .limit(1);

  if (userTeam.length === 0) {
    throw new Error('User is not associated with any team.');
  }

  await db
    .update(teams)
    .set({
      stripeCustomerId: details.customerId,
      stripeSubscriptionId: details.subscriptionId,
      stripeProductId: details.productId,
      planName: details.planName,
      subscriptionStatus: details.subscriptionStatus,
      updatedAt: new Date(),
    })
    .where(eq(teams.id, userTeam[0].teamId));
}

export async function GET(request: NextRequest) {
  const searchParams = request.nextUrl.searchParams;
  const sessionId = searchParams.get('session_id');

  if (!sessionId) {
    return NextResponse.redirect(new URL('/pricing', request.url));
  }

  try {
    const details = await retrieveCheckoutDetails(sessionId);

    const userId = details.session.client_reference_id;
    const user = await getUser();
    if (!user || details.session.metadata?.identity !== 'people-role' || userId !== String(user.id)) {
      throw new Error('Checkout session does not match the authenticated person role.');
    }

    await saveTeamSubscription(user.id, details);

    await setSession(user);
    return NextResponse.redirect(new URL('/dashboard', request.url));
  } catch (error) {
    console.error('Error handling successful checkout:', error);
    return NextResponse.redirect(new URL('/error', request.url));
  }
}

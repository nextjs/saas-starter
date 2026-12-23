import Stripe from 'stripe';
import { Effect, Layer } from 'effect';
import { redirect } from 'next/navigation';
import { DbLive } from '@/lib/effect/auth-layers';
import { BillingConfigError, StripeError } from '@/lib/effect/errors';
import { runOrThrow } from '@/lib/effect/run';
import { StripeClient } from '@/lib/effect/services';
import { Team, User } from '@/lib/db/schema';
import {
  getTeamByStripeCustomerIdEffect,
  getUser,
  updateTeamSubscriptionEffect
} from '@/lib/db/queries';

export const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!, {
  apiVersion: '2025-04-30.basil'
});

export const StripeLive = Layer.succeed(
  StripeClient,
  StripeClient.of({
    use: (f) =>
      Effect.tryPromise({
        try: () => Promise.resolve(f(stripe)),
        catch: (cause) =>
          new StripeError({
            message: cause instanceof Error ? cause.message : 'Stripe request failed',
            cause
          })
      })
  })
);

const callStripe = <A>(f: (client: Stripe) => PromiseLike<A>) =>
  Effect.flatMap(StripeClient, (service) => service.use(f));

const checkoutSessionEffect = (team: Team, user: User, priceId: string) =>
  callStripe((client) =>
    client.checkout.sessions.create({
      payment_method_types: ['card'],
      line_items: [
        {
          price: priceId,
          quantity: 1
        }
      ],
      mode: 'subscription',
      success_url: `${process.env.BASE_URL}/api/stripe/checkout?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${process.env.BASE_URL}/pricing`,
      customer: team.stripeCustomerId || undefined,
      client_reference_id: user.id.toString(),
      metadata: { identity: 'people-role' },
      allow_promotion_codes: true,
      subscription_data: {
        trial_period_days: 14
      }
    })
  );

export async function createCheckoutSession({
  team,
  priceId
}: {
  team: Team | null;
  priceId: string;
}): Promise<never> {
  const user = await getUser();

  if (!team || !user) {
    redirect(`/sign-up?redirect=checkout&priceId=${priceId}`);
  }

  const session = await runOrThrow(
    checkoutSessionEffect(team, user, priceId).pipe(Effect.provide(StripeLive))
  );

  redirect(session.url!);
}

const portalSessionEffect = (team: Team & { stripeCustomerId: string; stripeProductId: string }) =>
  Effect.gen(function* () {
    const stripeClient = yield* StripeClient;

    let configuration: Stripe.BillingPortal.Configuration;
    const configurations = yield* stripeClient.use((c) => c.billingPortal.configurations.list());

    if (configurations.data.length > 0) {
      configuration = configurations.data[0];
    } else {
      const product = yield* stripeClient.use((c) => c.products.retrieve(team.stripeProductId));
      if (!product.active) {
        return yield* new BillingConfigError({
          message: "Team's product is not active in Stripe"
        });
      }

      const prices = yield* stripeClient.use((c) =>
        c.prices.list({ product: product.id, active: true })
      );
      if (prices.data.length === 0) {
        return yield* new BillingConfigError({
          message: "No active prices found for the team's product"
        });
      }

      configuration = yield* stripeClient.use((c) =>
        c.billingPortal.configurations.create({
          business_profile: {
            headline: 'Manage your subscription'
          },
          features: {
            subscription_update: {
              enabled: true,
              default_allowed_updates: ['price', 'quantity', 'promotion_code'],
              proration_behavior: 'create_prorations',
              products: [
                {
                  product: product.id,
                  prices: prices.data.map((price) => price.id)
                }
              ]
            },
            subscription_cancel: {
              enabled: true,
              mode: 'at_period_end',
              cancellation_reason: {
                enabled: true,
                options: [
                  'too_expensive',
                  'missing_features',
                  'switched_service',
                  'unused',
                  'other'
                ]
              }
            },
            payment_method_update: {
              enabled: true
            }
          }
        })
      );
    }

    return yield* stripeClient.use((c) =>
      c.billingPortal.sessions.create({
        customer: team.stripeCustomerId,
        return_url: `${process.env.BASE_URL}/dashboard`,
        configuration: configuration.id
      })
    );
  });

export async function createCustomerPortalSession(team: Team) {
  if (!team.stripeCustomerId || !team.stripeProductId) {
    redirect('/pricing');
  }

  return runOrThrow(
    portalSessionEffect({
      ...team,
      stripeCustomerId: team.stripeCustomerId,
      stripeProductId: team.stripeProductId
    }).pipe(Effect.provide(StripeLive))
  );
}

export const handleSubscriptionChangeEffect = (subscription: Stripe.Subscription) =>
  Effect.gen(function* () {
    const customerId = subscription.customer as string;
    const subscriptionId = subscription.id;
    const status = subscription.status;

    const team = yield* getTeamByStripeCustomerIdEffect(customerId);

    if (!team) {
      console.error('Team not found for Stripe customer:', customerId);
      return;
    }

    if (status === 'active' || status === 'trialing') {
      const plan = subscription.items.data[0]?.plan;
      yield* updateTeamSubscriptionEffect(team.id, {
        stripeSubscriptionId: subscriptionId,
        stripeProductId: plan?.product as string,
        planName: (plan?.product as Stripe.Product).name,
        subscriptionStatus: status
      });
    } else if (status === 'canceled' || status === 'unpaid') {
      yield* updateTeamSubscriptionEffect(team.id, {
        stripeSubscriptionId: null,
        stripeProductId: null,
        planName: null,
        subscriptionStatus: status
      });
    }
  });

export async function handleSubscriptionChange(subscription: Stripe.Subscription) {
  await runOrThrow(handleSubscriptionChangeEffect(subscription).pipe(Effect.provide(DbLive)));
}

export async function getStripePrices() {
  const prices = await runOrThrow(
    callStripe((c) =>
      c.prices.list({
        expand: ['data.product'],
        active: true,
        type: 'recurring'
      })
    ).pipe(Effect.provide(StripeLive))
  );

  return prices.data.map((price) => ({
    id: price.id,
    productId:
      typeof price.product === 'string' ? price.product : price.product.id,
    unitAmount: price.unit_amount,
    currency: price.currency,
    interval: price.recurring?.interval,
    trialPeriodDays: price.recurring?.trial_period_days
  }));
}

export async function getStripeProducts() {
  const products = await runOrThrow(
    callStripe((c) =>
      c.products.list({
        active: true,
        expand: ['data.default_price']
      })
    ).pipe(Effect.provide(StripeLive))
  );

  return products.data.map((product) => ({
    id: product.id,
    name: product.name,
    description: product.description,
    defaultPriceId:
      typeof product.default_price === 'string'
        ? product.default_price
        : product.default_price?.id
  }));
}

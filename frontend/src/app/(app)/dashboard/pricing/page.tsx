'use client';

import { useQuery } from '@tanstack/react-query';
import { Check, Loader2, Mail, Zap } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { apiClient } from '@/lib/api';
import type { CheckoutSessionResponse, SubscriptionView } from '@/types/billing';

interface PlanConfig {
  key: string;
  name: string;
  price: string;
  period: string;
  description: string;
  features: string[];
  cta: string;
  highlight: boolean;
}

const PLANS: PlanConfig[] = [
  {
    key: 'free',
    name: 'Free',
    price: '$0',
    period: '/month',
    description: 'Get started with basic video moderation.',
    features: [
      'Up to 10 videos / month',
      'Standard AI moderation',
      'Basic content reports',
      'Email support',
    ],
    cta: 'Current Plan',
    highlight: false,
  },
  {
    key: 'starter',
    name: 'Starter',
    price: '$299',
    period: '/month',
    description: 'For growing platforms needing reliable automated moderation.',
    features: [
      'Up to 500 videos / month',
      'GPT-4o vision analysis',
      'Full moderation reports & PDF export',
      'Priority email support',
      'API access',
    ],
    cta: 'Upgrade to Starter',
    highlight: false,
  },
  {
    key: 'growth',
    name: 'Growth',
    price: '$999',
    period: '/month',
    description: 'For high-volume platforms requiring advanced intelligence.',
    features: [
      'Unlimited videos',
      'Live stream moderation',
      'Custom moderation policies',
      'Dedicated Slack support',
      'SLA guarantee',
      'Advanced analytics & revenue reports',
    ],
    cta: 'Upgrade to Growth',
    highlight: true,
  },
  {
    key: 'enterprise',
    name: 'Enterprise',
    price: 'Custom',
    period: '',
    description: 'Tailored deployments for enterprise-scale requirements.',
    features: [
      'All Growth features',
      'On-premise / VPC deployment',
      'Custom SLA & uptime guarantees',
      'Dedicated account manager',
      'Custom integrations',
      'Volume discounts',
    ],
    cta: 'Contact Sales',
    highlight: false,
  },
];

export default function PricingPage() {
  const [loadingPlan, setLoadingPlan] = useState<string | null>(null);

  const subQ = useQuery({
    queryKey: ['billing', 'subscription'],
    queryFn: () => apiClient.get<SubscriptionView>('/billing/subscription'),
  });

  const currentPlan = subQ.data?.plan_key ?? 'free';

  const handleUpgrade = async (planKey: string) => {
    if (planKey === 'enterprise') {
      window.location.href = 'mailto:sales@orionvexa.ca?subject=VidShield%20Enterprise%20Enquiry';
      return;
    }
    if (planKey === 'free' || planKey === currentPlan) return;

    setLoadingPlan(planKey);
    try {
      const resp = await apiClient.post<CheckoutSessionResponse>('/billing/checkout', {
        plan: planKey,
      });
      window.location.href = resp.checkout_url;
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not start checkout. Please try again.');
    } finally {
      setLoadingPlan(null);
    }
  };

  return (
    <div className="mx-auto max-w-6xl space-y-8">
      <div className="text-center space-y-2">
        <h1 className="text-3xl font-bold tracking-tight">Simple, transparent pricing</h1>
        <p className="text-muted-foreground max-w-xl mx-auto">
          Choose the plan that fits your platform. Upgrade or downgrade at any time through your
          billing portal.
        </p>
      </div>

      <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
        {PLANS.map((plan) => {
          const isCurrent = plan.key === currentPlan;
          const isLoading = loadingPlan === plan.key;
          const isDisabled =
            isCurrent || plan.key === 'free' || isLoading || loadingPlan !== null;

          return (
            <Card
              key={plan.key}
              className={`relative flex flex-col ${
                plan.highlight
                  ? 'border-primary shadow-md ring-1 ring-primary'
                  : ''
              }`}
            >
              {plan.highlight && (
                <div className="absolute -top-3 left-1/2 -translate-x-1/2">
                  <Badge className="gap-1 px-3 py-1">
                    <Zap className="h-3 w-3" />
                    Most Popular
                  </Badge>
                </div>
              )}
              <CardHeader className="pb-2">
                <CardTitle className="text-lg">{plan.name}</CardTitle>
                <div className="flex items-baseline gap-1">
                  <span className="text-3xl font-bold">{plan.price}</span>
                  {plan.period && (
                    <span className="text-sm text-muted-foreground">{plan.period}</span>
                  )}
                </div>
                <CardDescription className="text-sm">{plan.description}</CardDescription>
              </CardHeader>

              <CardContent className="flex-1">
                <ul className="space-y-2">
                  {plan.features.map((f) => (
                    <li key={f} className="flex items-start gap-2 text-sm">
                      <Check className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                      {f}
                    </li>
                  ))}
                </ul>
              </CardContent>

              <CardFooter>
                {isCurrent ? (
                  <Button variant="secondary" className="w-full" disabled>
                    Current Plan
                  </Button>
                ) : plan.key === 'enterprise' ? (
                  <Button
                    variant="outline"
                    className="w-full gap-1.5"
                    onClick={() => handleUpgrade('enterprise')}
                  >
                    <Mail className="h-4 w-4" />
                    {plan.cta}
                  </Button>
                ) : (
                  <Button
                    className="w-full"
                    variant={plan.highlight ? 'default' : 'outline'}
                    disabled={isDisabled}
                    onClick={() => handleUpgrade(plan.key)}
                  >
                    {isLoading ? (
                      <>
                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                        Redirecting...
                      </>
                    ) : (
                      plan.cta
                    )}
                  </Button>
                )}
              </CardFooter>
            </Card>
          );
        })}
      </div>

      <p className="text-center text-xs text-muted-foreground">
        All prices in USD. Monthly billing only. Cancel anytime from your billing portal.
        <br />
        Test cards available via{' '}
        <a
          href="https://stripe.com/docs/testing"
          target="_blank"
          rel="noopener noreferrer"
          className="underline underline-offset-2"
        >
          Stripe&apos;s test documentation
        </a>
        .
      </p>
    </div>
  );
}

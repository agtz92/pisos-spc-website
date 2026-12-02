import type { Metadata } from 'next';
import { resolveMediaUrl } from '@/lib/graphql';
import { getTenantCached } from '@/lib/modules';
import { ModernLayout } from '@/lib/templates/modern';
import { RetroLayout } from '@/lib/templates/retro';
import { FuturisticLayout } from '@/lib/templates/futuristic';
import { ExecutiveLayout } from '@/lib/templates/executive';
import { getSiteSeo } from '@/lib/module-seo';
import { delayGoogleTags } from '@/lib/delay-google-tags';
import WhatsAppFloat from '@/components/WhatsAppFloat';
import './globals.css';

export const revalidate = 86400;

export async function generateMetadata(): Promise<Metadata> {
  let tenant: Awaited<ReturnType<typeof getTenantCached>> = null;
  try {
    tenant = await getTenantCached();
  } catch {
    // Backend might not be running — fall back to a safe default below.
  }

  const siteName = tenant?.name ?? 'Pisos SPC';
  const seo = getSiteSeo(tenant);

  const meta: Metadata = {
    // Child pages set a title segment (e.g. "Products") → "Products | Site Name".
    // The site-wide SEO title (if set) is the default used when a page sets none.
    title: {
      template: `%s | ${siteName}`,
      default: seo.title ?? siteName,
    },
    description: seo.description ?? siteName,
  };
  if (!seo.indexable) meta.robots = { index: false, follow: false };
  if (seo.canonicalUrl) meta.alternates = { canonical: seo.canonicalUrl };
  return meta;
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  let tenant: Awaited<ReturnType<typeof getTenantCached>> = null;
  try {
    // Shared (cache()) with the page's getTenantCached → one tenant fetch per request.
    tenant = await getTenantCached();
  } catch {
    // Backend might not be running
  }

  const siteName = tenant?.name ?? 'Pisos SPC';
  const logo = resolveMediaUrl(tenant?.logo);
  const enabledModules = tenant?.modules ?? [];
  const template = tenant?.template ?? 'modern';
  const savedConfig = (tenant?.templateConfig?.[template] ?? {}) as Record<string, unknown>;

  const layoutProps = { siteName, logo, enabledModules, savedConfig, children };

  let TemplateLayout: React.ComponentType<typeof layoutProps>;
  if (template === 'retro') {
    TemplateLayout = RetroLayout;
  } else if (template === 'futuristic') {
    TemplateLayout = FuturisticLayout;
  } else if (template === 'executive') {
    TemplateLayout = ExecutiveLayout;
  } else {
    TemplateLayout = ModernLayout;
  }

  // gtag.js / gtm.js load on first interaction or after a few seconds; ad
  // clicks load them right away. See lib/delay-google-tags.ts.
  const { head: customHead, bodyStart: customBodyStart, bodyEnd: customBodyEnd } = delayGoogleTags({
    head: tenant?.customCodeHead ?? '',
    bodyStart: tenant?.customCodeBodyStart ?? '',
    bodyEnd: tenant?.customCodeBodyEnd ?? '',
  });

  return (
    <html lang="en" className="h-full antialiased">
      <head>
        {customHead ? (
          <span suppressHydrationWarning dangerouslySetInnerHTML={{ __html: customHead }} />
        ) : null}
      </head>
      <body className="min-h-full">
        {customBodyStart ? (
          <div suppressHydrationWarning dangerouslySetInnerHTML={{ __html: customBodyStart }} />
        ) : null}
        <TemplateLayout {...layoutProps} />
        {/* WhatsApp floating CTA — tenant-configurable; renders nothing
            unless the tenant enables it AND provides a phone. Phase 2
            will allow per-page overrides via prop drilling from the
            page renderer (LandingPage, Post, UtilityPage). */}
        <WhatsAppFloat
          enabled={tenant?.whatsappEnabled ?? false}
          phone={tenant?.whatsappPhone ?? ''}
          message={tenant?.whatsappMessage ?? ''}
          lottieEnabled={tenant?.whatsappLottieEnabled ?? true}
        />
        {customBodyEnd ? (
          <div suppressHydrationWarning dangerouslySetInnerHTML={{ __html: customBodyEnd }} />
        ) : null}
      </body>
    </html>
  );
}
